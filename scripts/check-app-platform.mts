import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";

const dbFile = path.join(os.tmpdir(), `eterc-app-platform-${process.pid}.db`);
process.env.ET_SQLITE_FILE = dbFile;
process.env.ET_DATABASE_PROVIDER = "sqlite";

for (const suffix of ["", "-wal", "-shm"]) {
  try {
    fs.rmSync(`${dbFile}${suffix}`, { force: true });
  } catch {
    // ignore cleanup errors
  }
}

// The starter's template database contains the framework tables that the
// installer normally creates. Copy it so this check exercises the real schema
// bootstrap without depending on a developer's dev.db.
fs.copyFileSync(path.join(process.cwd(), "prisma", "template.db"), dbFile);

const { ensure_cms_schema } = await import("../src/modules/cms/cms-schema");
const {
  create_collection,
  create_record,
  delete_collection,
  delete_record,
  get_record,
  list_collections,
  list_record_revisions,
  list_records,
  run_cms_transaction,
  update_field,
  update_record,
} = await import("../src/modules/cms/cms-store");
const {
  list_recycle_bin,
  restore_recycle_bin,
} = await import("../src/modules/cms/cms-record-audit");
const {
  delete_saved_view,
  list_saved_views,
  save_saved_view,
} = await import("../src/modules/cms/cms-saved-views");
const { import_sheet, parse_workbook } = await import(
  "../src/modules/cms/cms-excel"
);
const {
  list_junction_ids,
  save_junction_ids,
} = await import("../src/modules/cms/cms-relations");
const {
  create_app,
  create_app_menu_item,
  create_app_page,
  create_app_query,
  create_app_share,
  create_app_version,
  delete_app,
  delete_app_share,
  delete_app_version,
  export_app,
  filter_app_pages_by_grant,
  import_app,
  list_app_access,
  list_app_menu,
  list_app_page_revisions,
  list_app_pages,
  list_app_queries,
  list_app_versions,
  list_apps_for_principal,
  app_share_view_counts,
  assert_app_share_rate_limit,
  assert_app_access,
  create_app_share_session,
  get_app_share_session,
  list_app_share_views,
  record_app_share_view,
  resolve_app_share,
  restore_app_page_revision,
  restore_app_version,
  revoke_app_share,
  revoke_app_share_session,
  rotate_app_share,
  share_allows_identity,
  run_app_query,
  save_app_access,
  set_app_page_status,
  update_app_menu_item,
  update_app_page,
} = await import("../src/modules/cms/cms-apps");
const {
  create_app_datasource,
  delete_app_datasource,
  get_app_datasource,
  list_app_datasource_secrets,
  list_app_datasources,
  reencrypt_app_datasource_secrets,
  resolve_datasource_url,
  restore_app_datasource_secret,
  rotate_app_datasource_secret,
  update_app_datasource,
  assert_public_http_url,
} = await import("../src/modules/cms/cms-datasources");
const { evaluate_expression, render_binding, resolve_bindings } = await import(
  "../src/modules/app_runtime/bindings"
);
const {
  delete_app_logic,
  list_app_logic,
  run_app_logic_body,
  run_app_logic_definitions,
  save_app_logic,
} = await import("../src/modules/cms/cms-app-logic");
const { get_public_sso_settings, save_sso_settings } = await import(
  "../src/modules/public_share/sso-store"
);
const { normalize_actions } = await import("../src/modules/app_runtime/actions");
const { load_public_page_data } = await import(
  "../src/modules/app_runtime/page-data"
);
const { normalize_widgets } = await import("../src/modules/app_runtime/widgets");
const { run_page_action } = await import(
  "../src/modules/app_runtime/action-runner"
);
const { registerHook } = await import(
  "../src/modules/app_runtime/extensions"
);
let recordHookCount = 0;
registerHook("record.afterCreate", () => {
  recordHookCount += 1;
});
const {
  create_public_form,
  get_public_form,
  list_form_submissions,
  list_public_forms,
  load_public_form,
  rotate_public_form_token,
  submit_public_form,
  update_form_submission_status,
  update_public_form,
} = await import("../src/modules/cms/cms-forms");
const {
  accept_portal_invite,
  create_portal_invite,
  create_portal_session,
  delete_portal_user,
  list_portal_app_access,
  list_portal_users,
  portal_principal,
  portal_session_from_token,
  save_portal_app_access,
  save_portal_principal_link,
  verify_portal_login,
} = await import("../src/modules/portal/portal-auth");
const { rule_group_to_filter } = await import(
  "../src/modules/cms/cms-access"
);
const {
  create_flow,
  delete_flow,
  save_flow_graph,
} = await import("../src/modules/flows/flow-store");
const { run_flow, resume_due_waits } = await import(
  "../src/modules/flows/flow-runner"
);
const { decide_task } = await import("../src/modules/flows/flow-approval");
const {
  list_flow_tasks,
  list_notifications,
  unread_notification_count,
  add_comment,
  list_comments,
} = await import("../src/modules/flows/flow-tasks");
const {
  create_report,
  delete_report,
  run_report,
  update_report,
} = await import("../src/modules/reports/report-store");
const { report_to_csv, report_to_xlsx } = await import(
  "../src/modules/reports/report-export"
);
const {
  create_print_format,
  delete_print_format,
  render_print_document,
} = await import("../src/modules/reports/print-store");
const {
  create_site_page,
  create_site_preview_token,
  delete_site_page,
  get_site_page,
  list_site_revisions,
  load_published_site_page,
  load_site_collection_records,
  load_site_dynamic_detail,
  load_site_preview_page,
  publish_site_page,
  restore_site_revision,
  save_site_settings,
  update_site_page,
} = await import("../src/modules/site/site-store");
const { install_template } = await import("../src/modules/templates/installer");
const { uninstall_template } = await import("../src/modules/templates/installer");
const { schoolTemplate } = await import(
  "../src/modules/templates/manifests"
);
const { posTemplate } = await import(
  "../src/modules/templates/manifests"
);
const { commerce_checkout } = await import(
  "../src/modules/app_runtime/commerce/checkout"
);
const {
  commerce_cash_movement,
  commerce_create_register,
  commerce_register_close,
  commerce_register_open,
  commerce_register_state,
  commerce_return,
} = await import("../src/modules/app_runtime/commerce/register");
const { run_capability, listCapabilities } = await import(
  "../src/modules/app_runtime/capabilities"
);
const { run_with_write_trust } = await import(
  "../src/modules/cms/cms-managed"
);const { build_workspace_export } = await import(
  "../src/modules/cms/cms-audit"
);
const { restore_workspace } = await import(
  "../src/modules/cms/cms-workspace-restore"
);
const { generate_collection_types } = await import(
  "../src/modules/cms/cms-typegen"
);
const { validate_app_manifest } = await import(
  "../src/modules/app_runtime/app-schema"
);
const { generate_app_draft } = await import(
  "../src/modules/app_runtime/ai-app-generator"
);
const { activeAiProvider } = await import("../src/engine/active/ai-provider");
const principal = {
  kind: "user",
  user_id: 1,
  user_email: "admin@example.com",
  user_username: "admin",
  api_key_id: null,
  label: "Admin",
  role: {
    id: 1,
    name: "Admin",
    admin_access: true,
  },
} as never;

