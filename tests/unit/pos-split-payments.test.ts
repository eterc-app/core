import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { create_test_database } from "../helpers/test-db";

const db = create_test_database("pos-split-payments");

let store: typeof import("@/modules/cms/cms-store");
let managed: typeof import("@/modules/cms/cms-managed");
let installer: typeof import("@/modules/templates/installer");
let posTemplate: typeof import("@/modules/templates/manifests/pos").posTemplate;
let checkout: typeof import("@/modules/app_runtime/commerce/checkout").commerce_checkout;
let register: typeof import("@/modules/app_runtime/commerce/register");

let principal: import("@/modules/cms/cms-types").CmsPrincipal;
let product: Record<string, unknown>;

const as_capability = <T,>(
  capability: string,
  fn: () => Promise<T>
): Promise<T> =>
  Promise.resolve(
    managed.run_with_write_trust({ kind: "capability", capability }, fn)
  );

const sale = (payments: Array<{ method: string; amount: number; reference?: string }>, extra: Record<string, unknown> = {}) =>
  as_capability("commerce.checkout", () =>
    checkout({
      principal,
      items: [{ product_id: product.id as number, quantity: 2 }],
      payments,
      ...extra,
    })
  );

beforeAll(async () => {
  store = await import("@/modules/cms/cms-store");
  managed = await import("@/modules/cms/cms-managed");
  installer = await import("@/modules/templates/installer");
  posTemplate = (await import("@/modules/templates/manifests/pos")).posTemplate;
  checkout = (await import("@/modules/app_runtime/commerce/checkout"))
    .commerce_checkout;
  register = await import("@/modules/app_runtime/commerce/register");

  await (await import("@/modules/cms/cms-schema")).ensure_cms_schema();
  await installer.install_template({
    manifest: posTemplate,
    userId: 1,
    sampleData: true,
  });

  principal = {
    kind: "user",
    user_id: 1,
    user_email: "admin@example.com",
    user_username: "admin",
    api_key_id: null,
    label: "Admin",
    role: {
      id: 1,
      user_level_id: 1,
      name: "Admin",
      slug: "admin",
      description: "",
      app_access: true,
      api_access: true,
      admin_access: true,
      is_system: true,
      parent_role_id: null,
      created_at: 0,
      updated_at: 0,
    },
  };

  product = (
    await store.list_records("pos_products", {
      filter: { sku: { _eq: "COF-001" } },
      limit: 1,
      page: 1,
    })
  ).rows[0]!;
}, 120_000);

afterAll(() => {
  db.cleanup();
});

describe("split tender", () => {
  test("cash plus card writes one payment row per tender", async () => {
    const result = await sale([
      { method: "cash", amount: 2, reference: "cash-1" },
      { method: "card", amount: 3, reference: "card-1" },
    ]);
    expect(result.change).toBe(0);
    expect(Number(result.sale.paid)).toBe(5);
    expect(result.payments).toHaveLength(2);
    expect(result.payments.map((payment) => payment.method)).toEqual([
      "cash",
      "card",
    ]);
    expect(result.payments.map((payment) => Number(payment.amount))).toEqual([
      2, 3,
    ]);
  });

  test("cash overpayment produces change and stores the applied amount", async () => {
    const result = await sale([{ method: "cash", amount: 10 }]);
    expect(result.change).toBe(5);
    expect(Number(result.sale.paid)).toBe(10);
    expect(result.payments).toHaveLength(1);
    expect(Number(result.payments[0]?.amount)).toBe(5);
    expect(Number((result.payments[0] as { tendered?: number }).tendered)).toBe(
      10
    );
  });

  test("underpayment is rejected", async () => {
    await expect(
      sale([
        { method: "cash", amount: 2 },
        { method: "card", amount: 2 },
      ])
    ).rejects.toThrow(/cover the 5\.00 total/i);
  });

  test("non-cash tenders cannot exceed the total", async () => {
    await expect(
      sale([{ method: "card", amount: 6 }])
    ).rejects.toThrow(/cannot exceed/i);
  });

  test("unknown payment methods are rejected", async () => {
    await expect(
      sale([{ method: "crypto", amount: 5 }])
    ).rejects.toThrow(/unsupported method/i);
  });
});

describe("register summary and refunds", () => {
  test("cash drawer counts only the cash part of a split sale", async () => {
    const registerRow = await store.create_record("pos_registers", {
      name: "Split register",
      slug: "split-register",
      active: true,
    });
    const session = await as_capability("commerce.register.open", () =>
      register.commerce_register_open({
        principal,
        registerId: registerRow.id as number,
        openingCash: 20,
      })
    );
    const result = await sale(
      [
        { method: "cash", amount: 2 },
        { method: "card", amount: 3 },
      ],
      {
        sessionId: session.id as number,
        registerId: registerRow.id as number,
      }
    );
    expect(result.payments).toHaveLength(2);

    const summary = await register.commerce_session_summary(
      session.id as number
    );
    expect(summary.cash_sales).toBe(2);
    expect(summary.sales_count).toBe(1);
    expect(summary.expected_cash).toBe(22);
  });

  test("a split sale can be refunded for its full total", async () => {
    const before = Number(
      (await store.get_record("pos_products", product.id as number)).stock
    );
    const result = await sale([
      { method: "cash", amount: 2 },
      { method: "card", amount: 3 },
    ]);
    expect(result.payments).toHaveLength(2);

    const returned = await as_capability("commerce.refund", () =>
      register.commerce_return({
        principal,
        saleId: result.sale_id,
        reason: "Split refund",
      })
    );
    expect(returned.status).toBe("refunded");
    const returnRows = await store.list_records("pos_returns", {
      filter: { sale_id: { _eq: result.sale_id } },
      limit: 10,
      page: 1,
    });
    expect(returnRows.total).toBe(1);
    expect(Number(returnRows.rows[0]?.amount)).toBe(5);

    const refundPayments = await store.list_records("pos_payments", {
      filter: {
        _and: [
          { sale_id: { _eq: result.sale_id } },
          { method: { _eq: "refund" } },
        ],
      },
      limit: 10,
      page: 1,
    });
    expect(refundPayments.total).toBe(1);
    expect(Number(refundPayments.rows[0]?.amount)).toBe(-5);

    const after = Number(
      (await store.get_record("pos_products", product.id as number)).stock
    );
    expect(after).toBe(before);
  });
});
