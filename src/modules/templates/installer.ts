import { EtHttpError } from "@/engine/signals";
import {
  create_role,
  list_permissions,
  list_roles,
  replace_permissions,
} from "@/modules/cms/cms-access";
import {
  add_field,
  create_collection,
  create_record,
  get_collection,
  list_collections,
  list_records,
  update_collection,
} from "@/modules/cms/cms-store";
import {
  create_app,
  create_app_menu_item,
  create_app_page,
  create_app_query,
  delete_app,
  get_app_by_slug,
  list_app_menu,
  list_app_pages,
  list_app_queries,
  save_app_access,
  set_app_page_status,
  update_app,
  update_app_menu_item,
  update_app_page,
} from "@/modules/cms/cms-apps";
import { create_report, delete_report, list_reports } from "@/modules/reports/report-store";
import {
  create_print_format,
  delete_print_format,
  list_print_formats,
} from "@/modules/reports/print-store";
import { create_flow, delete_flow, list_flows, save_flow_graph } from "@/modules/flows/flow-store";
import {
  create_public_form,
  delete_public_form,
  list_public_forms,
  update_public_form,
} from "@/modules/cms/cms-forms";
import type {
  CmsCollectionInput,
  CmsPermissionInput,
  CmsRole,
} from "@/modules/cms/cms-types";
import type { AppAudience, AppPageType } from "@/modules/cms/cms-apps";
import type { ReportType } from "@/modules/reports/report-store";
import { run_with_write_trust } from "@/modules/cms/cms-managed";
import { hasCapability } from "@/modules/app_runtime/capabilities";

export interface TemplateRole {
  name: string;
  description?: string;
  permissions?: CmsPermissionInput[];
}

export interface TemplatePage {
  name: string;
  type: AppPageType;
  collection?: string | null;
  audience?: AppAudience;
  settings?: Record<string, unknown>;
  sort?: number;
}

export interface TemplateMenu {
  label: string;
  page?: string;
  sort?: number;
}

export interface TemplateApp {
  name: string;
  slug?: string;
  description?: string;
  icon?: string;
  settings?: Record<string, unknown>;
  pages: TemplatePage[];
  menu?: TemplateMenu[];
  access?: Array<{ role: string; access: "none" | "view" | "edit" | "manage" }>;
  queries?: Array<{
    name: string;
    page_slug?: string | null;
    type: "collection" | "count" | "record";
    config?: Record<string, unknown>;
    run_on?: string;
    roles?: string[];
  }>;
}

export interface TemplateReport {
  name: string;
  collection: string;
  type: ReportType;
  config?: Record<string, unknown>;
}

export interface TemplatePrint {
  name: string;
  collection: string;
  body?: string;
  css?: string;
  settings?: Record<string, unknown>;
}

export interface TemplateSample {
  collection: string;
  rows: Array<Record<string, unknown>>;
}

export interface TemplateFlow {
  name: string;
  description?: string;
  trigger: "event" | "webhook" | "schedule" | "operation" | "manual";
  options?: Record<string, unknown>;
  status?: "active" | "inactive";
  operations: Array<{
    id?: string;
    name: string;
    key: string;
    type: string;
    options?: Record<string, unknown>;
    resolve?: string | null;
    reject?: string | null;
  }>;
  root?: string | null;
}

export interface TemplateForm {
  name: string;
  collection: string;
  fields?: string[];
  settings?: Record<string, unknown>;
}

export interface TemplateManifest {
  id: string;
  name: string;
  description: string;
  category: string;
  version: string;
  schema_version?: 1 | 2;
  requires?: string[];
  profiles?: Record<string, unknown>;
  settings_schema?: Record<string, unknown>;
  managed_collections?: string[];
  icon?: string;
  collections: CmsCollectionInput[];
  roles?: TemplateRole[];
  apps?: TemplateApp[];
  reports?: TemplateReport[];
  prints?: TemplatePrint[];
  flows?: TemplateFlow[];
  forms?: TemplateForm[];
  samples?: TemplateSample[];
}

export interface InstallSummary {
  template: string;
  collections_created: string[];
  collections_skipped: string[];
  roles_created: string[];
  roles_skipped: string[];
  apps_created: string[];
  apps_skipped: string[];
  pages_created: string[];
  reports_created: string[];
  prints_created: string[];
  flows_created: string[];
  forms_created: string[];
  form_links: Array<{ name: string; path: string }>;
  samples_created: number;
}

