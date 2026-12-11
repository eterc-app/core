import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { create_test_database } from "../helpers/test-db";

const db = create_test_database("pos-line-tax-refund");

let store: typeof import("@/modules/cms/cms-store");
let managed: typeof import("@/modules/cms/cms-managed");
let installer: typeof import("@/modules/templates/installer");
let posTemplate: typeof import("@/modules/templates/manifests/pos").posTemplate;
let checkout: typeof import("@/modules/app_runtime/commerce/checkout").commerce_checkout;
let register: typeof import("@/modules/app_runtime/commerce/register");

let principal: import("@/modules/cms/cms-types").CmsPrincipal;
let latte: Record<string, unknown>;
let sandwich: Record<string, unknown>;

const as_capability = <T,>(
  capability: string,
  fn: () => Promise<T>
): Promise<T> =>
  Promise.resolve(
    managed.run_with_write_trust({ kind: "capability", capability }, fn)
  );

const sale = (
  items: Array<{ product_id: string | number; quantity: number; discount?: number }>,
  extra: Record<string, unknown> = {}
) =>
  as_capability("commerce.checkout", () =>
    checkout({
      principal,
      items,
      paid: 100,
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

  latte = (
    await store.list_records("pos_products", {
      filter: { sku: { _eq: "COF-002" } },
      limit: 1,
      page: 1,
    })
  ).rows[0]!;
  sandwich = (
    await store.list_records("pos_products", {
      filter: { sku: { _eq: "SND-001" } },
      limit: 1,
      page: 1,
    })
  ).rows[0]!;
}, 120_000);

afterAll(() => {
  db.cleanup();
});

describe("line tax and discounts", () => {
  test("per-line tax is summed into the sale", async () => {
    const result = await sale([{ product_id: latte.id as number, quantity: 2 }]);
    expect(Number(result.sale.subtotal)).toBe(8);
    expect(Number(result.sale.tax)).toBeCloseTo(0.4, 2);
    expect(Number(result.sale.total)).toBeCloseTo(8.4, 2);
    expect(Number(result.lines[0]?.tax_rate)).toBe(5);
    expect(Number(result.lines[0]?.tax_amount)).toBeCloseTo(0.4, 2);
    expect(Number(result.lines[0]?.line_total)).toBe(8);
    expect(String(result.lines[0]?.sku)).toBe("COF-002");
  });

  test("line discount reduces the taxable base", async () => {
    const result = await sale([
      { product_id: latte.id as number, quantity: 2, discount: 1 },
    ]);
    expect(Number(result.sale.subtotal)).toBe(7);
    expect(Number(result.sale.tax)).toBeCloseTo(0.35, 2);
    expect(Number(result.sale.total)).toBeCloseTo(7.35, 2);
    expect(Number(result.lines[0]?.discount)).toBe(1);
  });

  test("mixed tax rates and sale discount round correctly", async () => {
    const result = await sale(
      [
        { product_id: latte.id as number, quantity: 1 },
        { product_id: sandwich.id as number, quantity: 1 },
      ],
      { discount: 1 }
    );
    // Latte 4 + 5% = 0.20, sandwich 6.50 + 10% = 0.65
    expect(Number(result.sale.subtotal)).toBe(10.5);
    expect(Number(result.sale.tax)).toBeCloseTo(0.85, 2);
    expect(Number(result.sale.total)).toBeCloseTo(10.35, 2);
  });
});

describe("partial refunds", () => {
  test("a line quantity can be refunded twice before the sale is fully refunded", async () => {
    const stockBefore = Number(
      (await store.get_record("pos_products", latte.id as number)).stock
    );
    const sold = await sale([
      { product_id: latte.id as number, quantity: 2 },
    ]);
    const line = sold.lines[0]!;

    const first = await as_capability("commerce.refund", () =>
      register.commerce_return({
        principal,
        saleId: sold.sale_id,
        reason: "One returned",
        lines: [{ line_id: line.id as number, quantity: 1 }],
      })
    );
    expect(first.status).toBe("partially_refunded");
    const firstReturns = await store.list_records("pos_returns", {
      filter: { sale_id: { _eq: sold.sale_id } },
      limit: 10,
      page: 1,
    });
    expect(Number(firstReturns.rows[0]?.amount)).toBeCloseTo(4.2, 2);
    const firstLines = await store.list_records("pos_return_lines", {
      filter: { return_id: { _eq: String(firstReturns.rows[0]?.id) } },
      limit: 10,
      page: 1,
    });
    expect(Number(firstLines.rows[0]?.quantity)).toBe(1);
    expect(
      Number((await store.get_record("pos_products", latte.id as number)).stock)
    ).toBe(stockBefore - 1);

    const second = await as_capability("commerce.refund", () =>
      register.commerce_return({
        principal,
        saleId: sold.sale_id,
        reason: "Last one returned",
        lines: [{ line_id: line.id as number, quantity: 1 }],
      })
    );
    expect(second.status).toBe("refunded");
    expect(
      Number((await store.get_record("pos_products", latte.id as number)).stock)
    ).toBe(stockBefore);
  });

  test("refunding more than was sold is rejected", async () => {
    const sold = await sale([
      { product_id: latte.id as number, quantity: 1 },
    ]);
    const line = sold.lines[0]!;
    await expect(
      as_capability("commerce.refund", () =>
        register.commerce_return({
          principal,
          saleId: sold.sale_id,
          lines: [{ line_id: line.id as number, quantity: 2 }],
        })
      )
    ).rejects.toThrow(/can still be returned/i);
  });

  test("a void sale cannot be refunded", async () => {
    const sold = await sale([
      { product_id: latte.id as number, quantity: 1 },
    ]);
    await managed.run_with_write_trust(
      managed.admin_write_trust(1),
      () => store.update_record("pos_sales", sold.sale_id, { status: "void" })
    );
    await expect(
      as_capability("commerce.refund", () =>
        register.commerce_return({
          principal,
          saleId: sold.sale_id,
        })
      )
    ).rejects.toThrow(/void sale/i);
  });
});
