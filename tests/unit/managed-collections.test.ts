import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { create_test_database } from "../helpers/test-db";

/**
 * The Phase 2 security gate:
 * a cashier must not be able to create or edit sales, payments, sessions, cash
 * movements or returns through a generic form or API. Only a capability (or an
 * administrator correction) may write them.
 */

const db = create_test_database("managed-collections");

let ensure_cms_schema: typeof import("@/modules/cms/cms-schema").ensure_cms_schema;
let store: typeof import("@/modules/cms/cms-store");
let access: typeof import("@/modules/cms/cms-access");
let audit: typeof import("@/modules/cms/cms-audit");
let managed: typeof import("@/modules/cms/cms-managed");
let installer: typeof import("@/modules/templates/installer");
let posTemplate: typeof import("@/modules/templates/manifests/pos").posTemplate;
let capabilities: typeof import("@/modules/app_runtime/capabilities");
let cmsApps: typeof import("@/modules/cms/cms-apps");

let cashier: import("@/modules/cms/cms-types").CmsPrincipal;
let posAppId = "";
let posPageSlug = "";

beforeAll(async () => {
  ensure_cms_schema = (await import("@/modules/cms/cms-schema")).ensure_cms_schema;
  store = await import("@/modules/cms/cms-store");
  access = await import("@/modules/cms/cms-access");
  audit = await import("@/modules/cms/cms-audit");
  managed = await import("@/modules/cms/cms-managed");
  installer = await import("@/modules/templates/installer");
  posTemplate = (await import("@/modules/templates/manifests/pos")).posTemplate;
  capabilities = await import("@/modules/app_runtime/capabilities");
  cmsApps = await import("@/modules/cms/cms-apps");

  await ensure_cms_schema();
  await installer.install_template({
    manifest: posTemplate,
    userId: 1,
    sampleData: true,
  });

  const cashierRole = (await access.list_roles()).find(
    (role) => role.name === "Cashier"
  );
  if (!cashierRole) throw new Error("Cashier role was not installed.");

  cashier = {
    kind: "user",
    user_id: 7,
    user_email: "cashier@example.com",
    user_username: "cashier",
    api_key_id: null,
    label: "Cashier",
    role: cashierRole,
  };

  const app = (await cmsApps.list_apps_for_principal(cashier)).find(
    (entry) => entry.slug === "pos"
  );
  if (!app) throw new Error("POS app was not installed.");
  posAppId = app.id;
  const page = (await cmsApps.list_app_pages(app.id, true)).find(
    (entry) => entry.slug === "pos-terminal"
  );
  if (!page) throw new Error("POS terminal page was not installed.");
  posPageSlug = page.slug;
}, 120_000);

afterAll(() => {
  db.cleanup();
});

async function product() {
  const rows = await store.list_records("pos_products", {
    filter: { sku: { _eq: "COF-001" } },
    limit: 1,
    page: 1,
  });
  const row = rows.rows[0];
  if (!row) throw new Error("Sample product missing.");
  return row;
}

describe("managed collection metadata", () => {
  test("the POS pack marks business collections as managed", async () => {
    for (const name of [
      "pos_sales",
      "pos_sale_lines",
      "pos_payments",
      "pos_register_sessions",
      "pos_cash_movements",
      "pos_stock_movements",
      "pos_returns",
    ]) {
      const collection = await store.get_collection(name);
      expect(collection.settings.managed).toBe(true);
      expect(collection.settings.allow_admin_write).toBe(true);
      expect(collection.settings.managed_by?.length).toBeGreaterThan(0);
    }
    const products = await store.get_collection("pos_products");
    expect(products.settings.managed).not.toBe(true);
  });
});