export async function install_template(input: {
  manifest: TemplateManifest;
  userId: number | null;
  sampleData?: boolean;
}): Promise<InstallSummary> {
  return await run_with_write_trust(
    { kind: "installer", template: input.manifest.id },
    () => install_template_inner(input)
  );
}

/**
 * Add the pack's permissions without deleting policies the project owner added.
 * Existing rules for the same collection/action are replaced by the pack rule.
 */
async function merge_role_permissions(
  roleId: number,
  permissions: CmsPermissionInput[]
): Promise<void> {
  const merged = new Map<string, CmsPermissionInput>();
  for (const existing of await list_permissions(roleId)) {
    merged.set(`${existing.collection}:${existing.action}`, {
      collection: existing.collection,
      action: existing.action,
      fields: existing.fields,
      filter: existing.filter,
      validation: existing.validation,
      presets: existing.presets,
    });
  }
  for (const permission of permissions) {
    merged.set(
      `${permission.collection}:${permission.action}`,
      permission
    );
  }
  await replace_permissions(roleId, [...merged.values()]);
}

/**
 * Keep project-owned app settings when a pack is reinstalled, but let the pack
 * supply new defaults such as currency or a profile mapping.
 */
function merge_app_settings(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!incoming) return existing;
  const merged: Record<string, unknown> = { ...existing, ...incoming };
  const existingProfile =
    existing.profile && typeof existing.profile === "object" && !Array.isArray(existing.profile)
      ? (existing.profile as Record<string, unknown>)
      : {};
  const incomingProfile =
    incoming.profile && typeof incoming.profile === "object" && !Array.isArray(incoming.profile)
      ? (incoming.profile as Record<string, unknown>)
      : {};
  if (Object.keys(existingProfile).length || Object.keys(incomingProfile).length) {
    merged.profile = { ...existingProfile, ...incomingProfile };
  }
  return merged;
}

