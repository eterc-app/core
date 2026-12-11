import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { create_test_database } from "../helpers/test-db";

const db = create_test_database("workflow-capabilities");

let store: typeof import("@/modules/cms/cms-store");
let installer: typeof import("@/modules/templates/installer");
let posTemplate: typeof import("@/modules/templates/manifests/pos").posTemplate;
let flowStore: typeof import("@/modules/flows/flow-store");
let flowRunner: typeof import("@/modules/flows/flow-runner");

let product: Record<string, unknown>;
const principal = {
  kind: "user" as const,
  user_id: 1,
  role_id: 1,
  role_name: "Admin",
  admin: true,
  email: "admin@example.com",
};

beforeAll(async () => {
  store = await import("@/modules/cms/cms-store");
  installer = await import("@/modules/templates/installer");
  posTemplate = (await import("@/modules/templates/manifests/pos")).posTemplate;
  flowStore = await import("@/modules/flows/flow-store");
  flowRunner = await import("@/modules/flows/flow-runner");

  await (await import("@/modules/cms/cms-schema")).ensure_cms_schema();
  await installer.install_template({
    manifest: posTemplate,
    userId: 1,
    sampleData: true,
  });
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

async function graph(flowId: string, revision: number, capability: string, input: Record<string, unknown>) {
  const operationId = `cap-${flowId}`;
  await flowStore.save_flow_graph(
    flowId,
    revision,
    [
      {
        id: operationId,
        name: "Capability",
        key: "capability",
        type: "capability",
        options: { capability, input },
      },
    ],
    operationId
  );
}

describe("capability flow step", () => {
  test("calls a capability and exposes its output", async () => {
    const created = await flowStore.create_flow({
      name: "Flow capability checkout",
      trigger: "manual",
      options: { collections: ["pos_sales"], location: ["item"] },
      status: "active",
    });
    await graph(created.flow.id, created.flow.revision, "commerce.checkout", {
      items: [{ product_id: product.id, quantity: 1 }],
      paid: 10,
      idempotency_key: "flow-capability-checkout",
    });
    const run = await flowRunner.run_flow({
      flow: (await flowStore.get_flow(created.flow.id))!,
      trigger: { type: "manual", payload: {} },
      principal,
    });
    expect(run.status).toBe("success");
    const output = run.result as Record<string, unknown>;
    expect(output.sale_id).toBeTruthy();
  });

  test("an unknown capability fails the step", async () => {
    const created = await flowStore.create_flow({
      name: "Flow unknown capability",
      trigger: "manual",
      options: { collections: ["pos_sales"], location: ["item"] },
      status: "active",
    });
    await graph(created.flow.id, created.flow.revision, "missing.capability", {});
    const run = await flowRunner.run_flow({
      flow: (await flowStore.get_flow(created.flow.id))!,
      trigger: { type: "manual", payload: {} },
      principal,
    });
    expect(run.status).toBe("error");
    expect(run.error?.message ?? "").toMatch(/not registered/i);
  });
});
