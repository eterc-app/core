import { EtHttpError } from "@/engine/signals";
import {
  create_role,
  list_roles,
  replace_permissions,
} from "@/modules/cms/cms-access";
import {
  add_field,
  create_collection,
  create_record,
  list_collections,
  list_records,
  update_collection,
} from "@/modules/cms/cms-store";
import { run_with_write_trust } from "./cms-managed";
import { import_app, type AppManifest } from "@/modules/cms/cms-apps";
import { create_report, list_reports } from "@/modules/reports/report-store";
import { create_print_format, list_print_formats } from "@/modules/reports/print-store";
import {
  create_site_page,
  get_site_page_by_path,
  list_site_pages,
  publish_site_page,
  get_site_settings,
  save_site_settings,
  update_site_page,
} from "@/modules/site/site-store";
import { normalize_site_document } from "@/modules/site/puck/data";
import type {
  CmsCollectionInput,
  CmsFieldInput,
  CmsPermissionInput,
  CmsRole,
} from "@/modules/cms/cms-types";

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function string(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function field_input(value: unknown): CmsFieldInput | null {
  const field = object(value);
  const name = string(field.name);
  if (!name) return null;
  return {
    name,
    label: string(field.label) || undefined,
    type: string(field.type) as CmsFieldInput["type"],
    interface: string(field.interface) as CmsFieldInput["interface"],
    options: object(field.options),
    required: field.required === true,
    unique: field.unique === true,
    hidden: field.hidden === true,
    readonly: field.readonly === true,
    group: field.group ? string(field.group) : null,
  };
}

function collection_input(value: unknown): CmsCollectionInput | null {
  const collection = object(value);
  const name = string(collection.name);
  if (!name) return null;
  return {
    name,
    label: string(collection.label) || undefined,
    icon: string(collection.icon) || undefined,
    color: string(collection.color) || undefined,
    display_template: string(collection.display_template) || undefined,
    note: string(collection.note) || undefined,
    hidden: collection.hidden === true,
    primary_key: string(collection.primary_key) || undefined,
    primary_key_type: string(collection.primary_key_type) as CmsCollectionInput["primary_key_type"],
    settings:
      collection.settings && typeof collection.settings === "object"
        ? (collection.settings as CmsCollectionInput["settings"])
        : undefined,
    fields: array(collection.fields)
      .map(field_input)
      .filter((field): field is CmsFieldInput => Boolean(field)),
  };
}

function permission_input(value: unknown): CmsPermissionInput | null {
  const permission = object(value);
  const collection = string(permission.collection);
  const action = string(permission.action);
  if (!collection || !action) return null;
  return {
    collection,
    action: action as CmsPermissionInput["action"],
    fields: array(permission.fields).filter(
      (entry): entry is string => typeof entry === "string"
    ),
    filter: object(permission.filter) as unknown as CmsPermissionInput["filter"],
    validation: object(permission.validation) as unknown as CmsPermissionInput["validation"],
    presets: array(permission.presets) as CmsPermissionInput["presets"],
  };
}

export interface RestoreSummary {
  collections_created: string[];
  collections_updated: string[];
  roles_created: string[];
  apps_created: string[];
  reports_created: string[];
  prints_created: string[];
  site_pages_created: string[];
  site_pages_updated: string[];
  records_created: number;
}

export async function restore_workspace(input: {
  payload: Record<string, unknown>;
  userId: number | null;
  importRecords?: boolean;
}): Promise<RestoreSummary> {
  return await run_with_write_trust(
    { kind: "installer", template: "workspace-restore" },
    () => restore_workspace_inner(input)
  );
}

async function restore_workspace_inner(input: {
  payload: Record<string, unknown>;
  userId: number | null;
  importRecords?: boolean;
}): Promise<RestoreSummary> {
  const payload = input.payload;
  if (Number(payload.version ?? 0) !== 1) {
    throw new EtHttpError(400, "Unsupported workspace backup version.");
  }
  const summary: RestoreSummary = {
    collections_created: [],
    collections_updated: [],
    roles_created: [],
    apps_created: [],
    reports_created: [],
    prints_created: [],
    site_pages_created: [],
    site_pages_updated: [],
    records_created: 0,
  };

  const existingCollections = await list_collections({ include_hidden: true });
  const collectionByName = new Map(
    existingCollections.map((collection) => [collection.name, collection])
  );
  for (const raw of array(payload.collections)) {
    const collection = collection_input(raw);
    if (!collection) continue;
    const existing = collectionByName.get(collection.name);
    if (!existing) {
      const created = await create_collection(collection);
      collectionByName.set(created.name, created);
      summary.collections_created.push(created.name);
      continue;
    }
    const existingFields = new Set(existing.fields.map((field) => field.name));
    let added = false;
    for (const field of collection.fields ?? []) {
      if (existingFields.has(field.name)) continue;
      await add_field(collection.name, field);
      existingFields.add(field.name);
      added = true;
    }
    if (
      collection.settings &&
      JSON.stringify(collection.settings) !== JSON.stringify(existing.settings)
    ) {
      await update_collection(collection.name, {
        settings: collection.settings,
      });
      added = true;
    }
    if (added) summary.collections_updated.push(collection.name);
  }

  const existingRoles = new Map<string, CmsRole>(
    (await list_roles()).map((role) => [role.name, role])
  );
  for (const raw of array(payload.roles)) {
    const role = object(raw);
    const name = string(role.name);
    if (!name || existingRoles.has(name)) continue;
    const created = await create_role({
      name,
      description: string(role.description) || undefined,
      app_access: role.app_access !== false,
      api_access: role.api_access !== false,
      admin_access: false,
    });
    const permissions = array(role.permissions)
      .map(permission_input)
      .filter((entry): entry is CmsPermissionInput => Boolean(entry));
    if (permissions.length > 0) {
      await replace_permissions(created.id, permissions);
    }
    existingRoles.set(created.name, created);
    summary.roles_created.push(created.name);
  }

  const manifests = array(payload.app_manifests);
  if (manifests.length > 0) {
    for (const raw of manifests) {
      try {
        const app = await import_app(raw as unknown as AppManifest, {
          userId: input.userId,
        });
        summary.apps_created.push(app.name);
      } catch (error) {
        if (!(error instanceof EtHttpError && error.status === 409)) throw error;
      }
    }
  }

  const existingReports = new Set((await list_reports()).map((report) => report.name));
  for (const raw of array(payload.reports)) {
    const report = object(raw);
    const name = string(report.name);
    if (!name || existingReports.has(name)) continue;
    await create_report({
      name,
      collection: string(report.collection),
      type: string(report.type) as never,
      config: object(report.config) as never,
      roles: array(report.roles).filter(
        (entry): entry is string => typeof entry === "string"
      ),
    });
    summary.reports_created.push(name);
  }

  const existingPrints = new Set(
    (await list_print_formats()).map((format) => format.name)
  );
  for (const raw of array(payload.print_formats)) {
    const format = object(raw);
    const name = string(format.name);
    if (!name || existingPrints.has(name)) continue;
    await create_print_format({
      name,
      collection: string(format.collection),
      body: string(format.body),
      css: string(format.css),
      settings: object(format.settings),
      status: string(format.status) || "active",
    });
    summary.prints_created.push(name);
  }

  const site = object(payload.site);
  const settings = object(site.settings);
  if (Object.keys(settings).length > 0) {
    await save_site_settings({
      siteName: string(settings.site_name) || "Website",
      logo: string(settings.logo),
      theme: object(settings.theme),
      navigation: Array.isArray(settings.navigation)
        ? (settings.navigation as Array<{ label: string; href: string }>)
        : [],
      footer: object(settings.footer),
      seo: object(settings.seo),
    });
  }
  const existingSitePaths = new Set(
    (await list_site_pages()).map((page) => page.path)
  );
  for (const raw of array(site.pages)) {
    const page = object(raw);
    const title = string(page.title);
    const path = string(page.path);
    if (!title || !path) continue;
    const document =
      page.document === undefined
        ? undefined
        : normalize_site_document(page.document);
    const existing = await get_site_page_by_path(path);
    if (existing) {
      await update_site_page(existing.id, {
        title,
        ...(document
          ? { document }
          : { blocks: array(page.blocks) as never }),
        seo: object(page.seo),
        settings: object(page.settings),
      });
      summary.site_pages_updated.push(title);
    } else {
      const created = await create_site_page({
        title,
        path,
        ...(document
          ? { document }
          : { blocks: array(page.blocks) as never }),
        seo: object(page.seo),
        settings: object(page.settings),
        createdBy: input.userId,
      });
      if (string(page.status) === "published") {
        await publish_site_page({ id: created.id, userId: input.userId });
      }
      existingSitePaths.add(path);
      summary.site_pages_created.push(title);
    }
  }

  if (input.importRecords === true) {
    const records = object(payload.records);
    for (const [collectionName, rows] of Object.entries(records)) {
      if (!collectionByName.has(collectionName)) continue;
      const existing = await list_records(collectionName, { limit: 1, page: 1 });
      if (existing.total > 0) continue;
      for (const row of array(rows)) {
        if (!row || typeof row !== "object" || Array.isArray(row)) continue;
        await create_record(
          collectionName,
          row as Record<string, unknown>,
          input.userId
        );
        summary.records_created += 1;
      }
    }
  }

  return summary;
}
