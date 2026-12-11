/**
 * Install (or upgrade) the POS template and seed a demo catalog, an open
 * register session and a few sample sales so the composed POS app can be
 * demonstrated immediately.
 *
 * Usage:
 *   npm run seed:pos
 *   npm run seed:pos -- --no-sales
 *
 * The script is idempotent: products are upserted by SKU, registers by slug,
 * and demo sales use fixed idempotency keys.
 */
import { ensure_cms_schema } from "../src/modules/cms/cms-schema";
import {
  create_record,
  delete_record,
  list_records,
  update_record,
} from "../src/modules/cms/cms-store";
import { install_template } from "../src/modules/templates/installer";
import { posTemplate } from "../src/modules/templates/manifests";
import { commerce_checkout } from "../src/modules/app_runtime/commerce/checkout";
import { run_with_write_trust } from "../src/modules/cms/cms-managed";

const no_sales = process.argv.includes("--no-sales");
const userId = Number(process.env.ET_DEMO_USER_ID ?? 1) || 1;

/** Seeding writes managed POS collections as the installer, not as a cashier. */
const as_installer = <T,>(fn: () => Promise<T>): Promise<T> =>
  Promise.resolve(
    run_with_write_trust(
      { kind: "installer", template: "pos-demo-seed" },
      fn
    )
  );

const principal = {
  kind: "user",
  user_id: userId,
  user_email: "demo@example.com",
  user_username: "demo",
  api_key_id: null,
  label: "Demo cashier",
  role: {
    id: 1,
    name: "Admin",
    admin_access: true,
  },
} as never;

const SAMPLE_KEYS: Record<string, string> = {
  pos_categories: "name",
  pos_products: "sku",
  pos_registers: "slug",
};

const DEMO_SALES = [
  {
    key: "sample-pos-sale-1",
    customer: "Walk-in",
    payment: "cash",
    paid: 20,
    items: [
      { sku: "COF-001", quantity: 2 },
      { sku: "BAK-001", quantity: 1 },
    ],
  },
  {
    key: "sample-pos-sale-2",
    customer: "Ama Mensah",
    payment: "card",
    paid: undefined,
    items: [
      { sku: "SND-001", quantity: 1 },
      { sku: "WTR-001", quantity: 2 },
    ],
  },
  {
    key: "sample-pos-sale-3",
    customer: "Kofi Boateng",
    payment: "cash",
    paid: 20,
    items: [
      { sku: "COF-002", quantity: 1 },
      { sku: "BAK-002", quantity: 2 },
    ],
  },
];

await ensure_cms_schema();

const install = await install_template({
  manifest: posTemplate,
  userId,
  sampleData: true,
});
console.log(
  `POS template: ${install.pages_created.length} page(s), ${install.apps_created.length} app(s), ${install.reports_created.length} report(s), ${install.prints_created.length} print format(s) created.`
);

let seeded = 0;
for (const sample of posTemplate.samples ?? []) {
  const key = SAMPLE_KEYS[sample.collection];
  if (!key) continue;
  for (const row of sample.rows) {
    const value = row[key];
    if (value === undefined || value === null) continue;
    const existing = await list_records(sample.collection, {
      filter: { [key]: { _eq: typeof value === "string" ? value : String(value) } },
      limit: 1,
      page: 1,
    });
    if (existing.rows[0]) {
      // Keep demo products aligned with the current sample catalog. Products
      // are the only demo collection whose name/price changes between
      // versions, so upsert them by SKU.
      if (sample.collection === "pos_products") {
        await update_record(
          sample.collection,
          existing.rows[0].id as string | number,
          row,
          userId
        );
        seeded += 1;
      }
      continue;
    }
    await create_record(sample.collection, row, userId);
    seeded += 1;
  }
}
console.log(`Demo catalog: ${seeded} record(s) upserted.`);

const registerRows = await list_records("pos_registers", {
  filter: { slug: { _eq: "main-register" } },
  limit: 1,
  page: 1,
});
const register =
  registerRows.rows[0] ??
  (
    await list_records("pos_registers", {
      limit: 1,
      page: 1,
      sort: "id",
      direction: "asc",
    })
  ).rows[0];
