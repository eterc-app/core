import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dbFile = path.join(os.tmpdir(), `eterc-perf-${process.pid}.db`);
process.env.ET_SQLITE_FILE = dbFile;
process.env.ET_DATABASE_PROVIDER = "sqlite";
fs.copyFileSync(path.join(process.cwd(), "prisma", "template.db"), dbFile);

const { ensure_cms_schema } = await import("../src/modules/cms/cms-schema");
const { create_collection, create_record, list_records } = await import(
  "../src/modules/cms/cms-store"
);
const { create_report, run_report } = await import(
  "../src/modules/reports/report-store"
);

const principal = {
  kind: "user",
  user_id: 1,
  user_email: "admin@example.com",
  user_username: "admin",
  api_key_id: null,
  label: "Admin",
  role: { id: 1, name: "Admin", admin_access: true },
} as never;

try {
  await ensure_cms_schema();
  await create_collection({
    name: "perf_items",
    label: "Performance items",
    fields: [
      { name: "name", type: "string", required: true },
      { name: "status", type: "string" },
      { name: "amount", type: "decimal" },
    ],
  });
  const started = Date.now();
  for (let index = 0; index < 2000; index += 1) {
    await create_record("perf_items", {
      name: `Item ${index}`,
      status: index % 2 === 0 ? "open" : "closed",
      amount: index,
    });
  }
  const seedMs = Date.now() - started;

  const listStarted = Date.now();
  const list = await list_records("perf_items", {
    page: 1,
    limit: 25,
    search: "Item 199",
  });
  const listMs = Date.now() - listStarted;
  assert.ok(list.total > 0);

  const report = await create_report({
    name: "Perf open items",
    collection: "perf_items",
    type: "number",
    config: { aggregate: "sum", aggregate_field: "amount", limit: 5000 },
  });
  const reportStarted = Date.now();
  const result = await run_report({ report, principal });
  const reportMs = Date.now() - reportStarted;
  assert.ok((result.values[0] ?? 0) > 0);

  assert.ok(listMs < 1000, `List query took ${listMs}ms`);
  assert.ok(reportMs < 2000, `Report took ${reportMs}ms`);
  console.log(
    `performance checks passed (seed ${seedMs}ms, list ${listMs}ms, report ${reportMs}ms)`
  );
} finally {
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      fs.rmSync(`${dbFile}${suffix}`, { force: true });
    } catch {
      /* ignore */
    }
  }
}