async function install_template_inner(input: {
  manifest: TemplateManifest;
  userId: number | null;
  sampleData?: boolean;
}): Promise<InstallSummary> {
  const { manifest, userId } = input;
  const missingCapabilities = (manifest.requires ?? []).filter(
    (capability) => !hasCapability(capability)
  );
  if (missingCapabilities.length > 0) {
    throw new EtHttpError(
      400,
      `This pack needs missing capabilities: ${missingCapabilities.join(", ")}.`
    );
  }
  const declaredCollections = new Set(
    manifest.collections.map((collection) => collection.name)
  );
  const missingManaged = (manifest.managed_collections ?? []).filter(
    (collection) => !declaredCollections.has(collection)
  );
  if (missingManaged.length > 0) {
    throw new EtHttpError(
      400,
      `Managed collections are missing from the pack: ${missingManaged.join(", ")}.`
    );
  }
  const summary: InstallSummary = {
    template: manifest.name,
    collections_created: [],
    collections_skipped: [],
    roles_created: [],
    roles_skipped: [],
    apps_created: [],
    apps_skipped: [],
    pages_created: [],
    reports_created: [],
    prints_created: [],
    flows_created: [],
    forms_created: [],
    form_links: [],
    samples_created: 0,
  };

  const existingCollections = new Map(
    (await list_collections({ include_hidden: true })).map((collection) => [
      collection.name,
      collection,
    ])
  );
  for (const collection of manifest.collections) {
    const existing = existingCollections.get(collection.name);
    if (existing) {
      if (
        collection.settings &&
        JSON.stringify(collection.settings) !== JSON.stringify(existing.settings)
      ) {
        await update_collection(collection.name, {
          settings: collection.settings,
        });
      }
      // Pack upgrades add new fields (for example the unique open-session key)
      // without removing or rewriting fields the project already has.
      const existingFields = new Set(
        existing.fields.map((field) => field.name)
      );
      for (const field of collection.fields ?? []) {
        if (existingFields.has(field.name)) continue;
        await add_field(collection.name, field);
        existingFields.add(field.name);
      }
      summary.collections_skipped.push(collection.name);
      continue;
    }
    await create_collection(collection);
    existingCollections.set(
      collection.name,
      await get_collection(collection.name)
    );
    summary.collections_created.push(collection.name);
  }

  const rolesByName = new Map<string, CmsRole>(
    (await list_roles()).map((role) => [role.name, role])
  );
  const installApps: Array<{ id: string }> = [];
  for (const role of manifest.roles ?? []) {
    const existing = rolesByName.get(role.name);
    if (existing) {
      summary.roles_skipped.push(role.name);
      if (role.permissions && role.permissions.length > 0) {
        await merge_role_permissions(existing.id, role.permissions);
      }
      continue;
    }
    const created = await create_role({
      name: role.name,
      description: role.description,
      app_access: true,
      api_access: true,
      admin_access: false,
    });
    rolesByName.set(created.name, created);
    summary.roles_created.push(created.name);
    if (role.permissions && role.permissions.length > 0) {
      await merge_role_permissions(created.id, role.permissions);
    }
  }

  for (const appManifest of manifest.apps ?? []) {
    const slug = appManifest.slug;
    let app = null;
    if (slug) {
      try {
        app = await get_app_by_slug(slug);
      } catch {
        app = null;
      }
    }
    if (app) {
      summary.apps_skipped.push(app.name);
      if (appManifest.settings) {
        await update_app(app.id, {
          settings: merge_app_settings(app.settings, appManifest.settings),
        });
      }
    } else {
      app = await create_app({
        name: appManifest.name,
        slug,
        description: appManifest.description,
        icon: appManifest.icon,
        settings: appManifest.settings,
        createdBy: userId,
      });
      summary.apps_created.push(app.name);
    }
    installApps.push({ id: app.id });
    const pageIds = new Map<string, string>();
    const existingPages = await list_app_pages(app.id);
    for (const page of existingPages) pageIds.set(page.name, page.id);
    for (const page of appManifest.pages) {
      if (pageIds.has(page.name)) continue;
      const created = await create_app_page({
        appId: app.id,
        name: page.name,
        type: page.type,
        collection: page.collection ?? null,
        audience: page.audience ?? "staff",
        settings: page.settings,
        sort: page.sort,
        createdBy: userId,
      });
      await set_app_page_status(created.id, "published");
      pageIds.set(page.name, created.id);
      summary.pages_created.push(`${app.name}/${page.name}`);
    }
    const existingMenu = new Map(
      (await list_app_menu(app.id)).map((item) => [item.label, item])
    );
    for (const menu of appManifest.menu ?? []) {
      const existing = existingMenu.get(menu.label);
      if (existing) {
        if (
          menu.sort !== undefined &&
          Number.isFinite(menu.sort) &&
          existing.sort !== menu.sort
        ) {
          await update_app_menu_item(existing.id, { sort: menu.sort });
        }
        continue;
      }
      const created = await create_app_menu_item({
        appId: app.id,
        label: menu.label,
        pageId: menu.page ? pageIds.get(menu.page) ?? null : null,
        sort: menu.sort,
      });
      existingMenu.set(menu.label, created);
    }
    for (const access of appManifest.access ?? []) {
      const role = rolesByName.get(access.role);
      if (!role) continue;
      await save_app_access({
        appId: app.id,
        roleId: role.id,
        access: access.access,
      });
    }
    const existingQueries = new Set(
      (await list_app_queries(app.id)).map((query) => query.name)
    );
    for (const query of appManifest.queries ?? []) {
      if (existingQueries.has(query.name)) continue;
      await create_app_query({
        appId: app.id,
        pageId: query.page_slug ? pageIds.get(query.page_slug) ?? null : null,
        name: query.name,
        type: query.type,
        config: query.config,
        runOn: query.run_on,
        roles: query.roles,
      });
    }
  }

  for (const report of manifest.reports ?? []) {
    try {
      await create_report({
        name: report.name,
        collection: report.collection,
        type: report.type,
        config: report.config as never,
      });
      summary.reports_created.push(report.name);
    } catch (error) {
      if (!(error instanceof Error && /already used/.test(error.message))) {
        throw error;
      }
    }
  }

  const reportByName = new Map(
    (await list_reports()).map((report) => [report.name, report])
  );
  for (const app of installApps) {
    for (const page of await list_app_pages(app.id)) {
      const names = Array.isArray(page.settings.dashboard_reports)
        ? page.settings.dashboard_reports.filter(
            (name): name is string => typeof name === "string"
          )
        : [];
      if (names.length === 0) continue;
      const existing = Array.isArray(page.settings.widgets)
        ? page.settings.widgets.filter(
            (widget): widget is Record<string, unknown> =>
              Boolean(widget) &&
              typeof widget === "object" &&
              !Array.isArray(widget)
          )
        : [];
      const existingReportIds = new Set(
        existing
          .filter((widget) => widget.type === "report")
          .map((widget) => {
            const props =
              widget.props &&
              typeof widget.props === "object" &&
              !Array.isArray(widget.props)
                ? (widget.props as Record<string, unknown>)
                : {};
            return String(props.report_id ?? "");
          })
      );
      const widgets = [
        ...existing,
        ...names
          .map((name) => reportByName.get(name))
          .filter((report): report is NonNullable<typeof report> => Boolean(report))
          .filter((report) => !existingReportIds.has(report.id))
          .map((report) => ({
            id: `report_${report.slug}`,
            type: "report",
            props: { report_id: report.id },
          })),
      ];
      if (widgets.length === existing.length) continue;
      await update_app_page(page.id, {
        settings: { ...page.settings, widgets },
      });
    }
  }

  for (const print of manifest.prints ?? []) {
    try {
      await create_print_format({
        name: print.name,
        collection: print.collection,
        body: print.body,
        css: print.css,
        settings: print.settings,
      });
      summary.prints_created.push(print.name);
    } catch (error) {
      if (!(error instanceof Error && /already used/.test(error.message))) {
        throw error;
      }
    }
  }

  const existingFlows = new Set((await list_flows()).map((flow) => flow.name));
  for (const flowManifest of manifest.flows ?? []) {
    if (existingFlows.has(flowManifest.name)) continue;
    const created = await create_flow({
      name: flowManifest.name,
      description: flowManifest.description,
      trigger: flowManifest.trigger,
      options: flowManifest.options,
      status: flowManifest.status ?? "active",
    });
    const operations = flowManifest.operations.map((operation) => {
      const options = { ...(operation.options ?? {}) } as Record<string, unknown>;
      if (typeof options.assignee_role === "string") {
        const role = rolesByName.get(options.assignee_role);
        if (role) {
          options.assignee_role_id = role.id;
          options.assignee_kind = options.assignee_kind ?? "role";
        }
        delete options.assignee_role;
      }
      return {
        ...operation,
        options,
      };
    });
    await save_flow_graph(
      created.flow.id,
      created.flow.revision,
      operations,
      flowManifest.root ?? operations[0]?.id ?? null
    );
    summary.flows_created.push(flowManifest.name);
    existingFlows.add(flowManifest.name);
  }

  const existingForms = new Set(
    (await list_public_forms()).map((form) => form.name)
  );
  for (const formManifest of manifest.forms ?? []) {
    if (existingForms.has(formManifest.name)) continue;
    const collection = (await list_collections({ include_hidden: true })).find(
      (entry) => entry.name === formManifest.collection
    );
    if (!collection) continue;
    const created = await create_public_form({
      collection: formManifest.collection,
      name: formManifest.name,
      userId,
    });
    await update_public_form(created.form.id, {
      fields: formManifest.fields,
      settings: formManifest.settings,
    });
    summary.forms_created.push(formManifest.name);
    summary.form_links.push({
      name: formManifest.name,
      path: `/f/${created.token}`,
    });
    existingForms.add(formManifest.name);
  }

  if (input.sampleData !== false) {
    for (const sample of manifest.samples ?? []) {
      try {
        await get_collection(sample.collection);
      } catch {
        continue;
      }
      const existing = await list_records(sample.collection, {
        limit: 1,
        page: 1,
      });
      if (existing.total > 0) continue;
      for (const row of sample.rows) {
        await create_record(sample.collection, row, userId);
        summary.samples_created += 1;
      }
    }
  }

  return summary;
}

