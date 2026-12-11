import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { create_test_database } from "../helpers/test-db";

const db = create_test_database("app-profile");

let settingsModule: typeof import("@/modules/app_runtime/app-settings");
let profileModule: typeof import("@/modules/app_runtime/commerce/profile");
let validator: typeof import("@/modules/app_runtime/profile/validator");
let store: typeof import("@/modules/cms/cms-store");
let installer: typeof import("@/modules/templates/installer");
let posTemplate: typeof import("@/modules/templates/manifests/pos").posTemplate;
let capabilities: typeof import("@/modules/app_runtime/capabilities");
let cmsApps: typeof import("@/modules/cms/cms-apps");

let posAppId = "";
let posPageSlug = "";
let admin: import("@/modules/cms/cms-types").CmsPrincipal;

beforeAll(async () => {
  settingsModule = await import("@/modules/app_runtime/app-settings");
  profileModule = await import("@/modules/app_runtime/commerce/profile");
  validator = await import("@/modules/app_runtime/profile/validator");
  store = await import("@/modules/cms/cms-store");
  installer = await import("@/modules/templates/installer");
  posTemplate = (await import("@/modules/templates/manifests/pos")).posTemplate;
  capabilities = await import("@/modules/app_runtime/capabilities");
  cmsApps = await import("@/modules/cms/cms-apps");

  await (await import("@/modules/cms/cms-schema")).ensure_cms_schema();
  await installer.install_template({
    manifest: posTemplate,
    userId: 1,
    sampleData: true,
  });

  admin = {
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

  const app = (await cmsApps.list_apps_for_principal(admin)).find(
    (entry) => entry.slug === "pos"
  );
  if (!app) throw new Error("POS app was not installed.");
  posAppId = app.id;
  const page = (await cmsApps.list_app_pages(app.id, true)).find(
    (entry) => entry.slug === "pos-terminal"
  );
  if (!page) throw new Error("POS terminal page missing.");
  posPageSlug = page.slug;
}, 120_000);

afterAll(() => {
  db.cleanup();
});

describe("app settings", () => {
  test("normalizes currency, locale, timezone and country", () => {
    const settings = settingsModule.resolve_app_settings({
      currency: "ghs",
      locale: "en-gh",
      timezone: "Africa/Accra",
      country: "gh",
    });
    expect(settings.currency).toBe("GHS");
    expect(settings.locale).toBe("en-GH");
    expect(settings.timezone).toBe("Africa/Accra");
    expect(settings.country).toBe("GH");
  });

  test("falls back to defaults and validates bad values", () => {
    const settings = settingsModule.resolve_app_settings({});
    expect(settings.currency).toBe("USD");
    expect(settings.locale).toBe("en-US");
    expect(settings.timezone).toBe("UTC");
    const check = settingsModule.validate_app_settings({
      currency: "dollars",
      locale: "not a locale!!",
      timezone: "Mars/Olympus",
      country: "Ghana",
    });
    expect(check.valid).toBe(false);
    expect(check.issues.map((issue) => issue.path)).toEqual(
      expect.arrayContaining(["currency", "locale", "timezone", "country"])
    );
  });
});

describe("profile resolution", () => {
  test("app settings apply first and page overrides win", () => {
    const profile = profileModule.resolve_commerce_profile(
      {
        commerce: {
          currency: "GHS",
          products: "app_products",
          product: { price: "amount" },
        },
      },
      {
        currency: "EUR",
        products: "retail_products",
        product: { tax: "vat" },
      }
    );
    expect(profile.currency).toBe("EUR");
    expect(profile.products).toBe("retail_products");
    expect(profile.product.price).toBe("amount");
    expect(profile.product.tax).toBe("vat");
  });

  test("the POS profile validates against the installed schema", async () => {
    const result = await validator.validate_commerce_profile({}, { fresh: true });
    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.profile.sales).toBe("pos_sales");
  });

  test("a missing collection is reported with its exact path", async () => {
    const result = await validator.validate_commerce_profile(
      { commerce: { products: "missing_products" } },
      { fresh: true }
    );
    expect(result.valid).toBe(false);
    expect(result.issues[0]).toMatchObject({
      path: "products",
      collection: "missing_products",
    });
    expect(result.issues[0]?.message).toContain("missing_products");
  });

  test("a missing field is reported with the exact field", async () => {
    const result = await validator.validate_commerce_profile(
      { commerce: { product: { price: "not_a_field" } } },
      { fresh: true }
    );
    expect(result.valid).toBe(false);
    const issue = result.issues.find((entry) => entry.path === "product.price");
    expect(issue).toMatchObject({
      collection: "pos_products",
      field: "not_a_field",
    });
    expect(issue?.message).toContain("not_a_field");
  });

  test("an incompatible field type is rejected", async () => {
    const result = await validator.validate_commerce_profile(
      { commerce: { product: { price: "name" } } },
      { fresh: true }
    );
    expect(result.valid).toBe(false);
    expect(
      result.issues.find((entry) => entry.path === "product.price")?.message
    ).toContain("expected a number field");
  });
});

describe("runtime profile gate", () => {
  test("a capability refuses to run with an invalid profile", async () => {
    const product = (
      await store.list_records("pos_products", {
        filter: { sku: { _eq: "COF-001" } },
        limit: 1,
        page: 1,
      })
    ).rows[0];
    if (!product) throw new Error("Sample product missing.");

    await expect(
      capabilities.run_capability({
        id: "commerce.checkout",
        input: {
          items: [{ product_id: product.id, quantity: 1 }],
          paid: 10,
          idempotency_key: "invalid-profile-sale",
        },
        principal: admin,
        app: { id: posAppId, slug: "pos" },
        page: { id: "terminal", slug: posPageSlug },
        profile: { commerce: { product: { price: "name" } } },
      })
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  test("a valid profile still sells", async () => {
    const product = (
      await store.list_records("pos_products", {
        filter: { sku: { _eq: "COF-001" } },
        limit: 1,
        page: 1,
      })
    ).rows[0];
    if (!product) throw new Error("Sample product missing.");

    const result = await capabilities.run_capability({
      id: "commerce.checkout",
      input: {
        items: [{ product_id: product.id, quantity: 1 }],
        paid: 10,
        idempotency_key: "valid-profile-sale",
      },
      principal: admin,
      app: { id: posAppId, slug: "pos" },
      page: { id: "terminal", slug: posPageSlug },
      profile: { commerce: { currency: "GHS" } },
    });
    expect((result.data as { currency: string }).currency).toBe("GHS");
  });
});
