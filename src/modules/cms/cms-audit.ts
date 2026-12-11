import { activeDbAdapter } from "@/engine/active/db-adapter";
import { prepareQuery } from "@/engine/db/sql";
import { list_app_access, list_app_menu, list_app_pages, list_apps_for_principal, export_app } from "@/modules/cms/cms-apps";
import { list_permissions, list_roles } from "@/modules/cms/cms-access";
import { list_collections, list_records } from "@/modules/cms/cms-store";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import { list_print_formats } from "@/modules/reports/print-store";
import { list_reports } from "@/modules/reports/report-store";
import { list_site_pages, get_site_settings } from "@/modules/site/site-store";

interface AuditRow {
  id: string;
  actor_kind: string;
  actor_id: number | null;
  action: string;
  subject: string | null;
  detail: string | null;
  ip: string | null;
  created_at: number;
}

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const prepared = prepareQuery(sql, params, activeDbAdapter.dialect);
  return activeDbAdapter.query<T>(prepared.sql, prepared.params as unknown[]);
}



export async function prune_audit_log(): Promise<number> {
  const days = Math.max(
    1,
    Math.min(3650, Number(process.env.ET_AUDIT_RETENTION_DAYS ?? 180) || 180)
  );
  const cutoff = Math.floor(Date.now() / 1000) - days * 86_400;
  const prepared = prepareQuery(
    `DELETE FROM cms_audit_log WHERE created_at < ?`,
    [cutoff],
    activeDbAdapter.dialect
  );
  const result = await activeDbAdapter.execute(
    prepared.sql,
    prepared.params as unknown[]
  );
  return result.changes;
}

export async function list_audit_entries(limit = 200): Promise<AuditRow[]> {
  const entries = await rows<Record<string, unknown>>(
    `SELECT * FROM cms_audit_log ORDER BY created_at DESC LIMIT ?`,
    [Math.max(1, Math.min(1000, limit))]
  );
  return entries.map((row) => ({
    id: String(row.id),
    actor_kind: String(row.actor_kind ?? "system"),
    actor_id:
      row.actor_id === null || row.actor_id === undefined
        ? null
        : Number(row.actor_id),
    action: String(row.action ?? ""),
    subject: row.subject === null || row.subject === undefined ? null : String(row.subject),
    detail: row.detail === null || row.detail === undefined ? null : String(row.detail),
    ip: row.ip === null || row.ip === undefined ? null : String(row.ip),
    created_at: Number(row.created_at ?? 0),
  }));
}

export async function audit_summary(): Promise<{
  audit_entries: number;
  revisions: number;
  recycle_bin: number;
  imports: number;
}> {
  const count = async (table: string) => {
    const result = await rows<{ total: number | string }>(
      `SELECT COUNT(*) AS total FROM ${table}`
    );
    return Number(result[0]?.total ?? 0);
  };
  return {
    audit_entries: await count("cms_audit_log"),
    revisions: await count("cms_revisions"),
    recycle_bin: await count("cms_recycle_bin"),
    imports: await count("cms_imports"),
  };
}

export async function build_workspace_export(input: {
  principal: CmsPrincipal;
  includeRecords?: boolean;
  recordLimit?: number;
}): Promise<Record<string, unknown>> {
  const collections = await list_collections({ include_hidden: true });
  const apps = await list_apps_for_principal(input.principal);
  const appDetails = [];
  const appManifests = [];
  for (const app of apps) {
    appDetails.push({
      app,
      pages: await list_app_pages(app.id),
      menu: await list_app_menu(app.id),
      access: await list_app_access(app.id),
    });
    try {
      appManifests.push(await export_app(app.id));
    } catch {
      /* skip invalid app metadata */
    }
  }
  const roles = await list_roles();
  const roleDetails = [];
  for (const role of roles) {
    roleDetails.push({
      ...role,
      permissions: await list_permissions(role.id),
    });
  }
  const records: Record<string, unknown[]> = {};
  if (input.includeRecords === true) {
    const limit = Math.max(1, Math.min(5000, input.recordLimit ?? 1000));
    for (const collection of collections) {
      try {
        const result = await list_records(collection.name, {
          limit,
          page: 1,
        });
        records[collection.name] = result.rows;
      } catch {
        records[collection.name] = [];
      }
    }
  }
  return {
    version: 1,
    exported_at: new Date().toISOString(),
    include_records: input.includeRecords === true,
    collections,
    apps: appDetails,
    app_manifests: appManifests,
    roles: roleDetails,
    reports: await list_reports(),
    print_formats: await list_print_formats(),
    site: {
      settings: await get_site_settings(),
      pages: await list_site_pages(),
    },
    records,
  };
}