export interface UninstallSummary {
  template: string;
  apps_removed: string[];
  flows_removed: string[];
  reports_removed: string[];
  prints_removed: string[];
  forms_removed: string[];
}

/** Remove template apps and metadata. Collections, roles and records are kept. */
export async function uninstall_template(
  manifest: TemplateManifest
): Promise<UninstallSummary> {
  const summary: UninstallSummary = {
    template: manifest.name,
    apps_removed: [],
    flows_removed: [],
    reports_removed: [],
    prints_removed: [],
    forms_removed: [],
  };
  for (const appManifest of manifest.apps ?? []) {
    if (!appManifest.slug) continue;
    try {
      const app = await get_app_by_slug(appManifest.slug);
      await delete_app(app.id);
      summary.apps_removed.push(app.name);
    } catch {
      /* already absent */
    }
  }
  const flows = await list_flows();
  for (const flowManifest of manifest.flows ?? []) {
    const flow = flows.find((entry) => entry.name === flowManifest.name);
    if (!flow) continue;
    await delete_flow(flow.id);
    summary.flows_removed.push(flow.name);
  }
  const reports = await list_reports();
  for (const reportManifest of manifest.reports ?? []) {
    const report = reports.find((entry) => entry.name === reportManifest.name);
    if (!report) continue;
    await delete_report(report.id);
    summary.reports_removed.push(report.name);
  }
  const prints = await list_print_formats();
  for (const printManifest of manifest.prints ?? []) {
    const format = prints.find((entry) => entry.name === printManifest.name);
    if (!format) continue;
    await delete_print_format(format.id);
    summary.prints_removed.push(format.name);
  }
  const forms = await list_public_forms();
  for (const formManifest of manifest.forms ?? []) {
    const form = forms.find((entry) => entry.name === formManifest.name);
    if (!form) continue;
    await delete_public_form(form.id);
    summary.forms_removed.push(form.name);
  }
  return summary;
}

