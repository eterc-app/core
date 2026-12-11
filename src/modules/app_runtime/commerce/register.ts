import { EtHttpError } from "@/engine/signals";
import {
  assert_field_access,
  authorize,
  row_matches_rule_group,
} from "@/modules/cms/cms-access";
import {
  collection_exists,
  create_record,
  get_collection,
  get_record,
  list_records,
  run_cms_transaction,
  update_record,
} from "@/modules/cms/cms-store";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import {
  resolve_commerce_profile,
  type CommerceProfile,
} from "./profile";
import { round_money } from "./checkout";

function numeric(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function assign(
  target: Record<string, unknown>,
  field: string,
  value: unknown
): void {
  if (field) target[field] = value;
}

async function writable_values(
  collection: string,
  values: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const meta = await get_collection(collection);
  const writable = new Set(
    meta.fields
      .filter((field) => field.type !== "alias" && !field.readonly)
      .map((field) => field.name)
  );
  return Object.fromEntries(
    Object.entries(values).filter(
      ([key, value]) =>
        value !== undefined && (writable.size === 0 || writable.has(key))
    )
  );
}

export interface CommerceSessionSummary {
  session_id: string;
  cash_sales: number;
  cash_in: number;
  cash_out: number;
  expected_cash: number;
  sales_count: number;
}

export async function commerce_session_summary(
  sessionId: string | number,
  profileValue?: unknown
): Promise<CommerceSessionSummary> {
  const profile: CommerceProfile = resolve_commerce_profile(profileValue);
  const salesFilter: Record<string, unknown> = {
    [profile.sale.session]: { _eq: String(sessionId) },
  };
  if (profile.sale.status) {
    salesFilter[profile.sale.status] = { _eq: profile.paid_status };
  }
  const sales = await list_records(profile.sales, {
    filter: { _and: [salesFilter] },
    limit: 1000,
    page: 1,
  });
  const saleIds = sales.rows.map((row) => String(row[profile.sale.id] ?? row.id));
  let cashSales = 0;
  if (saleIds.length > 0 && profile.payments && profile.payment.method) {
    const payments = await list_records(profile.payments, {
      filter: {
        _and: [
          { [profile.payment.sale]: { _in: saleIds } },
          { [profile.payment.method]: { _eq: "cash" } },
        ],
      },
      limit: 2000,
      page: 1,
    });
    cashSales = payments.rows.reduce(
      (total, row) => total + numeric(row[profile.payment.amount]),
      0
    );
  }
  const movements = profile.cash_movements
    ? await list_records(profile.cash_movements, {
        filter: {
          [profile.cash_movement.session]: { _eq: String(sessionId) },
        },
        limit: 1000,
        page: 1,
      })
    : { rows: [] as Array<Record<string, unknown>> };
  const cashIn = movements.rows
    .filter(
      (row) =>
        row[profile.cash_movement.type] === profile.cash_movement.in_value
    )
    .reduce(
      (total, row) => total + numeric(row[profile.cash_movement.amount]),
      0
    );
  const cashOut = movements.rows
    .filter(
      (row) =>
        row[profile.cash_movement.type] === profile.cash_movement.out_value
    )
    .reduce(
      (total, row) => total + numeric(row[profile.cash_movement.amount]),
      0
    );
  const session = await get_record(profile.sessions, sessionId);
  return {
    session_id: String(sessionId),
    cash_sales: round_money(cashSales),
    cash_in: round_money(cashIn),
    cash_out: round_money(cashOut),
    expected_cash: round_money(
      numeric(session[profile.session.opening]) + cashIn - cashOut + cashSales
    ),
    sales_count: sales.total,
  };
}

export async function commerce_register_state(input: {
  principal: CmsPrincipal;
  registerId?: string | number | null;
  storeId?: string | number | null;
  profile?: unknown;
}): Promise<{
  registers: Array<Record<string, unknown>>;
  register: Record<string, unknown> | null;
  session: Record<string, unknown> | null;
  summary: CommerceSessionSummary | null;
}> {
  const profile: CommerceProfile = resolve_commerce_profile(input.profile);
  await authorize(input.principal, profile.registers, "read");
  await authorize(input.principal, profile.sessions, "read");
  const registers = await list_records(profile.registers, {
    page: 1,
    limit: 100,
    sort: profile.register.id,
    direction: "asc",
    filter:
      input.storeId && profile.register.store
        ? { [profile.register.store]: { _eq: String(input.storeId) } }
        : undefined,
  });
  const sessions = await list_records(profile.sessions, {
    filter: {
      [profile.session.status]: { _eq: profile.session.open_value },
    },
    page: 1,
    limit: 100,
  });
  const byRegister = new Map<string, Record<string, unknown>>();
  for (const session of sessions.rows) {
    const key = String(session[profile.session.register] ?? "");
    if (key && !byRegister.has(key)) byRegister.set(key, session);
  }
  const rows: Array<Record<string, unknown>> = [];
  for (const register of registers.rows) {
    const session = byRegister.get(String(register[profile.register.id])) ?? null;
    rows.push({
      ...register,
      session,
      summary: session
        ? await commerce_session_summary(
            session[profile.session.id] as string | number,
            profile
          )
        : null,
    });
  }
  let active: Record<string, unknown> | null = null;
  if (input.registerId) {
    active = rows.find(
      (row) =>
        String(row[profile.register.id]) === String(input.registerId)
    ) ?? null;
  }
  return {
    registers: rows,
    register: active,
    session: (active?.session as Record<string, unknown> | null) ?? null,
    summary: (active?.summary as CommerceSessionSummary | null) ?? null,
  };
}

/**
 * Create a register and open its first session, so a fresh installation is
 * immediately usable from the canvas register element.
 */
export async function commerce_create_register(input: {
  principal: CmsPrincipal;
  name?: string;
  slug?: string;
  location?: string;
  storeId?: string | number | null;
  openingCash?: number;
  cashierName?: string;
  profile?: unknown;
}): Promise<{
  register: Record<string, unknown>;
  session: Record<string, unknown>;
}> {
  const profile: CommerceProfile = resolve_commerce_profile(input.profile);
  const registerPolicy = await authorize(
    input.principal,
    profile.registers,
    "create"
  );
  const name = String(input.name ?? "").trim() || "Main register";
  const slug = String(input.slug ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  if (!slug) {
    throw new EtHttpError(400, "Type a unique link for this register.");
  }
  if (["new", "index"].includes(slug)) {
    throw new EtHttpError(400, "That link is reserved. Choose another one.");
  }
  const existing = await list_records(profile.registers, {
    filter: { [profile.register.slug]: { _eq: slug } },
    limit: 1,
    page: 1,
  });
  if (existing.rows[0]) {
    throw new EtHttpError(409, "That link is already used by another register.");
  }
  let register: Record<string, unknown>;
  try {
    const values: Record<string, unknown> = {};
    assign(values, profile.register.name, name);
    assign(values, profile.register.slug, slug);
    assign(values, profile.register.location, String(input.location ?? ""));
    assign(values, profile.register.store, input.storeId ?? null);
    assign(values, profile.register.active, true);
    const write = await writable_values(profile.registers, values);
    await assert_field_access(
      input.principal,
      profile.registers,
      "create",
      write,
      registerPolicy
    );
    register = await create_record(
      profile.registers,
      write,
      input.principal.user_id
    );
  } catch (error) {
    if (/unique|duplicate|constraint/i.test(String(error))) {
      throw new EtHttpError(409, "That link is already used by another register.");
    }
    throw error;
  }
  const session = await commerce_register_open({
    principal: input.principal,
    registerId: register[profile.register.id] as string | number,
    openingCash: Math.max(0, numeric(input.openingCash)),
    cashierName: input.cashierName,
    profile,
  });
  return { register, session };
}

export async function commerce_register_open(input: {
  principal: CmsPrincipal;
  registerId: string | number;
  openingCash: number;
  cashierName?: string;
  profile?: unknown;
}): Promise<Record<string, unknown>> {
  const profile: CommerceProfile = resolve_commerce_profile(input.profile);
  await authorize(input.principal, profile.registers, "read");
  const policy = await authorize(input.principal, profile.sessions, "create");
  const register = await get_record(profile.registers, input.registerId);
  if (profile.register.active && register[profile.register.active] === false) {
    throw new EtHttpError(409, "This register is not active.");
  }
  const open = await list_records(profile.sessions, {
    filter: {
      _and: [
        { [profile.session.register]: { _eq: String(input.registerId) } },
        { [profile.session.status]: { _eq: profile.session.open_value } },
      ],
    },
    limit: 1,
    page: 1,
  });
  if (open.rows[0]) {
    throw new EtHttpError(409, "This register already has an open session.");
  }
  const values: Record<string, unknown> = {};
  assign(values, profile.session.register, String(input.registerId));
  assign(
    values,
    profile.session.cashier,
    input.cashierName || input.principal.label
  );
  assign(values, profile.session.opening, Math.max(0, numeric(input.openingCash)));
  assign(values, profile.session.cash_in, 0);
  assign(values, profile.session.cash_out, 0);
  assign(
    values,
    profile.session.expected,
    Math.max(0, numeric(input.openingCash))
  );
  assign(values, profile.session.status, profile.session.open_value);
  assign(values, profile.session.opened, new Date().toISOString());
  if (profile.session.open_key) {
    // Hidden unique field: one open session per register. Closed sessions set
    // this back to null so the constraint only covers the open row.
    assign(values, profile.session.open_key, String(input.registerId));
  }
  const write = await writable_values(profile.sessions, values);
  await assert_field_access(
    input.principal,
    profile.sessions,
    "create",
    write,
    policy
  );
  try {
    return await create_record(
      profile.sessions,
      write,
      input.principal.user_id
    );
  } catch (error) {
    if (error instanceof EtHttpError && error.status === 409) {
      throw new EtHttpError(409, "This register already has an open session.");
    }
    throw error;
  }
}

export async function commerce_register_close(input: {
  principal: CmsPrincipal;
  sessionId: string | number;
  closingCash: number;
  profile?: unknown;
}): Promise<Record<string, unknown>> {
  const profile: CommerceProfile = resolve_commerce_profile(input.profile);
  const policy = await authorize(input.principal, profile.sessions, "update");
  return await run_cms_transaction(async (tx) => {
    const session = await get_record(profile.sessions, input.sessionId, tx);
    if (
      String(session[profile.session.status] ?? "") !==
      profile.session.open_value
    ) {
      throw new EtHttpError(409, "This register session is already closed.");
    }
    const summary = await commerce_session_summary(input.sessionId, profile);
    const variance = round_money(
      numeric(input.closingCash) - summary.expected_cash
    );
    const values: Record<string, unknown> = {};
    assign(values, profile.session.cash_in, summary.cash_in);
    assign(values, profile.session.cash_out, summary.cash_out);
    assign(values, profile.session.expected, summary.expected_cash);
    assign(
      values,
      profile.session.closing,
      round_money(numeric(input.closingCash))
    );
    assign(values, profile.session.variance, variance);
    assign(values, profile.session.status, profile.session.closed_value);
    assign(values, profile.session.closed, new Date().toISOString());
    if (profile.session.open_key) {
      assign(values, profile.session.open_key, null);
    }
    const write = await writable_values(profile.sessions, values);
    await assert_field_access(
      input.principal,
      profile.sessions,
      "update",
      write,
      policy
    );
    return await update_record(
      profile.sessions,
      input.sessionId,
      write,
      input.principal.user_id,
      { client: tx }
    );
  });
}

export async function commerce_cash_movement(input: {
  principal: CmsPrincipal;
  sessionId: string | number;
  type: "in" | "out";
  amount: number;
  reason?: string;
  profile?: unknown;
}): Promise<Record<string, unknown>> {
  const profile: CommerceProfile = resolve_commerce_profile(input.profile);
  const policy = await authorize(
    input.principal,
    profile.cash_movements,
    "create"
  );
  const session = await get_record(profile.sessions, input.sessionId);
  if (
    String(session[profile.session.status] ?? "") !==
    profile.session.open_value
  ) {
    throw new EtHttpError(409, "This register session is closed.");
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new EtHttpError(400, "Enter a positive amount.");
  }
  const values: Record<string, unknown> = {};
  assign(values, profile.cash_movement.session, String(input.sessionId));
  assign(
    values,
    profile.cash_movement.type,
    input.type === "out"
      ? profile.cash_movement.out_value
      : profile.cash_movement.in_value
  );
  assign(values, profile.cash_movement.amount, round_money(input.amount));
  assign(values, profile.cash_movement.reason, input.reason ?? "");
  const write = await writable_values(profile.cash_movements, values);
  await assert_field_access(
    input.principal,
    profile.cash_movements,
    "create",
    write,
    policy
  );
  return await create_record(
    profile.cash_movements,
    write,
    input.principal.user_id
  );
}

export async function commerce_return(input: {
  principal: CmsPrincipal;
  saleId: string | number;
  reason?: string;
  refundMethod?: string;
  lines?: Array<{ line_id: string | number; quantity: number }>;
  profile?: unknown;
}): Promise<Record<string, unknown>> {
  const profile: CommerceProfile = resolve_commerce_profile(input.profile);
  const saleReadPolicy = await authorize(
    input.principal,
    profile.sales,
    "read"
  );
  const refundPolicy = await authorize(
    input.principal,
    profile.returns,
    "create"
  );
  const movementPolicy = profile.stock_movements
    ? await authorize(input.principal, profile.stock_movements, "create")
    : null;
  const paymentPolicy = profile.payments
    ? await authorize(input.principal, profile.payments, "create")
    : null;
  const salePolicy = await authorize(input.principal, profile.sales, "update");
  const returnLinesAvailable = profile.return_lines
    ? await collection_exists(profile.return_lines)
    : false;
  const requestedInput = Array.isArray(input.lines)
    ? input.lines.filter((entry) => numeric(entry.quantity) > 0)
    : [];
  if (input.lines && input.lines.length > 0 && !returnLinesAvailable) {
    throw new EtHttpError(
      409,
      "Partial refunds need the return-lines collection. Reinstall or upgrade the POS pack."
    );
  }

  return await run_cms_transaction(async (tx) => {
    const sale = await get_record(profile.sales, input.saleId, tx);
    if (
      !(await row_matches_rule_group(
        sale,
        saleReadPolicy.filter,
        input.principal,
        profile.sales
      ))
    ) {
      throw new EtHttpError(403, "This sale is outside your access policy.");
    }
    const status = String(sale[profile.sale.status] ?? "");
    if (status === profile.refunded_status) {
      throw new EtHttpError(409, "This sale was already refunded.");
    }
    if (status === profile.void_status) {
      throw new EtHttpError(409, "A void sale cannot be refunded.");
    }
    if (
      status !== profile.paid_status &&
      status !== profile.partially_refunded_status
    ) {
      throw new EtHttpError(409, "Only paid sales can be refunded.");
    }

    const computed =
      numeric(sale[profile.sale.subtotal]) -
      numeric(sale[profile.sale.discount]) +
      numeric(sale[profile.sale.tax]);
    const saleTotal =
      sale[profile.sale.total] === undefined ||
      sale[profile.sale.total] === null
        ? round_money(Math.max(0, computed))
        : round_money(numeric(sale[profile.sale.total]));

    const saleLines = profile.lines
      ? await list_records(profile.lines, {
          filter: { [profile.line.sale]: { _eq: String(input.saleId) } },
          limit: 1000,
          page: 1,
        })
      : { rows: [] as Array<Record<string, unknown>> };
    const lineMeta = profile.lines ? await get_collection(profile.lines) : null;

    const existingReturns = await list_records(profile.returns, {
      filter: { [profile.refund.sale]: { _eq: String(input.saleId) } },
      limit: 1000,
      page: 1,
    });
    const previousRefunded = round_money(
      existingReturns.rows.reduce(
        (sum, row) => sum + numeric(row[profile.refund.amount]),
        0
      )
    );

    const alreadyReturned = new Map<string, number>();
    if (returnLinesAvailable && existingReturns.rows.length > 0) {
      const returnMeta = await get_collection(profile.returns);
      const returnIds = existingReturns.rows.map((row) =>
        String(row[returnMeta.primary_key])
      );
      const existingLines = await list_records(profile.return_lines, {
        filter: {
          [profile.return_line.return]: { _in: returnIds },
        },
        limit: 2000,
        page: 1,
      });
      for (const row of existingLines.rows) {
        const lineId = String(row[profile.return_line.sale_line] ?? "");
        if (!lineId) continue;
        alreadyReturned.set(
          lineId,
          (alreadyReturned.get(lineId) ?? 0) +
            numeric(row[profile.return_line.quantity])
        );
      }
    }

    const lineValueTotal = saleLines.rows.reduce(
      (sum, line) =>
        sum +
        numeric(line[profile.line.total]) +
        numeric(line[profile.line.tax_amount]),
      0
    );
    const scale =
      lineValueTotal > 0 && saleTotal > 0 ? saleTotal / lineValueTotal : 1;

    const requested: Array<{
      line: Record<string, unknown>;
      lineId: string;
      productId: string;
      quantity: number;
      amount: number;
    }> = [];

    for (const line of saleLines.rows) {
      const lineId = String(
        lineMeta ? line[lineMeta.primary_key] : line.id ?? ""
      );
      const sold = numeric(line[profile.line.quantity]);
      if (!lineId || sold <= 0) continue;
      const returned = alreadyReturned.get(lineId) ?? 0;
      const remaining = round_money(sold - returned);
      if (remaining <= 0) continue;
      let quantity = remaining;
      if (requestedInput.length > 0) {
        const match = requestedInput.find(
          (entry) => String(entry.line_id) === lineId
        );
        if (!match) continue;
        quantity = round_money(numeric(match.quantity));
        if (quantity > remaining + 0.005) {
          throw new EtHttpError(
            409,
            `Only ${remaining} of ${String(
              line[profile.line.name] ?? "this line"
            )} can still be returned.`
          );
        }
      }
      const lineValue =
        numeric(line[profile.line.total]) +
        numeric(line[profile.line.tax_amount]);
      const amount = round_money(
        lineValue * (quantity / sold) * scale
      );
      requested.push({
        line,
        lineId,
        productId: String(line[profile.line.product] ?? ""),
        quantity,
        amount,
      });
    }

    if (requestedInput.length > 0 && requested.length === 0) {
      throw new EtHttpError(
        400,
        "Choose at least one line with a quantity left to return."
      );
    }

    const remainingBalance = round_money(
      Math.max(0, saleTotal - previousRefunded)
    );
    if (remainingBalance <= 0.005) {
      throw new EtHttpError(409, "This sale is already fully refunded.");
    }

    let amount =
      saleLines.rows.length > 0
        ? round_money(
            requested.reduce((sum, entry) => sum + entry.amount, 0)
          )
        : remainingBalance;
    if (amount <= 0) {
      throw new EtHttpError(400, "The refund amount must be positive.");
    }
    if (amount > remainingBalance + 0.005) amount = remainingBalance;

    for (const entry of requested) {
      if (!entry.productId) continue;
      if (profile.product.stock) {
        try {
          const product = await get_record(
            profile.products,
            entry.productId,
            tx
          );
          await update_record(
            profile.products,
            entry.productId,
            {
              [profile.product.stock]:
                numeric(product[profile.product.stock]) + entry.quantity,
            },
            input.principal.user_id,
            { client: tx }
          );
        } catch {
          // The product may have been deleted; the refund still stands.
        }
      }
      if (profile.stock_movements && movementPolicy) {
        const values: Record<string, unknown> = {};
        assign(values, profile.movement.product, entry.productId);
        assign(values, profile.movement.type, profile.movement.return_value);
        assign(values, profile.movement.quantity, entry.quantity);
        assign(values, profile.movement.reference, String(input.saleId));
        assign(
          values,
          profile.movement.notes,
          `Return of ${String(entry.line[profile.line.name] ?? "line")}`
        );
        const write = await writable_values(profile.stock_movements, values);
        await assert_field_access(
          input.principal,
          profile.stock_movements,
          "create",
          write,
          movementPolicy
        );
        await create_record(
          profile.stock_movements,
          write,
          input.principal.user_id,
          { client: tx }
        );
      }
    }

    const method = ["cash", "card", "credit"].includes(
      String(input.refundMethod ?? "").toLowerCase()
    )
      ? String(input.refundMethod).toLowerCase()
      : "cash";
    const refundValues: Record<string, unknown> = {};
    assign(refundValues, profile.refund.sale, String(input.saleId));
    assign(refundValues, profile.refund.reason, input.reason ?? "");
    assign(refundValues, profile.refund.amount, amount);
    assign(refundValues, profile.refund.method, method);
    assign(refundValues, profile.refund.status, profile.refund.completed_value);
    const refundWrite = await writable_values(profile.returns, refundValues);
    await assert_field_access(
      input.principal,
      profile.returns,
      "create",
      refundWrite,
      refundPolicy
    );
    const refundRecord = await create_record(
      profile.returns,
      refundWrite,
      input.principal.user_id,
      { client: tx }
    );
    const returnMeta = await get_collection(profile.returns);
    const returnId = refundRecord[returnMeta.primary_key];

    if (returnLinesAvailable) {
      const returnLinePolicy = await authorize(
        input.principal,
        profile.return_lines,
        "create"
      );
      for (const entry of requested) {
        const values: Record<string, unknown> = {};
        assign(values, profile.return_line.return, String(returnId));
        assign(values, profile.return_line.sale_line, entry.lineId);
        assign(values, profile.return_line.quantity, entry.quantity);
        assign(values, profile.return_line.amount, entry.amount);
        const write = await writable_values(profile.return_lines, values);
        await assert_field_access(
          input.principal,
          profile.return_lines,
          "create",
          write,
          returnLinePolicy
        );
        await create_record(
          profile.return_lines,
          write,
          input.principal.user_id,
          { client: tx }
        );
      }
    }

    if (profile.payments && paymentPolicy) {
      const values: Record<string, unknown> = {};
      assign(values, profile.payment.sale, String(input.saleId));
      assign(values, profile.payment.method, "refund");
      assign(values, profile.payment.amount, -amount);
      assign(values, profile.payment.reference, `REFUND-${String(returnId)}`);
      const write = await writable_values(profile.payments, values);
      await assert_field_access(
        input.principal,
        profile.payments,
        "create",
        write,
        paymentPolicy
      );
      await create_record(
        profile.payments,
        write,
        input.principal.user_id,
        { client: tx }
      );
    }

    const totalRefunded = round_money(previousRefunded + amount);
    const values: Record<string, unknown> = {};
    assign(
      values,
      profile.sale.status,
      totalRefunded >= saleTotal - 0.005
        ? profile.refunded_status
        : profile.partially_refunded_status
    );
    const write = await writable_values(profile.sales, values);
    await assert_field_access(
      input.principal,
      profile.sales,
      "update",
      write,
      salePolicy
    );
    return await update_record(
      profile.sales,
      input.saleId,
      write,
      input.principal.user_id,
      { client: tx }
    );
  });
}