describe("generic write guard", () => {
  test("a cashier cannot create a sale through the store", async () => {
    await expect(
      store.create_record("pos_sales", {
        customer_name: "Forged",
        subtotal: 1,
        paid: 1,
        status: "paid",
      })
    ).rejects.toThrow(/managed/i);
  });

  test("a cashier cannot edit a sale or a payment amount", async () => {
    const db_product = await product();
    const sale = await managed.run_with_write_trust(
      { kind: "capability", capability: "commerce.checkout" },
      () =>
        store.create_record("pos_sales", {
          customer_name: "Legitimate",
          subtotal: 1,
          paid: 1,
          status: "paid",
        })
    );
    await expect(
      store.update_record("pos_sales", sale.id as number, { paid: 999 })
    ).rejects.toThrow(/managed/i);

    const payment = await managed.run_with_write_trust(
      { kind: "capability", capability: "commerce.checkout" },
      () =>
        store.create_record("pos_payments", {
          sale_id: String(sale.id),
          method: "cash",
          amount: 1,
        })
    );
    await expect(
      store.update_record("pos_payments", payment.id as number, { amount: 0 })
    ).rejects.toThrow(/managed/i);
    expect(db_product).toBeTruthy();
  });

  test("a manager can still edit an unmanaged product", async () => {
    const db_product = await product();
    const managerRole = (await access.list_roles()).find(
      (role) => role.name === "Store manager"
    );
    if (!managerRole) throw new Error("Store manager role missing.");
    const manager: import("@/modules/cms/cms-types").CmsPrincipal = {
      kind: "user",
      user_id: 8,
      user_email: "manager@example.com",
      user_username: "manager",
      api_key_id: null,
      label: "Manager",
      role: managerRole,
    };
    const updated = await managed.run_with_write_trust(
      managed.admin_write_trust(manager.user_id),
      () =>
        store.update_record(
          "pos_products",
          db_product.id as number,
          { stock: 123 }
        )
    );
    expect(Number(updated.stock)).toBe(123);
  });

  test("an administrator correction is allowed", async () => {
    const sale = await managed.run_with_write_trust(
      { kind: "capability", capability: "commerce.checkout" },
      () =>
        store.create_record("pos_sales", {
          customer_name: "Correction",
          subtotal: 2,
          paid: 2,
          status: "paid",
        })
    );
    const corrected = await managed.run_with_write_trust(
      managed.admin_write_trust(1),
      () =>
        store.update_record("pos_sales", sale.id as number, {
          customer_name: "Corrected",
        })
    );
    expect(corrected.customer_name).toBe("Corrected");
  });

  test("a capability may only write collections it is declared for", async () => {
    await expect(
      managed.run_with_write_trust(
        { kind: "capability", capability: "commerce.register.state" },
        () =>
          store.create_record("pos_sales", {
            customer_name: "Wrong capability",
            subtotal: 1,
            paid: 1,
            status: "paid",
          })
      )
    ).rejects.toThrow(/managed/i);
  });

  test("rejected writes are audited", async () => {
    const entries = await audit.list_audit_entries(200);
    expect(
      entries.some(
        (entry) =>
          entry.action === "managed.write_rejected" &&
          entry.subject === "pos_sales"
      )
    ).toBe(true);
  });
});

describe("capability runtime", () => {
  test("commerce capabilities are registered", () => {
    const ids = capabilities.listCapabilities("commerce").map((entry) => entry.id);
    expect(ids).toContain("commerce.checkout");
    expect(ids).toContain("commerce.refund");
    expect(ids).toContain("commerce.register.open");
  });

  test("input validation returns a VALIDATION capability error", async () => {
    await expect(
      capabilities.run_capability({
        id: "commerce.checkout",
        input: { items: [] },
        principal: cashier,
        app: { id: posAppId, slug: "pos" },
        page: { id: "terminal", slug: posPageSlug },
      })
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  test("a cashier can sell through the capability", async () => {
    const db_product = await product();
    const result = await capabilities.run_capability({
      id: "commerce.checkout",
      input: {
        items: [{ product_id: db_product.id, quantity: 1 }],
        paid: 10,
        idempotency_key: "cashier-capability-sale",
      },
      principal: cashier,
      app: { id: posAppId, slug: "pos" },
      page: { id: "terminal", slug: posPageSlug },
    });
    const data = result.data as {
      sale_id: string;
      sale: Record<string, unknown>;
      replayed: boolean;
    };
    expect(data.sale_id).toBeTruthy();
    expect(data.replayed).toBe(false);
    expect(result.request_id).toBeTruthy();

    const replay = await capabilities.run_capability({
      id: "commerce.checkout",
      input: {
        items: [{ product_id: db_product.id, quantity: 1 }],
        paid: 10,
        idempotency_key: "cashier-capability-sale",
      },
      principal: cashier,
      app: { id: posAppId, slug: "pos" },
      page: { id: "terminal", slug: posPageSlug },
    });
    expect((replay.data as { replayed: boolean }).replayed).toBe(true);
  });

  test("capability runs are audited", async () => {
    const entries = await audit.list_audit_entries(300);
    expect(
      entries.some(
        (entry) =>
          entry.action === "capability.run" &&
          entry.subject === "commerce.checkout"
      )
    ).toBe(true);
  });
});