export interface TemplateDiff {
  missing_collections: string[];
  missing_fields: Record<string, string[]>;
  missing_roles: string[];
  missing_apps: string[];
  missing_pages: Record<string, string[]>;
  missing_flows: string[];
  missing_reports: string[];
  missing_prints: string[];
  missing_forms: string[];
}

export async function diff_template(
  manifest: TemplateManifest
): Promise<TemplateDiff> {
  const collections = new Map(
    (await list_collections({ include_hidden: true })).map((entry) => [
      entry.name,
      entry,
    ])
  );
  const roles = new Set((await list_roles()).map((role) => role.name));
  const flows = new Set((await list_flows()).map((flow) => flow.name));
  const reports = new Set((await list_reports()).map((report) => report.name));
  const prints = new Set(
    (await list_print_formats()).map((format) => format.name)
  );
  const forms = new Set((await list_public_forms()).map((form) => form.name));

  const diff: TemplateDiff = {
    missing_collections: [],
    missing_fields: {},
    missing_roles: [],
    missing_apps: [],
    missing_pages: {},
    missing_flows: [],
    missing_reports: [],
    missing_prints: [],
    missing_forms: [],
  };

  for (const collection of manifest.collections) {
    const existing = collections.get(collection.name);
    if (!existing) {
      diff.missing_collections.push(collection.name);
      continue;
    }
    const names = new Set(existing.fields.map((field) => field.name));
    const missing = (collection.fields ?? [])
      .map((field) => field.name)
      .filter((name) => !names.has(name));
    if (missing.length > 0) diff.missing_fields[collection.name] = missing;
  }
  for (const role of manifest.roles ?? []) {
    if (!roles.has(role.name)) diff.missing_roles.push(role.name);
  }
  for (const appManifest of manifest.apps ?? []) {
    let app = null;
    if (appManifest.slug) {
      try {
        app = await get_app_by_slug(appManifest.slug);
      } catch {
        app = null;
      }
    }
    if (!app) {
      diff.missing_apps.push(appManifest.name);
      continue;
    }
    const existing = new Set((await list_app_pages(app.id)).map((page) => page.name));
    const missing = appManifest.pages
      .map((page) => page.name)
      .filter((name) => !existing.has(name));
    if (missing.length > 0) diff.missing_pages[app.name] = missing;
  }
  for (const flow of manifest.flows ?? []) {
    if (!flows.has(flow.name)) diff.missing_flows.push(flow.name);
  }
  for (const report of manifest.reports ?? []) {
    if (!reports.has(report.name)) diff.missing_reports.push(report.name);
  }
  for (const print of manifest.prints ?? []) {
    if (!prints.has(print.name)) diff.missing_prints.push(print.name);
  }
  for (const form of manifest.forms ?? []) {
    if (!forms.has(form.name)) diff.missing_forms.push(form.name);
  }
  return diff;
}