if (!register) {
  console.error("No register found. Run the POS template install first.");
  process.exit(1);
}

const openSessions = await list_records("pos_register_sessions", {
  filter: {
    _and: [
      { register_id: { _eq: String(register.id) } },
      { status: { _eq: "open" } },
    ],
  },
  limit: 1,
  page: 1,
});
let session = openSessions.rows[0];
if (!session) {
  session = await as_installer(() =>
    create_record(
      "pos_register_sessions",
      {
        register_id: String(register.id),
        cashier_name: "Demo cashier",
        opening_cash: 100,
        cash_in: 0,
        cash_out: 0,
        expected_cash: 100,
        status: "open",
        opened_at: new Date().toISOString(),
      },
      userId
    )
  );
  console.log("Register session: opened with 100.00 float.");
} else {
  console.log("Register session: reusing the open session.");
}

if (!no_sales) {
  // Remove previous demo sales so the sample data always reflects the current
  // catalog and the current element implementation. Products were just reset
  // to their seed stock, so recreating the sales restores a clean state.
  for (const demo of DEMO_SALES) {
    const existingSales = await list_records("pos_sales", {
      filter: { idempotency_key: { _eq: demo.key } },
      limit: 1,
      page: 1,
    });
    const sale = existingSales.rows[0];
    if (!sale) continue;
    const saleId = String(sale.id);
    const lines = await list_records("pos_sale_lines", {
      filter: { sale_id: { _eq: saleId } },
      limit: 1000,
      page: 1,
    });
    for (const line of lines.rows) {
      await as_installer(() =>
        delete_record(
          "pos_sale_lines",
          line.id as string | number,
          userId
        )
      );
    }
    const payments = await list_records("pos_payments", {
      filter: { sale_id: { _eq: saleId } },
      limit: 1000,
      page: 1,
    });
    for (const payment of payments.rows) {
      await as_installer(() =>
        delete_record(
          "pos_payments",
          payment.id as string | number,
          userId
        )
      );
    }
    const movements = await list_records("pos_stock_movements", {
      filter: { reference: { _eq: saleId } },
      limit: 1000,
      page: 1,
    });
    for (const movement of movements.rows) {
      await as_installer(() =>
        delete_record(
          "pos_stock_movements",
          movement.id as string | number,
          userId
        )
      );
    }
    const returns = await list_records("pos_returns", {
      filter: { sale_id: { _eq: saleId } },
      limit: 1000,
      page: 1,
    });
    for (const entry of returns.rows) {
      await as_installer(() =>
        delete_record(
          "pos_returns",
          entry.id as string | number,
          userId
        )
      );
    }
    await as_installer(() =>
      delete_record("pos_sales", sale.id as string | number, userId)
    );
  }

  for (const demo of DEMO_SALES) {
    const items: Array<{ product_id: string | number; quantity: number }> = [];
    for (const item of demo.items) {
      const product = (
        await list_records("pos_products", {
          filter: { sku: { _eq: item.sku } },
          limit: 1,
          page: 1,
        })
      ).rows[0];
      if (!product) {
        console.warn(`Skipping ${demo.key}: product ${item.sku} is missing.`);
        continue;
      }
      items.push({
        product_id: product.id as string | number,
        quantity: item.quantity,
      });
    }
    if (items.length === 0) continue;
    const result = await as_installer(() =>
      commerce_checkout({
        principal,
        items,
        customerName: demo.customer,
        paymentMethod: demo.payment,
        paid: demo.paid,
        cashierName: "Demo cashier",
        sessionId: session.id as string | number,
        registerId: register.id as string | number,
        idempotencyKey: demo.key,
      })
    );
    console.log(
      `Sale ${result.sale_no}: ${result.currency} ${Number(result.sale.total ?? 0).toFixed(2)}${result.replayed ? " (already present)" : ""}`
    );
  }
}

console.log("Sample POS ready.");
console.log("Open /app/pos (POS terminal) or /app/pos/reports.");