await run_with_write_trust(
  { kind: "installer", template: "app-platform-check" },
  async () => {
try {
  await ensure_cms_schema();
  await create_collection({
    name: "app_check_invoice_lines",
    label: "App Check Invoice Lines",
    fields: [
      { name: "invoice_id", type: "string", required: true },
      { name: "description", type: "string" },
      { name: "amount", type: "decimal" },
      {
        name: "invoice_customer",
        type: "alias",
        interface: "lookup",
        options: {
          relationField: "invoice_id",
          targetCollection: "app_check_invoices",
          targetField: "customer",
        },
      },
    ],
  });
  await create_collection({
    name: "app_check_parents",
    label: "App Check Parents",
    fields: [
      { name: "name", type: "string", required: true },
      {
        name: "children",
        type: "alias",
        interface: "child_records",
        options: {
          collection: "app_check_children",
          parentField: "parent_id",
          allowCreate: true,
          allowDelete: true,
        },
      },
    ],
  });
  await create_collection({
    name: "app_check_children",
    label: "App Check Children",
    fields: [
      { name: "parent_id", type: "string", required: true },
      { name: "label", type: "string" },
      { name: "amount", type: "decimal" },
    ],
  });
  await create_collection({
    name: "app_check_owners",
    label: "App Check Owners",
    fields: [{ name: "name", type: "string", required: true }],
  });
  await create_collection({
    name: "app_check_items",
    label: "App Check Items",
    fields: [
      { name: "name", type: "string", required: true },
      {
        name: "owner_id",
        type: "string",
        interface: "many_to_one",
        options: {
          relatedCollection: "app_check_owners",
          onDelete: "set_null",
        },
      },
      {
        name: "cascade_owner_id",
        type: "string",
        interface: "many_to_one",
        options: {
          relatedCollection: "app_check_owners",
          onDelete: "cascade",
        },
      },
    ],
  });
  await create_collection({
    name: "app_check_tags",
    label: "App Check Tags",
    fields: [{ name: "name", type: "string", required: true }],
  });
  await create_collection({
    name: "app_check_articles",
    label: "App Check Articles",
    fields: [
      { name: "title", type: "string", required: true },
      {
        name: "tags",
        type: "alias",
        interface: "many_to_many_junction",
        options: {
          relatedCollection: "app_check_tags",
          onDelete: "restrict",
        },
      },
    ],
  });
  await create_collection({
    name: "app_check_invoices",
    label: "App Check Invoices",
    fields: [
      { name: "customer", type: "string", required: true },
      { name: "amount", type: "decimal" },
      { name: "paid", type: "decimal" },
      {
        name: "invoice_no",
        type: "string",
        interface: "auto_number",
        options: {
          prefix: "INV-{YYYY}-",
          padding: 4,
          start: 1,
          reset: "year",
        },
      },
      {
        name: "line_total",
        type: "alias",
        interface: "rollup",
        options: {
          childCollection: "app_check_invoice_lines",
          childForeignKey: "invoice_id",
          targetField: "amount",
          aggregate: "sum",
        },
      },
      {
        name: "balance",
        type: "alias",
        interface: "formula",
        options: {
          expression: "amount - paid",
          outputType: "decimal",
        },
      },
      {
        name: "status_label",
        type: "alias",
        interface: "formula",
        options: {
          expression: 'IF(balance > 0, "open", "paid")',
          outputType: "string",
        },
      },
    ],
  });

  const first = await create_record("app_check_invoices", {
    customer: "Ada",
    amount: 100,
    paid: 40,
  });
  assert.equal(first.invoice_no, "INV-2026-0001");
  assert.equal(first.balance, 60);
  assert.equal(first.status_label, "open");
  assert.equal(first.line_total, 0);

  const lineOne = await create_record("app_check_invoice_lines", {
    invoice_id: String(first.id),
    description: "Setup",
    amount: 30,
  });
  await create_record("app_check_invoice_lines", {
    invoice_id: String(first.id),
    description: "Support",
    amount: 20,
  });
  assert.equal(lineOne.invoice_customer, "Ada");

  const invoiceWithLines = await get_record(
    "app_check_invoices",
    first.id as number
  );
  assert.equal(invoiceWithLines.line_total, 50);

  const second = await create_record("app_check_invoices", {
    customer: "Grace",
    amount: 25,
    paid: 25,
  });
  assert.equal(second.invoice_no, "INV-2026-0002");
  assert.equal(second.balance, 0);
  assert.equal(second.status_label, "paid");

  const updated = await update_record("app_check_invoices", first.id as number, {
    paid: 100,
  });
  assert.equal(updated.balance, 0);
  assert.equal(updated.status_label, "paid");

  const fetched = await get_record("app_check_invoices", first.id as number);
  assert.equal(fetched.balance, 0);

  const listed = await list_records("app_check_invoices", { limit: 10 });
  assert.equal(listed.total, 2);
  assert.equal(listed.rows[0]?.invoice_no, "INV-2026-0002");

  const revisions = await list_record_revisions(
    "app_check_invoices",
    first.id as number
  );
  assert.equal(revisions.length, 2);
  assert.equal(revisions[0]?.action, "update");
  assert.equal(revisions[1]?.action, "create");

  await delete_record("app_check_invoices", second.id as number, null);
  const deletedRevisions = await list_record_revisions(
    "app_check_invoices",
    second.id as number
  );
  assert.equal(deletedRevisions.length, 2);
  assert.equal(deletedRevisions[0]?.action, "delete");

  const deleted = await list_recycle_bin(10);
  assert.equal(deleted.length, 1);
  assert.equal(deleted[0]?.collection, "app_check_invoices");
  await restore_recycle_bin(deleted[0]!.id, null);
  const restored = await get_record(
    "app_check_invoices",
    second.id as number
  );
  assert.equal(restored.invoice_no, "INV-2026-0002");

  const beforeRollback = (await list_records("app_check_invoices", { limit: 10 }))
    .total;
  await assert.rejects(async () => {
    await run_cms_transaction(async (tx) => {
      await create_record(
        "app_check_invoices",
        { customer: "Rollback", amount: 1, paid: 0 },
        null,
        { client: tx }
      );
      throw new Error("force rollback");
    });
  }, /force rollback/);
  const afterRollback = (await list_records("app_check_invoices", { limit: 10 }))
    .total;
  assert.equal(afterRollback, beforeRollback);

  const txInvoice = await run_cms_transaction(async (tx) => {
    const invoice = await create_record(
      "app_check_invoices",
      { customer: "Transactional", amount: 80, paid: 20 },
      null,
      { client: tx }
    );
    await create_record(
      "app_check_invoice_lines",
      {
        invoice_id: String(invoice.id),
        description: "Transactional line",
        amount: 80,
      },
      null,
      { client: tx }
    );
    return await get_record("app_check_invoices", invoice.id as number, tx);
  });
  assert.equal(txInvoice.customer, "Transactional");
  assert.equal(txInvoice.line_total, 80);

  const parent = await create_record("app_check_parents", {
    name: "Cascade Parent",
  });
  const child = await create_record("app_check_children", {
    parent_id: String(parent.id),
    label: "Child One",
    amount: 12,
  });
  assert.equal(child.label, "Child One");
  const childList = await list_records("app_check_children", {
    filter: { parent_id: { _eq: String(parent.id) } },
  });
  assert.equal(childList.total, 1);
  await delete_record("app_check_parents", parent.id as number, null);
  const afterCascade = await list_records("app_check_children", {
    filter: { parent_id: { _eq: String(parent.id) } },
  });
  assert.equal(afterCascade.total, 0);

  const tag = await create_record("app_check_tags", { name: "Tag A" });
  const article = await create_record("app_check_articles", {
    title: "Junction article",
  });
  await save_junction_ids({
    sourceCollection: "app_check_articles",
    fieldName: "tags",
    sourceId: article.id as number,
    targetCollection: "app_check_tags",
    targetIds: [tag.id as number],
  });
  assert.deepEqual(
    await list_junction_ids(
      "app_check_articles",
      "tags",
      article.id as number
    ),
    [String(tag.id)]
  );
  await assert.rejects(
    () => delete_record("app_check_tags", tag.id as number, null),
    /still linked/
  );
  await update_field("app_check_articles", "tags", {
    options: {
      relatedCollection: "app_check_tags",
      onDelete: "unlink",
    },
  });
  await delete_record("app_check_tags", tag.id as number, null);
  assert.deepEqual(
    await list_junction_ids(
      "app_check_articles",
      "tags",
      article.id as number
    ),
    []
  );

  const owner = await create_record("app_check_owners", { name: "Owner A" });
  const item = await create_record("app_check_items", {
    name: "Set null item",
    owner_id: String(owner.id),
  });
  await delete_record("app_check_owners", owner.id as number, null);
  const clearedItem = await get_record("app_check_items", item.id as number);
  assert.equal(clearedItem.owner_id, null);

  const cascadeOwner = await create_record("app_check_owners", {
    name: "Owner B",
  });
  const cascadeItem = await create_record("app_check_items", {
    name: "Cascade item",
    cascade_owner_id: String(cascadeOwner.id),
  });
  await delete_record("app_check_owners", cascadeOwner.id as number, null);
  await assert.rejects(() =>
    get_record("app_check_items", cascadeItem.id as number)
  );

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Invoices");
  worksheet.addRow(["customer", "amount", "paid"]);
  worksheet.addRow(["Excel One", 10, 2]);
  worksheet.addRow(["Excel Two", 20, 5]);
  const workbookBuffer = await workbook.xlsx.writeBuffer();
  const parsed = await parse_workbook(
    Buffer.from(workbookBuffer as ArrayBuffer),
    "invoices.xlsx"
  );
  const excelSheet = parsed.sheets[0]!;
  assert.deepEqual(excelSheet.headers, ["customer", "amount", "paid"]);
  assert.equal(excelSheet.total_rows, 2);
  const dryRun = await import_sheet({
    collection: "app_check_invoices",
    sheet: excelSheet,
    mapping: {
      customer: "customer",
      amount: "amount",
      paid: "paid",
    },
    dry_run: true,
    actorUserId: null,
  });
  assert.equal(dryRun.imported, 0);
  assert.equal(dryRun.failed, 0);
  assert.equal(dryRun.total, 2);
  const imported = await import_sheet({
    collection: "app_check_invoices",
    sheet: excelSheet,
    mapping: {
      customer: "customer",
      amount: "amount",
      paid: "paid",
    },
    dry_run: false,
    actorUserId: null,
  });
  assert.equal(imported.imported, 2);
  assert.equal(imported.failed, 0);

  const view = await save_saved_view(
    {
      collection: "app_check_invoices",
      name: "Open invoices",
      filters: { _and: [{ status: { _eq: "open" } }] },
      sort: { field: "invoice_no", direction: "desc" },
      columns: ["invoice_no", "customer", "balance"],
      layout: "table",
      visibility: "private",
    },
    principal
  );
  assert.equal(view.name, "Open invoices");
  const views = await list_saved_views("app_check_invoices", principal);
  assert.equal(views.length, 1);
  const updatedView = await save_saved_view(
    {
      id: view.id,
      collection: "app_check_invoices",
      name: "Open invoices (updated)",
      filters: view.filters,
      sort: view.sort,
      columns: view.columns,
      layout: "cards",
      visibility: "shared",
    },
    principal
  );
  assert.equal(updatedView.layout, "cards");
  assert.equal(updatedView.visibility, "shared");
  await delete_saved_view(view.id, principal);
  assert.equal(
    (await list_saved_views("app_check_invoices", principal)).length,
    0
  );

  const runtimeApp = await create_app({
    name: "Check Runtime App",
    description: "Runtime check",
    createdBy: 1,
  });
  const runtimePage = await create_app_page({
    appId: runtimeApp.id,
    name: "Invoices",
    type: "list",
    collection: "app_check_invoices",
    createdBy: 1,
  });
  await set_app_page_status(runtimePage.id, "published");
  await create_app_menu_item({
    appId: runtimeApp.id,
    label: "Invoices",
    pageId: runtimePage.id,
  });
  await save_app_access({
    appId: runtimeApp.id,
    roleId: 2,
    access: "view",
  });
  assert.equal((await list_apps_for_principal(principal)).length >= 1, true);
  assert.equal((await list_app_pages(runtimeApp.id, true)).length, 1);
  assert.equal((await list_app_menu(runtimeApp.id)).length, 1);
  assert.equal((await list_app_access(runtimeApp.id)).length, 1);

  const settingsPage = await create_app_page({
    appId: runtimeApp.id,
    name: "Settings",
    type: "dashboard",
    settings: { probe: "x", keep: 1 },
    createdBy: 1,
  });
  const replacedSettings = await update_app_page(settingsPage.id, {
    settings: { keep: 2 },
  });
  assert.deepEqual(replacedSettings.settings, { keep: 2 });

  const hiddenMenu = await create_app_menu_item({
    appId: runtimeApp.id,
    label: "Docs",
    url: "/docs",
    visible: false,
  });
  assert.equal(
    (await list_app_menu(runtimeApp.id)).some((item) => item.id === hiddenMenu.id),
    false
  );
  assert.equal(
    (await list_app_menu(runtimeApp.id, true)).some(
      (item) => item.id === hiddenMenu.id
    ),
    true
  );
  const renamedMenu = await update_app_menu_item(hiddenMenu.id, {
    label: "Documentation",
  });
  assert.equal(renamedMenu.label, "Documentation");
  await assert.rejects(
    () => create_app_menu_item({ appId: runtimeApp.id, label: "Broken" }),
    /Choose a page/
  );

  const restrictedPage = await create_app_page({
    appId: runtimeApp.id,
    name: "Restricted",
    type: "dashboard",
    createdBy: 1,
  });
  await save_app_access({
    appId: runtimeApp.id,
    roleId: 2,
    access: "view",
    pageIds: [runtimePage.id],
  });
  const memberPrincipal = {
    kind: "user",
    user_id: 2,
    user_email: "member@example.com",
    user_username: "member",
    api_key_id: null,
    label: "Member",
    role: {
      id: 2,
      name: "Member",
      slug: "member",
      admin_access: false,
      app_access: true,
    },
  } as never;
  const grant = await assert_app_access(runtimeApp, memberPrincipal);
  assert.deepEqual(grant.page_ids, [runtimePage.id]);
  assert.equal(
    filter_app_pages_by_grant([runtimePage, restrictedPage], grant).length,
    1
  );

  const runtimeManifest = await export_app(runtimeApp.id);
  assert.equal(
    runtimeManifest.menu.some((item) => item.label === "Documentation"),
    true
  );
  const runtimeCopy = await import_app(
    {
      ...runtimeManifest,
      app: { ...runtimeManifest.app, slug: "runtime-check-copy" },
    },
    { userId: 1 }
  );
  assert.equal((await list_app_pages(runtimeCopy.id)).length, 3);
  assert.equal((await list_app_menu(runtimeCopy.id, true)).length, 2);
  await delete_app(runtimeCopy.id);

  const version = await create_app_version(runtimeApp.id, {
    name: "Check version",
    createdBy: 1,
  });
  assert.equal((await list_app_versions(runtimeApp.id)).length, 1);
  await update_app_page(runtimePage.id, { name: "Invoices changed" });
  await restore_app_version(version.id, { userId: 1 });
  assert.equal(
    (await list_app_pages(runtimeApp.id)).find((page) => page.slug === "invoices")
      ?.name,
    "Invoices"
  );
  await delete_app_version(version.id);

  const sharePage = (await list_app_pages(runtimeApp.id)).find(
    (page) => page.slug === "invoices"
  );
  assert.ok(sharePage);
  const share = await create_app_share({
    appId: runtimeApp.id,
    pageId: sharePage.id,
    publicFields: ["customer", "amount"],
    createdBy: 1,
  });
  const resolvedShare = await resolve_app_share(share.token);
  assert.deepEqual(resolvedShare.share.public_fields, ["customer", "amount"]);
  const publicPageData = await load_public_page_data({
    page: resolvedShare.page,
    query: {},
    publicFields: ["customer"],
    pages: [resolvedShare.page],
  });
  const publicFields = publicPageData.fields as Array<{ name: string }>;
  assert.equal(publicFields.some((field) => field.name === "amount"), false);
  assert.equal(publicFields.some((field) => field.name === "customer"), true);
  const rotatedShare = await rotate_app_share(share.id);
  assert.notEqual(rotatedShare.token, share.token);
  assert.ok(await resolve_app_share(rotatedShare.token));
  await revoke_app_share(share.id);
  await assert.rejects(
    () => resolve_app_share(rotatedShare.token),
    /revoked/
  );
  await delete_app_share(share.id);

  const expiredShare = await create_app_share({
    appId: runtimeApp.id,
    pageId: sharePage.id,
    publicFields: ["customer"],
    expiresAt: Math.floor(Date.now() / 1000) - 10,
    createdBy: 1,
  });
  await assert.rejects(
    () => resolve_app_share(expiredShare.token),
    /expired/
  );
  await delete_app_share(expiredShare.id);

  const ssoShare = await create_app_share({
    appId: runtimeApp.id,
    pageId: sharePage.id,
    publicFields: ["customer"],
    accessMode: "sso",
    ssoGroups: ["Finance"],
    ssoDomains: ["example.com"],
    createdBy: 1,
  });
  assert.equal(ssoShare.access_mode, "sso");
  assert.deepEqual(ssoShare.sso_groups, ["Finance"]);
  assert.equal(
    share_allows_identity(ssoShare, {
      email: "viewer@example.com",
      groups: ["Finance"],
    }).ok,
    true
  );
  assert.equal(
    share_allows_identity(ssoShare, {
      email: "viewer@other.test",
      groups: ["Finance"],
    }).ok,
    false
  );
  assert.equal(
    share_allows_identity(ssoShare, {
      email: "viewer@example.com",
      groups: ["Ops"],
    }).ok,
    false
  );
  await record_app_share_view({
    share: ssoShare,
    status: "ok",
    ip: "203.0.113.10",
  });
  await record_app_share_view({
    share: ssoShare,
    status: "sso_denied",
    ip: "203.0.113.10",
  });
  assert.equal((await list_app_share_views(ssoShare.id)).length, 2);
  assert.equal((await app_share_view_counts(ssoShare.id)).denied_last_day, 1);
  await assert_app_share_rate_limit(ssoShare.id, "203.0.113.11");
  const sessionId = await create_app_share_session({
    shareId: ssoShare.id,
    provider: "oidc",
    subject: "viewer",
    email: "viewer@example.com",
    name: "Viewer",
    groups: ["Finance"],
  });
  assert.equal((await get_app_share_session(sessionId))?.email, "viewer@example.com");
  await revoke_app_share_session(sessionId);
  assert.equal(await get_app_share_session(sessionId), null);
  await delete_app_share(ssoShare.id);

  const limitedShare = await create_app_share({
    appId: runtimeApp.id,
    pageId: sharePage.id,
    publicFields: ["customer"],
    createdBy: 1,
  });
  for (let index = 0; index < 60; index += 1) {
    await record_app_share_view({
      share: limitedShare,
      status: "ok",
      ip: "198.51.100.10",
    });
  }
  await assert.rejects(
    () => assert_app_share_rate_limit(limitedShare.id, "198.51.100.10"),
    /Too many views/
  );
  await assert_app_share_rate_limit(limitedShare.id, "198.51.100.11");
  await delete_app_share(limitedShare.id);

  const savedSso = await save_sso_settings({
    issuer: "https://idp.example.test",
    clientId: "check-client",
    clientSecret: "check-secret",
    scopes: "openid email profile groups",
    groupClaim: "groups",
    enabled: false,
    updatedBy: 1,
  });
  assert.equal(savedSso.source, "database");
  assert.equal(savedSso.issuer, "https://idp.example.test");
  assert.equal(savedSso.client_secret_set, true);
  const reloadedSso = await get_public_sso_settings();
  assert.equal(reloadedSso.client_id, "check-client");
  assert.equal(reloadedSso.enabled, false);

  const reencrypted = await reencrypt_app_datasource_secrets(1);
  assert.equal(reencrypted.failed, 0);

  const logic = await save_app_logic({
    appId: runtimeApp.id,
    name: "totals",
    body: "return { count: (input.rows || []).length, doubled: (input.rows || []).length * 2 };",
  });
  assert.equal((await list_app_logic(runtimeApp.id)).length, 1);
  assert.deepEqual(run_app_logic_body(logic.body, { rows: [1, 2, 3] }), {
    count: 3,
    doubled: 6,
  });
  assert.throws(
    () => run_app_logic_body("while (true) {}", {}),
    /could not run/
  );
  const logicResults = await run_app_logic_definitions({
    appId: runtimeApp.id,
    input: { rows: [{ amount: 2 }] },
  });
  assert.deepEqual(logicResults.totals, { count: 1, doubled: 2 });
  assert.equal(
    render_binding("{{ logic.totals.doubled }}", {
      logic: logicResults,
    }),
    "2"
  );
  await delete_app_logic(runtimeApp.id, logic.id);
  assert.equal((await list_app_logic(runtimeApp.id)).length, 0);

  const datasource = await create_app_datasource({
    appId: runtimeApp.id,
    name: "Check API",
    baseUrl: "https://api.example.com",
    allowedHosts: ["api.example.com"],
    headers: { Authorization: "Bearer check" },
    createdBy: 1,
  });
  assert.equal(
    resolve_datasource_url(datasource, "/invoices"),
    "https://api.example.com/invoices"
  );
  assert.throws(
    () => resolve_datasource_url(datasource, "https://evil.test/invoices"),
    /not in the datasource allowlist/
  );
  assert.throws(
    () => assert_public_http_url("http://127.0.0.1/internal"),
    /Private and local network/
  );
  const updatedDatasource = await update_app_datasource(datasource.id, {
    name: "Check API updated",
  });
  assert.equal(updatedDatasource.name, "Check API updated");
  assert.equal((await list_app_datasources(runtimeApp.id)).length, 1);
  assert.equal((await get_app_datasource(datasource.id)).base_url, "https://api.example.com");
  const versions = await list_app_datasource_secrets(datasource.id);
  assert.equal(versions.length, 1);
  assert.equal(versions[0]?.version, 1);
  assert.ok(versions[0]?.fingerprint);
  await rotate_app_datasource_secret(
    datasource.id,
    { Authorization: "Bearer rotated" },
    1
  );
  const rotatedVersions = await list_app_datasource_secrets(datasource.id);
  assert.equal(rotatedVersions.length, 2);
  assert.equal(rotatedVersions[0]?.version, 2);
  assert.ok(rotatedVersions[0]?.retired_at === null);
  assert.ok(rotatedVersions[1]?.retired_at !== null);
  await restore_app_datasource_secret(
    datasource.id,
    rotatedVersions[1]!.id,
    1
  );
  assert.equal((await list_app_datasource_secrets(datasource.id)).length, 3);
  await delete_app_datasource(datasource.id, 1);
  assert.equal((await list_app_datasource_secrets(datasource.id)).length, 0);

  await delete_app(runtimeApp.id);
  assert.equal((await list_apps_for_principal(principal)).length, 0);

  const publicForm = await create_public_form({
    collection: "app_check_invoices",
    name: "Invoice request",
    userId: 1,
  });
  const loadedForm = await load_public_form(publicForm.token);
  assert.equal(loadedForm.form.name, "Invoice request");
  assert.ok(loadedForm.fields.some((field) => field.name === "customer"));
  const submitted = await submit_public_form({
    token: publicForm.token,
    values: { customer: "Public submitter", amount: 15, paid: 5 },
    ip: "127.0.0.1",
  });
  assert.equal(submitted.customer, "Public submitter");
  assert.equal(submitted.balance, 10);

  const forms = await list_public_forms();
  assert.ok(forms.some((form) => form.id === publicForm.form.id));
  const updatedForm = await update_public_form(publicForm.form.id, {
    fields: ["customer", "amount"],
    settings: {
      title: "Request an invoice",
      submit_label: "Send request",
      success_message: "We received your request.",
      flow_id: "",
    },
  });
  assert.equal(updatedForm.fields.includes("paid"), false);
  assert.equal(updatedForm.settings.title, "Request an invoice");
  const rotated = await rotate_public_form_token(publicForm.form.id);
  const reloadedForm = await load_public_form(rotated.token);
  assert.equal(reloadedForm.form.fields.length, 2);
  const formSubmissions = await list_form_submissions(publicForm.form.id);
  assert.ok(formSubmissions.length >= 1);
  await update_form_submission_status(formSubmissions[0]!.id, "reviewed");
  assert.equal(
    (await get_public_form(publicForm.form.id)).settings.success_message,
    "We received your request."
  );
  await assert.rejects(
    () => load_public_form(publicForm.token),
    /Form not found/
  );

  const portalApp = await create_app({
    name: "Check Parent Portal",
    description: "Portal check",
    createdBy: 1,
  });
  const portalPage = await create_app_page({
    appId: portalApp.id,
    name: "My invoices",
    type: "list",
    collection: "app_check_invoices",
    audience: "portal",
    createdBy: 1,
  });
  await set_app_page_status(portalPage.id, "published");
  assert.equal((await list_app_pages(portalApp.id, true, "portal")).length, 1);
  assert.equal((await list_app_pages(portalApp.id, true, "staff")).length, 0);

  const invite = await create_portal_invite({
    email: "parent@example.com",
    name: "Parent",
    roleId: 2,
    appIds: [portalApp.id],
    createdBy: 1,
  });
  assert.equal(invite.user.status, "invited");
  const accepted = await accept_portal_invite(invite.token, {
    name: "Portal Parent",
    password: "portal-pass-123",
  });
  assert.equal(accepted.status, "active");
  assert.ok(
    (await list_portal_app_access(accepted.id)).some(
      (entry) => entry.app_id === portalApp.id
    )
  );
  await save_portal_app_access({
    userId: accepted.id,
    appId: portalApp.id,
    roleId: 2,
    access: "view",
  });

  await assert.rejects(
    () => verify_portal_login("parent@example.com", "wrong-password"),
    /Invalid email or password/
  );
  const loggedIn = await verify_portal_login(
    "parent@example.com",
    "portal-pass-123"
  );
  assert.equal(loggedIn.id, accepted.id);
  const sessionToken = await create_portal_session(loggedIn.id, {
    appId: portalApp.id,
    ip: "127.0.0.1",
  });
  const portalSession = await portal_session_from_token(sessionToken);
  assert.ok(portalSession);
  const portalPrincipal = portal_principal(portalSession!, portalApp.id);
  assert.equal(portalPrincipal.kind, "portal");
  assert.equal(portalPrincipal.portal_user_id, accepted.id);

  const portalInvoice = await create_record("app_check_invoices", {
    customer: "parent@example.com",
    amount: 5,
    paid: 0,
  });
  const scopedFilter = await rule_group_to_filter(
    {
      match: "all",
      conditions: [
        { field: "customer", operator: "_eq", value: "$portal.email" },
      ],
    },
    portalPrincipal,
    "app_check_invoices"
  );
  const scoped = await list_records("app_check_invoices", {
    access_filter: scopedFilter,
    limit: 20,
  });
  assert.equal(scoped.total, 1);
  assert.equal(scoped.rows[0]?.id, portalInvoice.id);

  await save_portal_principal_link({
    principalKind: "portal",
    principalId: accepted.id,
    collection: "app_check_invoices",
    recordKey: String(portalInvoice.id),
  });
  const linkedFilter = await rule_group_to_filter(
    {
      match: "all",
      conditions: [
        { field: "id", operator: "_eq", value: "$portal.link.id" },
      ],
    },
    portalPrincipal,
    "app_check_invoices"
  );
  const linked = await list_records("app_check_invoices", {
    access_filter: linkedFilter,
    limit: 20,
  });
  assert.equal(linked.total, 1);
  assert.equal(linked.rows[0]?.id, portalInvoice.id);

  assert.ok(
    (await list_portal_users()).some((user) => user.id === accepted.id)
  );
  await delete_app(portalApp.id);
  await delete_portal_user(accepted.id);

  assert.equal(
    evaluate_expression("user.email", {
      user: { email: "binding@example.com" },
    }),
    "binding@example.com"
  );
  assert.equal(
    render_binding("Hello {{ user.email | upper }}", {
      user: { email: "binding@example.com" },
    }),
    "Hello BINDING@EXAMPLE.COM"
  );
  assert.equal(
    (
      resolve_bindings(
        { total: "{{ queries.invoices.total }}", rows: "{{ queries.invoices.rows }}" },
        {
          queries: {
            invoices: { total: 3, rows: [{ id: 1 }] },
          },
        }
      ) as { total: number }
    ).total,
    3
  );

  const queryApp = await create_app({
    name: "Query Check App",
    createdBy: 1,
  });
  const queryPage = await create_app_page({
    appId: queryApp.id,
    name: "Invoices",
    type: "list",
    collection: "app_check_invoices",
    createdBy: 1,
  });
  await set_app_page_status(queryPage.id, "published");
  const appQuery = await create_app_query({
    appId: queryApp.id,
    pageId: queryPage.id,
    name: "ada_invoices",
    type: "collection",
    config: {
      collection: "app_check_invoices",
      filter: { customer: { _eq: "Ada" } },
      limit: 10,
    },
  });
  const queryResult = await run_app_query({
    query: appQuery,
    principal,
  });
  assert.equal(queryResult.rows.length, 1);
  assert.equal(queryResult.rows[0]?.customer, "Ada");
  assert.equal((await list_app_queries(queryApp.id, queryPage.id)).length, 1);
  const manifest = await export_app(queryApp.id);
  assert.equal(manifest.schema_version, 1);
  assert.equal(manifest.pages.length, 1);
  assert.equal(manifest.queries.length, 1);
  const importedApp = await import_app(
    { ...manifest, app: { ...manifest.app, slug: "query-check-copy" } },
    { userId: 1 }
  );
  assert.equal((await list_app_pages(importedApp.id)).length, 1);
  assert.equal((await list_app_queries(importedApp.id)).length, 1);
  await delete_app(importedApp.id);
  await delete_app(queryApp.id);

  const actionFlow = await create_flow({
    name: "Check page action flow",
    trigger: "manual",
    options: { collections: ["app_check_invoices"], location: ["item"] },
    status: "active",
  });
  await save_flow_graph(
    actionFlow.flow.id,
    actionFlow.flow.revision,
    [
      {
        id: "log",
        name: "Log action",
        key: "logged",
        type: "log",
        options: { message: "Page action ran" },
      },
    ],
    "log"
  );
  const actionApp = await create_app({
    name: "Action Check App",
    createdBy: 1,
  });
  const actionPage = await create_app_page({
    appId: actionApp.id,
    name: "Dashboard",
    type: "dashboard",
    createdBy: 1,
  });
  await update_app_page(actionPage.id, {
    settings: {
      widgets: [
        { id: "heading", type: "heading", props: { text: "Dashboard" } },
        {
          id: "metric",
          type: "metric",
          props: { label: "Total", value: "{{ data.total }}" },
        },
      ],
      actions: [
        {
          id: "run",
          label: "Run flow",
          type: "flow",
          flow_id: actionFlow.flow.id,
        },
      ],
    },
  });
  const actionManifest = await export_app(actionApp.id);
  assert.equal(actionManifest.pages[0]?.settings.actions instanceof Array, true);
  const actions = normalize_actions(
    actionManifest.pages[0]?.settings.actions
  );
  assert.equal(actions[0]?.type, "flow");
  const widgets = normalize_widgets(
    actionManifest.pages[0]?.settings.widgets
  );
  assert.equal(widgets.length, 2);
  assert.equal(widgets[0]?.type, "heading");
  const pageRevisions = await list_app_page_revisions(actionPage.id);
  assert.ok(pageRevisions.length >= 1);
  await restore_app_page_revision(pageRevisions[0]!.id);
  assert.ok((await list_app_page_revisions(actionPage.id)).length >= 2);
  const actionRun = await run_page_action({
    principal,
    appSlug: actionApp.slug,
    pageSlug: actionPage.slug,
    actionId: "run",
    flowId: actionFlow.flow.id,
  });
  assert.equal(actionRun.status, "success");
  await delete_app(actionApp.id);
  await delete_flow(actionFlow.flow.id);

  const flowMember = {
    kind: "user",
    user_id: 2,
    role_id: 2,
    role_name: "Member",
    admin: false,
    email: "member@example.com",
  } as never;
  const cmsMember = {
    kind: "user",
    user_id: 2,
    portal_user_id: null,
    app_id: null,
    user_email: "member@example.com",
    user_username: "member",
    api_key_id: null,
    label: "Member",
    role: {
      id: 2,
      user_level_id: 2,
      name: "Member",
      slug: "member",
      description: "",
      app_access: true,
      api_access: true,
      admin_access: false,
      is_system: false,
      parent_role_id: null,
      created_at: 0,
      updated_at: 0,
    },
  } as never;

  const approvalFlow = await create_flow({
    name: "Check approval flow",
    trigger: "manual",
    options: {
      collections: ["app_check_invoices"],
      location: ["item"],
    },
    status: "active",
  });
  await save_flow_graph(
    approvalFlow.flow.id,
    approvalFlow.flow.revision,
    [
      {
        id: "approve",
        name: "Approve invoice",
        key: "approval",
        type: "approval",
        options: {
          title: "Approve invoice",
          description: "Please review the invoice.",
          assignee_kind: "role",
          assignee_role_id: 2,
          due_hours: 24,
        },
        resolve: "mark",
      },
      {
        id: "mark",
        name: "Mark paid",
        key: "marked",
        type: "item-update",
        options: {
          collection: "app_check_invoices",
          key: "{{ $trigger.key }}",
          payload: { paid: 100 },
        },
      },
    ],
    "approve"
  );
  const approvalInvoice = await create_record("app_check_invoices", {
    customer: "Approval customer",
    amount: 100,
    paid: 0,
  });
  const waitingRun = await run_flow({
    flow: approvalFlow.flow,
    trigger: {
      type: "manual",
      collection: "app_check_invoices",
      key: approvalInvoice.id as number,
    },
    principal: flowMember,
  });
  assert.equal(waitingRun.status, "waiting");
  const pendingTasks = await list_flow_tasks({ status: "pending" });
  const flowTask = pendingTasks.find((task) => task.run_id === waitingRun.run_id);
  assert.ok(flowTask);
  assert.equal(flowTask!.title, "Approve invoice");
  assert.ok((await unread_notification_count({ principal: flowMember })) >= 1);
  const comment = await add_comment({
    taskId: flowTask!.id,
    body: "Approved after review.",
    authorKind: "user",
    authorId: 2,
    authorName: "Member",
  });
  assert.equal(comment.body, "Approved after review.");
  assert.equal(
    (await list_comments({ taskId: flowTask!.id })).length,
    1
  );
  const decision = await decide_task({
    principal: cmsMember,
    taskId: flowTask!.id,
    decision: "approved",
    comment: "Looks correct.",
  });
  assert.equal(decision.run_status, "success", decision.run_error ?? "unknown");
  const paidInvoice = await get_record(
    "app_check_invoices",
    approvalInvoice.id as number
  );
  assert.equal(paidInvoice.paid, 100);
  assert.ok(
    (await list_notifications({ principal: flowMember })).some(
      (item) => item.kind === "task" || item.kind === "flow"
    )
  );
  await delete_flow(approvalFlow.flow.id);

  const waitFlow = await create_flow({
    name: "Check wait flow",
    trigger: "manual",
    options: {
      collections: ["app_check_invoices"],
      location: ["item"],
    },
    status: "active",
  });
  await save_flow_graph(
    waitFlow.flow.id,
    waitFlow.flow.revision,
    [
      {
        id: "pause",
        name: "Wait",
        key: "pause",
        type: "wait",
        options: { resume_at: "2000-01-01T00:00:00" },
      },
    ],
    "pause"
  );
  const waitRun = await run_flow({
    flow: waitFlow.flow,
    trigger: { type: "manual", payload: { value: 1 } },
    principal: flowMember,
  });
  assert.equal(waitRun.status, "waiting");
  await resume_due_waits(10);
  await delete_flow(waitFlow.flow.id);

  const report = await create_report({
    name: "Invoices by customer",
    collection: "app_check_invoices",
    type: "bar",
    config: {
      group_by: "customer",
      aggregate: "sum",
      aggregate_field: "amount",
      limit: 100,
    },
  });
  const reportResult = await run_report({ report, principal });
  assert.equal(reportResult.labels.includes("parent@example.com"), true);
  assert.equal(reportResult.values.length, reportResult.labels.length);
  const updatedReport = await update_report(report.id, {
    type: "table",
    config: {
      columns: ["customer", "amount"],
      calculated_columns: [
        {
          name: "double_amount",
          label: "Double amount",
          expression: "amount * 2",
        },
      ],
    },
  });
  const tableResult = await run_report({
    report: updatedReport,
    principal,
  });
  assert.equal(tableResult.rows.length > 0, true);
  assert.deepEqual(tableResult.columns, ["customer", "amount", "double_amount"]);
  assert.equal(
    Number(tableResult.rows[0]?.double_amount),
    Number(tableResult.rows[0]?.amount) * 2
  );
  const reportCsv = report_to_csv(tableResult);
  assert.match(reportCsv, /"customer","amount","double_amount"/);
  const reportXlsx = await report_to_xlsx(tableResult);
  assert.ok(reportXlsx.byteLength > 0);
  await delete_report(report.id);

  const printFormat = await create_print_format({
    name: "Invoice print",
    collection: "app_check_invoices",
    body: `<h1>{{_title}}</h1><p class="customer">{{ customer }}</p><img src="{{_qr}}" />{{_fields}}`,
    css: "h1 { color: #111; }",
    settings: { title: "Invoice {{ invoice_no }}" },
  });
  const rendered = await render_print_document({
    format: printFormat,
    collection: "app_check_invoices",
    key: String(first.id),
    principal,
  });
  assert.match(rendered.html, /Ada/);
  assert.match(rendered.html, /data:image\/png;base64/);
  await delete_print_format(printFormat.id);

  await save_site_settings({
    siteName: "Check Site",
    theme: { primary: "#111111" },
    navigation: [{ label: "Home", href: "/site" }],
    footer: { text: "Check footer" },
  });
  const sitePage = await create_site_page({
    title: "About",
    path: "/about",
    blocks: [
      { id: "hero", type: "hero", props: { heading: "About us" } },
    ],
    createdBy: 1,
  });
  assert.equal((await load_published_site_page("/about")), null);
  const published = await publish_site_page({
    id: sitePage.id,
    userId: 1,
  });
  assert.equal(published.status, "published");
  const publicPage = await load_published_site_page("/about");
  assert.ok(publicPage);
  assert.equal(publicPage!.blocks[0]?.props.heading, "About us");
  await update_site_page(sitePage.id, {
    blocks: [
      { id: "hero", type: "hero", props: { heading: "Draft heading" } },
    ],
  });
  const stillPublic = await load_published_site_page("/about");
  assert.equal(stillPublic!.blocks[0]?.props.heading, "About us");
  const siteRevisions = await list_site_revisions(sitePage.id);
  assert.equal(siteRevisions.length, 1);
  await restore_site_revision(siteRevisions[0]!.id, 1);
  const siteRestored = await get_site_page(sitePage.id);
  assert.equal(siteRestored.blocks[0]?.props.heading, "About us");
  await delete_site_page(sitePage.id);

  const dynamicListPage = await create_site_page({
    title: "Invoices",
    path: "/invoices",
    blocks: [],
    settings: {
      dynamic_collection: "app_check_invoices",
      dynamic_mode: "list",
      public_fields: ["customer", "amount"],
      public_filter: { customer: { _eq: "Ada" } },
      display_field: "customer",
    },
    createdBy: 1,
  });
  await publish_site_page({ id: dynamicListPage.id, userId: 1 });
  const dynamicRecords = await load_site_collection_records(dynamicListPage);
  assert.equal(dynamicRecords.length, 1);
  assert.equal(dynamicRecords[0]?.customer, "Ada");
  const dynamicDetailPage = await create_site_page({
    title: "Invoice",
    path: "/invoice",
    blocks: [],
    settings: {
      dynamic_collection: "app_check_invoices",
      dynamic_mode: "detail",
      public_fields: ["customer", "amount"],
      public_filter: { customer: { _eq: "Ada" } },
    },
    createdBy: 1,
  });
  await publish_site_page({ id: dynamicDetailPage.id, userId: 1 });
  const dynamicDetail = await load_site_dynamic_detail(
    `/invoice/${String(first.id)}`
  );
  assert.ok(dynamicDetail);
  assert.equal(dynamicDetail!.record.customer, "Ada");
  await delete_site_page(dynamicDetailPage.id);
  await delete_site_page(dynamicListPage.id);

  const draftPreviewPage = await create_site_page({
    title: "Draft preview",
    path: "/draft-preview",
    blocks: [],
    createdBy: 1,
  });
  const previewToken = await create_site_preview_token({
    pageId: draftPreviewPage.id,
    userId: 1,
  });
  const previewedDraft = await load_site_preview_page(previewToken.token);
  assert.equal(previewedDraft?.id, draftPreviewPage.id);
  await delete_site_page(draftPreviewPage.id);
  assert.equal(await load_site_preview_page(previewToken.token), null);

  assert.throws(() =>
    validate_app_manifest({ schema_version: 1, app: { name: "", slug: "" }, pages: [] })
  );
  if (!activeAiProvider.isConfigured()) {
    await assert.rejects(
      () => generate_app_draft({ prompt: "Build a task tracker" }),
      /No AI provider is configured/
    );
  }

  const installed = await install_template({
    manifest: schoolTemplate,
    userId: 1,
    sampleData: true,
  });
  assert.ok(installed.collections_created.includes("school_students"));
  assert.ok(installed.roles_created.includes("Parent"));
  assert.ok(installed.apps_created.includes("School"));
  assert.ok(installed.prints_created.includes("Fee invoice"));
  assert.ok(installed.flows_created.includes("School admission approval"));
  assert.ok(installed.samples_created > 0);
  const schoolApp = (await list_apps_for_principal(principal)).find(
    (app) => app.slug === "school"
  );
  assert.ok(schoolApp);
  const schoolDashboard = (await list_app_pages(schoolApp!.id)).find(
    (page) => page.name === "Dashboard"
  );
  assert.ok(
    Array.isArray(schoolDashboard?.settings.widgets) &&
      schoolDashboard!.settings.widgets.length >= 3
  );
  assert.equal(
    (await list_records("school_classes", { limit: 10 })).total,
    2
  );
  const reinstall = await install_template({
    manifest: schoolTemplate,
    userId: 1,
    sampleData: false,
  });
  assert.equal(reinstall.collections_created.length, 0);
  assert.equal(reinstall.roles_created.length, 0);

  const posInstalled = await install_template({
    manifest: posTemplate,
    userId: 1,
    sampleData: true,
  });
  assert.ok(posInstalled.collections_created.includes("pos_products"));
  assert.ok(posInstalled.apps_created.includes("POS"));
  const posProducts = await list_records("pos_products", { limit: 10 });
  const coffee = posProducts.rows.find((row) => row.sku === "COF-001");
  assert.ok(coffee);
  assert.ok(
    listCapabilities("commerce").some(
      (capability) => capability.id === "commerce.checkout"
    )
  );
  const posApp = (await list_apps_for_principal(principal)).find(
    (app) => app.slug === "pos"
  );
  assert.ok(posApp);
  const posTerminal = (await list_app_pages(posApp!.id)).find(
    (page) => page.slug === "pos-terminal"
  );
  assert.ok(posTerminal);
  const capabilityProduct = posProducts.rows.find(
    (row) => row.sku === "BAK-001"
  );
  assert.ok(capabilityProduct);
  const capabilitySale = await run_capability({
    id: "commerce.checkout",
    input: {
      items: [{ product_id: capabilityProduct!.id, quantity: 1 }],
      paid: 5,
      idempotency_key: "check-capability-sale",
    },
    principal,
    app: { id: posApp!.id, slug: posApp!.slug },
    page: { id: posTerminal!.id, slug: posTerminal!.slug },
  });
  assert.ok(capabilitySale.data && capabilitySale.request_id);
  const checkout = await commerce_checkout({
    principal,
    items: [{ product_id: coffee!.id as number, quantity: 2 }],
    paid: 10,
    idempotencyKey: "check-pos-1",
  });
  assert.equal(checkout.lines.length, 1);
  assert.equal(Number(checkout.sale.total), 5);
  const replay = await commerce_checkout({
    principal,
    items: [{ product_id: coffee!.id as number, quantity: 2 }],
    idempotencyKey: "check-pos-1",
  });
  assert.equal(replay.replayed, true);
  const afterSale = await get_record("pos_products", coffee!.id as number);
  assert.equal(Number(afterSale.stock), 198);

  const register = await create_record("pos_registers", {
    name: "Main register",
    slug: "check-main-register",
    active: true,
  });
  const registerSession = await commerce_register_open({
    principal,
    registerId: register.id as number,
    openingCash: 50,
  });
  const sessionSale = await commerce_checkout({
    principal,
    items: [{ product_id: coffee!.id as number, quantity: 1 }],
    paid: 10,
    sessionId: registerSession.id as number,
    registerId: register.id as number,
    idempotencyKey: "check-pos-session",
  });
  const closed = await commerce_register_close({
    principal,
    sessionId: registerSession.id as number,
    closingCash: 52.5,
  });
  assert.equal(Number(closed.expected_cash), 52.5);
  assert.equal(Number(closed.variance), 0);
  const returned = await commerce_return({
    principal,
    saleId: sessionSale.sale.id as number,
    reason: "Customer changed mind",
  });
  assert.equal(returned.status, "refunded");
  const afterReturn = await get_record("pos_products", coffee!.id as number);
  assert.equal(Number(afterReturn.stock), 198);

  const quickRegister = await commerce_create_register({
    principal,
    name: "Quick register",
    slug: "quick-register",
    openingCash: 20,
  });
  assert.equal(quickRegister.register.name, "Quick register");
  assert.equal(quickRegister.register.slug, "quick-register");
  assert.equal(Number(quickRegister.session.opening_cash), 20);
  await assert.rejects(
    () =>
      commerce_create_register({
        principal,
        name: "Duplicate register",
        slug: "quick-register",
        openingCash: 0,
      }),
    /already used/
  );

  const water = posProducts.rows.find((row) => row.sku === "WTR-001");
  assert.ok(water);
  const cardSale = await commerce_checkout({
    principal,
    items: [{ product_id: water!.id as number, quantity: 2 }],
    paymentMethod: "card",
    idempotencyKey: "check-pos-card",
  });
  assert.equal(cardSale.payment.method, "card");
  assert.equal(Number(cardSale.sale.total), 4);
  assert.equal(cardSale.change, 0);
  await assert.rejects(
    () =>
      commerce_checkout({
        principal,
        items: [{ product_id: water!.id as number, quantity: 1 }],
        paid: 0.5,
        idempotencyKey: "check-pos-underpaid",
      }),
    /Amount paid must cover/
  );
  const discounted = await commerce_checkout({
    principal,
    items: [{ product_id: water!.id as number, quantity: 2 }],
    discount: 1,
    paid: 5,
    idempotencyKey: "check-pos-discount",
  });
  assert.equal(Number(discounted.sale.total), 3);
  assert.equal(discounted.change, 2);
  await commerce_return({
    principal,
    saleId: discounted.sale.id as number,
    reason: "discount refund",
  });
  const refundRows = await list_records("pos_returns", {
    filter: { sale_id: { _eq: String(discounted.sale.id) } },
    limit: 5,
  });
  assert.equal(Number(refundRows.rows[0]?.amount), 3);
  const waterAfter = await get_record("pos_products", water!.id as number);
  assert.equal(Number(waterAfter.stock), 198);

  const overview = await (await commerce_register_state({ principal })).registers;
  assert.ok(overview.length >= 2);
  assert.ok(
    overview.some((row) => String(row.name) === "Counter 2")
  );
  assert.ok(overview.some((row) => row.slug === "counter-2"));
  const quickState = await commerce_register_state({
    principal,
    registerId: quickRegister.register.id as number,
  });
  assert.equal(String(quickState.session?.id), String(quickRegister.session.id));
  const secondRegister = await commerce_create_register({
    principal,
    name: "Second register",
    slug: "second-register",
    openingCash: 10,
  });
  const secondState = await commerce_register_state({
    principal,
    registerId: secondRegister.register.id as number,
  });
  assert.equal(
    String(secondState.session?.id),
    String(secondRegister.session.id)
  );
  assert.notEqual(
    String(quickState.session?.id),
    String(secondState.session?.id)
  );

  await assert.rejects(
    () =>
      commerce_checkout({
        principal,
        items: [{ product_id: water!.id as number, quantity: 1 }],
        sessionId: quickRegister.session.id as number,
        registerId: secondRegister.register.id as number,
        idempotencyKey: "check-pos-mismatch",
      }),
    /does not belong/
  );
  await assert.rejects(
    () =>
      commerce_checkout({
        principal,
        items: [{ product_id: water!.id as number, quantity: 1 }],
        registerId: secondRegister.register.id as number,
        idempotencyKey: "check-pos-no-session",
      }),
    /Open the register session/
  );
  const secondSale = await commerce_checkout({
    principal,
    items: [{ product_id: water!.id as number, quantity: 1 }],
    paid: 2,
    sessionId: secondRegister.session.id as number,
    registerId: secondRegister.register.id as number,
    idempotencyKey: "check-pos-second",
  });
  assert.equal(
    String(secondSale.sale.register_id),
    String(secondRegister.register.id)
  );
  assert.equal(
    String(secondSale.sale.session_id),
    String(secondRegister.session.id)
  );
  const waterFinal = await get_record("pos_products", water!.id as number);
  assert.equal(Number(waterFinal.stock), 197);
  const closedSecond = await commerce_register_close({
    principal,
    sessionId: secondRegister.session.id as number,
    closingCash: 12,
  });
  assert.equal(Number(closedSecond.expected_cash), 12);
  assert.equal(Number(closedSecond.variance), 0);
  const closedQuick = await commerce_register_close({
    principal,
    sessionId: quickRegister.session.id as number,
    closingCash: 20,
  });
  assert.equal(Number(closedQuick.expected_cash), 20);
  assert.equal(Number(closedQuick.variance), 0);

  const workspace = await build_workspace_export({
    principal,
    includeRecords: true,
    recordLimit: 50,
  });
  assert.equal(workspace.version, 1);
  assert.ok(Array.isArray(workspace.collections));
  assert.ok(
    (workspace.records as Record<string, unknown[]>).school_students !==
      undefined
  );

  const generatedTypes = generate_collection_types(
    await list_collections({ include_hidden: true })
  );
  assert.match(generatedTypes, /export interface SchoolStudentRecord/);
  assert.match(generatedTypes, /CollectionTypeMap/);
  assert.ok(recordHookCount > 0);

  const removedTemplate = await uninstall_template(schoolTemplate);
  assert.ok(removedTemplate.apps_removed.includes("School"));
  assert.equal(
    (await list_records("school_classes", { limit: 10 })).total,
    2
  );
  const restoreResult = await restore_workspace({
    payload: workspace,
    userId: 1,
    importRecords: false,
  });
  assert.ok(restoreResult.apps_created.includes("School"));

  console.log("app platform checks passed");
} finally {
  try {
    await delete_collection("app_check_invoices");
  } catch {
    // ignore if creation failed
  }
  try {
    await delete_collection("app_check_invoice_lines");
  } catch {
    // ignore if creation failed
  }
  try {
    await delete_collection("app_check_parents");
  } catch {
    // ignore if creation failed
  }
  try {
    await delete_collection("app_check_children");
  } catch {
    // ignore if creation failed
  }
  try {
    await delete_collection("app_check_articles");
  } catch {
    // ignore if creation failed
  }
  try {
    await delete_collection("app_check_items");
  } catch {
    // ignore if creation failed
  }
  try {
    await delete_collection("app_check_owners");
  } catch {
    // ignore if creation failed
  }
  try {
    await delete_collection("app_check_tags");
  } catch {
    // ignore if creation failed
  }
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      fs.rmSync(`${dbFile}${suffix}`, { force: true });
    } catch {
      // ignore cleanup errors
    }
  }
}
  }
);
