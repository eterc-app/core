import { EtHttpError } from "@/engine/signals";
import {
  assert_field_access,
  authorize,
  row_matches_rule_group,
} from "@/modules/cms/cms-access";
import {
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

export interface CommerceCartItem {
  product_id: string | number;
  quantity: number;
  /** Per-line discount, capped at the line gross amount. */
  discount?: number;
}

export interface CommercePaymentInput {
  method: string;
  amount: number;
  reference?: string;
}

export interface CommerceCheckoutInput {
  principal: CmsPrincipal;
  items: CommerceCartItem[];
  customerName?: string;
  discount?: number;
  paid?: number;
  paymentMethod?: string;
  /** Split tender. When present it wins over `paymentMethod` / `paid`. */
  payments?: CommercePaymentInput[];
  cashierName?: string;
  idempotencyKey?: string;
  sessionId?: string | number | null;
  registerId?: string | number | null;
  storeId?: string | number | null;
  profile?: unknown;
}

export interface CommerceCheckoutResult {
  sale: Record<string, unknown>;
  sale_id: string;
  sale_no: string;
  lines: Array<Record<string, unknown>>;
  payment: Record<string, unknown>;
  payments: Array<Record<string, unknown>>;
  change: number;
  replayed: boolean;
  currency: string;
}

export const COMMERCE_PAYMENT_METHODS = [
  "cash",
  "card",
  "mobile",
  "credit",
  "bank_transfer",
] as const;

const PAYMENT_METHOD_SET = new Set<string>(COMMERCE_PAYMENT_METHODS);

interface AllocatedPayment {
  method: string;
  amount: number;
  reference: string;
  tendered: number;
}

function numeric(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function round_money(value: number): number {
  return Math.round(value * 100) / 100;
}

export function commerce_payment_method(value: unknown): string {
  const method = String(value ?? "").trim().toLowerCase();
  return /^[a-z0-9_-]{1,40}$/.test(method) ? method : "cash";
}

/**
 * Validate a tender list and split the sale total across it.
 *
 * Non-cash tenders must not exceed the total. Cash is applied to whatever the
 * non-cash tenders leave open, and cash overpayment becomes change. Payment
 * rows store the applied amount, not the tendered cash, so the cash drawer does
 * not count change as sales.
 */
export function allocate_payments(input: {
  total: number;
  payments?: CommercePaymentInput[];
  paymentMethod?: string;
  paid?: number;
  idempotencyKey?: string;
}): { payments: AllocatedPayment[]; paid: number; change: number } {
  const total = round_money(input.total);
  let raw: CommercePaymentInput[];
  if (Array.isArray(input.payments) && input.payments.length > 0) {
    raw = input.payments;
  } else {
    const method = commerce_payment_method(input.paymentMethod ?? "cash");
    // Preserve single-payment compatibility: a card payment is charged the
    // total even when the client sends a larger `paid` value.
    const tendered =
      method === "cash" ? Math.max(0, numeric(input.paid, total)) : total;
    raw = [
      {
        method,
        amount: tendered,
        reference: input.idempotencyKey ?? "",
      },
    ];
  }

  const payments = raw.map((entry, index) => {
    const method = commerce_payment_method(entry.method);
    if (!PAYMENT_METHOD_SET.has(method)) {
      throw new EtHttpError(
        400,
        `Payment ${index + 1} uses an unsupported method '${method}'.`
      );
    }
    const amount = round_money(numeric(entry.amount));
    if (!Number.isFinite(amount) || amount < 0) {
      throw new EtHttpError(400, "Payment amounts cannot be negative.");
    }
    return {
      method,
      amount,
      reference: String(entry.reference ?? ""),
    };
  });

  if (payments.length === 0) {
    throw new EtHttpError(400, "Add at least one payment.");
  }

  const nonCash = payments.filter((payment) => payment.method !== "cash");
  const cash = payments.filter((payment) => payment.method === "cash");
  const nonCashTotal = round_money(
    nonCash.reduce((sum, payment) => sum + payment.amount, 0)
  );
  const cashTotal = round_money(
    cash.reduce((sum, payment) => sum + payment.amount, 0)
  );
  if (nonCashTotal > total + 0.005) {
    throw new EtHttpError(
      400,
      "Card and mobile payments cannot exceed the sale total."
    );
  }
  if (nonCashTotal >= total - 0.005 && cashTotal > 0) {
    throw new EtHttpError(
      400,
      "Non-cash payments already cover the total; remove the cash tender."
    );
  }
  if (round_money(nonCashTotal + cashTotal) + 0.005 < total) {
    throw new EtHttpError(
      400,
      `Amount paid must cover the ${total.toFixed(2)} total.`
    );
  }

  let remainingCash = round_money(Math.max(0, total - nonCashTotal));
  const allocated = payments
    .map((payment) => {
      if (payment.method !== "cash") {
        return {
          ...payment,
          tendered: payment.amount,
        };
      }
      const applied = round_money(
        Math.min(payment.amount, Math.max(0, remainingCash))
      );
      remainingCash = round_money(remainingCash - applied);
      return {
        method: payment.method,
        amount: applied,
        reference: payment.reference,
        tendered: payment.amount,
      };
    })
    .filter((payment) => payment.amount > 0);

  if (allocated.length === 0) {
    throw new EtHttpError(400, "Add at least one payment.");
  }

  const change = round_money(
    Math.max(0, cashTotal - Math.max(0, total - nonCashTotal))
  );
  return {
    payments: allocated,
    paid: round_money(total + change),
    change,
  };
}

/**
 * Drop computed and read-only fields before writing. The profile may point at
 * a formula field for convenience in bindings without tripping the store.
 */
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

function assign(
  target: Record<string, unknown>,
  field: string,
  value: unknown
): void {
  if (field) target[field] = value;
}

async function replay_checkout(
  profile: CommerceProfile,
  sale: Record<string, unknown>
): Promise<CommerceCheckoutResult> {
  const saleId = sale[profile.sale.id] ?? sale.id;
  const lines =
    profile.lines && profile.line.sale
      ? (
          await list_records(profile.lines, {
            filter: { [profile.line.sale]: { _eq: String(saleId) } },
            limit: 500,
            page: 1,
          })
        ).rows
      : [];
  const payments =
    profile.payments && profile.payment.sale
      ? (
          await list_records(profile.payments, {
            filter: { [profile.payment.sale]: { _eq: String(saleId) } },
            limit: 100,
            page: 1,
          })
        ).rows
      : [];
  return {
    sale,
    sale_id: String(saleId),
    sale_no: String(sale[profile.sale.number] ?? saleId),
    lines,
    payment: payments[0] ?? {},
    payments,
    change: round_money(
      Math.max(
        0,
        numeric(sale[profile.sale.paid]) - numeric(sale[profile.sale.total])
      )
    ),
    replayed: true,
    currency: profile.currency,
  };
}

/**
 * Atomic, profile-driven checkout. Validates stock, writes the sale, line
 * items, stock movements and payment in one transaction and returns the
 * original sale when the idempotency key repeats.
 */
export async function commerce_checkout(
  input: CommerceCheckoutInput
): Promise<CommerceCheckoutResult> {
  const profile: CommerceProfile = resolve_commerce_profile(input.profile);
  const productPolicy = await authorize(
    input.principal,
    profile.products,
    "read"
  );
  await authorize(input.principal, profile.sales, "create");
  if (profile.lines) await authorize(input.principal, profile.lines, "create");
  if (profile.payments) {
    await authorize(input.principal, profile.payments, "create");
  }
  if (profile.stock_movements) {
    await authorize(input.principal, profile.stock_movements, "create");
  }

  const idempotencyKey = String(input.idempotencyKey ?? "").trim();
  if (idempotencyKey && profile.sale.idempotency) {
    const existing = await list_records(profile.sales, {
      filter: { [profile.sale.idempotency]: { _eq: idempotencyKey } },
      limit: 1,
      page: 1,
    });
    const sale = existing.rows[0];
    if (sale) {
      return await replay_checkout(profile, sale);
    }
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new EtHttpError(400, "Add at least one product to the cart.");
  }

  let session: Record<string, unknown> | null = null;
  if (input.sessionId && profile.sessions) {
    session = await get_record(profile.sessions, input.sessionId);
    if (
      String(session[profile.session.status] ?? "") !==
      profile.session.open_value
    ) {
      throw new EtHttpError(409, "This register session is closed.");
    }
    if (
      input.registerId &&
      String(session[profile.session.register] ?? "") !==
        String(input.registerId)
    ) {
      throw new EtHttpError(
        400,
        "This session does not belong to the selected register."
      );
    }
  }
  const registerId =
    input.registerId ?? session?.[profile.session.register] ?? null;
  let registerRecord: Record<string, unknown> | null = null;
  if (registerId && profile.registers) {
    registerRecord = await get_record(profile.registers, String(registerId));
    if (
      profile.register.active &&
      registerRecord[profile.register.active] === false
    ) {
      throw new EtHttpError(409, "This register is not active.");
    }
    if (!input.sessionId) {
      throw new EtHttpError(409, "Open the register session before charging.");
    }
  }
  const storeId =
    input.storeId ??
    (registerRecord && profile.register.store
      ? registerRecord[profile.register.store]
      : null) ??
    null;

  const merged = new Map<string, { quantity: number; discount: number }>();
  for (const item of input.items) {
    const key = String(item.product_id ?? "").trim();
    const quantity = numeric(item.quantity);
    if (!key || quantity <= 0) {
      throw new EtHttpError(400, "Each cart line needs a product and quantity.");
    }
    const current = merged.get(key) ?? { quantity: 0, discount: 0 };
    merged.set(key, {
      quantity: current.quantity + quantity,
      discount: current.discount + Math.max(0, numeric(item.discount)),
    });
  }

  try {
    return await run_cms_transaction(async (tx) => {
    const products: Array<Record<string, unknown>> = [];
    for (const [productId, entry] of merged) {
      const quantity = entry.quantity;
      const product = await get_record(profile.products, productId, tx);
      if (
        !(await row_matches_rule_group(
          product,
          productPolicy.filter,
          input.principal,
          profile.products
        ))
      ) {
        throw new EtHttpError(403, "This product is outside your access policy.");
      }
      if (
        profile.product.active &&
        product[profile.product.active] === false
      ) {
        throw new EtHttpError(
          409,
          `${String(product[profile.product.name] ?? "Product")} is not active.`
        );
      }
      if (
        storeId &&
        profile.product.store &&
        product[profile.product.store] &&
        String(product[profile.product.store]) !== String(storeId)
      ) {
        throw new EtHttpError(
          409,
          `${String(product[profile.product.name] ?? "This product")} belongs to another store.`
        );
      }
      if (profile.product.stock) {
        const stock = numeric(product[profile.product.stock]);
        if (stock < quantity) {
          throw new EtHttpError(
            409,
            `Only ${stock} of ${String(
              product[profile.product.name] ?? "product"
            )} remain in stock.`
          );
        }
      }
      products.push({ ...product, __quantity: quantity, __discount: entry.discount });
    }

    const linesInput = products.map((product) => {
      const quantity = numeric(product.__quantity);
      const unitPrice = round_money(numeric(product[profile.product.price]));
      const gross = round_money(quantity * unitPrice);
      const lineDiscount = round_money(
        Math.max(0, Math.min(gross, numeric(product.__discount)))
      );
      const net = round_money(gross - lineDiscount);
      const taxRate = profile.product.tax
        ? numeric(product[profile.product.tax])
        : 0;
      const taxAmount = round_money(net * (taxRate / 100));
      return {
        productId: String(product[profile.product.id] ?? product.id),
        name: String(product[profile.product.name] ?? ""),
        sku: String(product[profile.product.sku] ?? ""),
        quantity,
        unitPrice,
        gross,
        discount: lineDiscount,
        net,
        taxRate,
        taxAmount,
        lineTotal: net,
      };
    });
    const subtotal = round_money(
      linesInput.reduce((total, line) => total + line.net, 0)
    );
    const tax = round_money(
      linesInput.reduce((total, line) => total + line.taxAmount, 0)
    );
    const discount = round_money(
      Math.max(0, Math.min(subtotal, numeric(input.discount)))
    );
    const total = round_money(Math.max(0, subtotal - discount + tax));
    const allocation = allocate_payments({
      total,
      payments: input.payments,
      paymentMethod: input.paymentMethod,
      paid: input.paid,
      idempotencyKey,
    });
    const paid = allocation.paid;
    const change = allocation.change;

    const saleValues: Record<string, unknown> = {};
    assign(saleValues, profile.sale.customer, input.customerName ?? "");
    assign(saleValues, profile.sale.subtotal, subtotal);
    assign(saleValues, profile.sale.discount, discount);
    assign(saleValues, profile.sale.tax, tax);
    assign(saleValues, profile.sale.paid, paid);
    assign(saleValues, profile.sale.status, profile.paid_status);
    assign(saleValues, profile.sale.created, new Date().toISOString());
    assign(
      saleValues,
      profile.sale.cashier,
      input.cashierName || input.principal.label
    );
    assign(
      saleValues,
      profile.sale.idempotency,
      idempotencyKey || null
    );
    assign(saleValues, profile.sale.session, input.sessionId ?? null);
    assign(saleValues, profile.sale.register, registerId);
    assign(saleValues, profile.sale.store, storeId);

    const salesPolicy = await authorize(
      input.principal,
      profile.sales,
      "create"
    );
    const saleWrite = await writable_values(profile.sales, saleValues);
    await assert_field_access(
      input.principal,
      profile.sales,
      "create",
      saleWrite,
      salesPolicy
    );
    const sale = await create_record(
      profile.sales,
      saleWrite,
      input.principal.user_id,
      { client: tx }
    );
    const saleId = sale[profile.sale.id] ?? sale.id;

    const lines: Array<Record<string, unknown>> = [];
    if (profile.lines) {
      const linePolicy = await authorize(
        input.principal,
        profile.lines,
        "create"
      );
      for (const line of linesInput) {
        const values: Record<string, unknown> = {};
        assign(values, profile.line.sale, String(saleId));
        assign(values, profile.line.product, line.productId);
        assign(values, profile.line.name, line.name);
        assign(values, profile.line.sku, line.sku);
        assign(values, profile.line.quantity, line.quantity);
        assign(values, profile.line.price, line.unitPrice);
        assign(values, profile.line.discount, line.discount);
        assign(values, profile.line.tax_rate, line.taxRate);
        assign(values, profile.line.tax_amount, line.taxAmount);
        assign(values, profile.line.total, line.lineTotal);
        const write = await writable_values(profile.lines, values);
        await assert_field_access(
          input.principal,
          profile.lines,
          "create",
          write,
          linePolicy
        );
        const created = await create_record(
          profile.lines,
          write,
          input.principal.user_id,
          { client: tx }
        );
        lines.push(created);
        const product = products.find(
          (entry) =>
            String(entry[profile.product.id] ?? entry.id) === line.productId
        );
        if (product && profile.product.stock) {
          await update_record(
            profile.products,
            line.productId,
            {
              [profile.product.stock]:
                numeric(product[profile.product.stock]) - line.quantity,
            },
            input.principal.user_id,
            { client: tx }
          );
        }
        if (product && profile.stock_movements && profile.movement.product) {
          const movementPolicy = await authorize(
            input.principal,
            profile.stock_movements,
            "create"
          );
          const values: Record<string, unknown> = {};
          assign(values, profile.movement.product, line.productId);
          assign(values, profile.movement.type, profile.movement.sale_value);
          assign(values, profile.movement.quantity, line.quantity);
          assign(values, profile.movement.reference, String(saleId));
          assign(
            values,
            profile.movement.notes,
            `Sale ${String(sale[profile.sale.number] ?? saleId)}`
          );
          const write = await writable_values(
            profile.stock_movements,
            values
          );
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
    }

    const createdPayments: Array<Record<string, unknown>> = [];
    if (profile.payments) {
      const paymentPolicy = await authorize(
        input.principal,
        profile.payments,
        "create"
      );
      for (const tender of allocation.payments) {
        const values: Record<string, unknown> = {};
        assign(values, profile.payment.sale, String(saleId));
        assign(values, profile.payment.method, tender.method);
        assign(values, profile.payment.amount, tender.amount);
        assign(
          values,
          profile.payment.reference,
          tender.reference ||
            (allocation.payments.length === 1 ? idempotencyKey ?? "" : "")
        );
        const write = await writable_values(profile.payments, values);
        await assert_field_access(
          input.principal,
          profile.payments,
          "create",
          write,
          paymentPolicy
        );
        const created = await create_record(
          profile.payments,
          write,
          input.principal.user_id,
          { client: tx }
        );
        createdPayments.push({ ...created, tendered: tender.tendered });
      }
    }
    const payment = createdPayments[0] ?? {};

    return {
      sale,
      sale_id: String(saleId),
      sale_no: String(sale[profile.sale.number] ?? saleId),
      lines,
      payment,
      payments: createdPayments,
      change,
      replayed: false,
      currency: profile.currency,
    };
    });
  } catch (error) {
    // Two requests can pass the pre-check together. The unique idempotency key
    // makes one of them fail; return the sale that won instead of an error.
    if (idempotencyKey && profile.sale.idempotency) {
      const existing = await list_records(profile.sales, {
        filter: { [profile.sale.idempotency]: { _eq: idempotencyKey } },
        limit: 1,
        page: 1,
      });
      const sale = existing.rows[0];
      if (sale) return await replay_checkout(profile, sale);
    }
    throw error;
  }
}
