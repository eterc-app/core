import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { create_test_database } from "../helpers/test-db";

const db = create_test_database("pos-idempotency");

let store: typeof import("@/modules/cms/cms-store");
let managed: typeof import("@/modules/cms/cms-managed");
let installer: typeof import("@/modules/templates/installer");
let posTemplate: typeof import("@/modules/templates/manifests/pos").posTemplate;
let checkout: typeof import("@/modules/app_runtime/commerce/checkout").commerce_checkout;
let register: typeof import("@/modules/app_runtime/commerce/register");

let principal: import("@/modules/cms/cms-types").CmsPrincipal;
let product: Record<string, unknown>;
let registerRow: Record<string, unknown>;

const as_capability = <T,>(
  capability: string,
  fn: () => Promise<T>
): Promise<T> =>
  Promise.resolve(
    managed.run_with_write_trust({ kind: "capability", capability }, fn)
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

  registerRow = await store.create_record("pos_registers", {
    name: "Idempotency register",
    slug: "idempotency-register",
    active: true,
  });
}, 120_000);

afterAll(() => {
  db.cleanup();
});

describe("one open session per register", () => {
  test("a fresh install has the unique open-key field", async () => {
    const collection = await store.get_collection("pos_register_sessions");
    const field = collection.fields.find((entry) => entry.name === "open_key");
    expect(field?.unique).toBe(true);
    expect(field?.hidden).toBe(true);
  });

  test("opening a session writes its register key", async () => {
    const session = await as_capability("commerce.register.open", () =>
      register.commerce_register_open({
        principal,
        registerId: registerRow.id as number,
        openingCash: 50,
      })
    );
    expect(session.open_key).toBe(String(registerRow.id));
    expect(session.status).toBe("open");
  });

  test("a second open session for the same register is rejected", async () => {
    await expect(
      as_capability("commerce.register.open", () =>
        register.commerce_register_open({
          principal,
          registerId: registerRow.id as number,
          openingCash: 10,
        })
      )
    ).rejects.toThrow(/already has an open session/i);

    await expect(
      as_capability("commerce.register.open", () =>
        store.create_record("pos_register_sessions", {
          register_id: String(registerRow.id),
          cashier_name: "Duplicate",
          opening_cash: 10,
          expected_cash: 10,
          status: "open",
          opened_at: new Date().toISOString(),
          open_key: String(registerRow.id),
        })
      )
    ).rejects.toThrow(/unique|already/i);
  });

  test("closing the session releases the key", async () => {
    const open = (
      await store.list_records("pos_register_sessions", {
        filter: {
          _and: [
            { register_id: { _eq: String(registerRow.id) } },
            { status: { _eq: "open" } },
          ],
        },
        limit: 1,
        page: 1,
      })
    ).rows[0];
    expect(open).toBeTruthy();
    const closed = await as_capability("commerce.register.close", () =>
      register.commerce_register_close({
        principal,
        sessionId: open!.id as number,
        closingCash: 50,
      })
    );
    expect(closed.status).toBe("closed");
    expect(closed.open_key).toBeNull();

    const reopened = await as_capability("commerce.register.open", () =>
      register.commerce_register_open({
        principal,
        registerId: registerRow.id as number,
        openingCash: 20,
      })
    );
    expect(reopened.status).toBe("open");
  });
});

describe("persistent idempotency", () => {
  test("the same key returns the original sale, not a second one", async () => {
    const key = "retry-after-network-error";
    const first = await as_capability("commerce.checkout", () =>
      checkout({
        principal,
        items: [{ product_id: product.id as number, quantity: 1 }],
        paid: 10,
        idempotencyKey: key,
      })
    );
    const second = await as_capability("commerce.checkout", () =>
      checkout({
        principal,
        items: [{ product_id: product.id as number, quantity: 1 }],
        paid: 10,
        idempotencyKey: key,
      })
    );
    expect(second.sale_id).toBe(first.sale_id);
    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);

    const rows = await store.list_records("pos_sales", {
      filter: { idempotency_key: { _eq: key } },
      limit: 10,
      page: 1,
    });
    expect(rows.total).toBe(1);
  });

  test("two submits with one key create one sale", async () => {
    const key = "double-click-charge";
    const first = await as_capability("commerce.checkout", () =>
      checkout({
        principal,
        items: [{ product_id: product.id as number, quantity: 1 }],
        paid: 10,
        idempotencyKey: key,
      })
    );
    const second = await as_capability("commerce.checkout", () =>
      checkout({
        principal,
        items: [{ product_id: product.id as number, quantity: 1 }],
        paid: 10,
        idempotencyKey: key,
      })
    );
    expect(second.sale_id).toBe(first.sale_id);
    const rows = await store.list_records("pos_sales", {
      filter: { idempotency_key: { _eq: key } },
      limit: 10,
      page: 1,
    });
    expect(rows.total).toBe(1);
  });

  test("a different key still creates a new sale", async () => {
    const a = await as_capability("commerce.checkout", () =>
      checkout({
        principal,
        items: [{ product_id: product.id as number, quantity: 1 }],
        paid: 10,
        idempotencyKey: "sale-a",
      })
    );
    const b = await as_capability("commerce.checkout", () =>
      checkout({
        principal,
        items: [{ product_id: product.id as number, quantity: 1 }],
        paid: 10,
        idempotencyKey: "sale-b",
      })
    );
    expect(a.sale_id).not.toBe(b.sale_id);
  });
});
