import crypto from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import type { CmsPrincipal } from "./cms-types";

type SqlClient = IDatabaseAdapter | Db;

export type SavedViewVisibility = "private" | "shared" | "role";

export interface CmsSavedView {
  id: string;
  app_id: string | null;
  collection: string;
  name: string;
  filters: Record<string, unknown>;
  sort: Record<string, unknown> | null;
  columns: string[];
  layout: string;
  visibility: SavedViewVisibility;
  role_id: number | null;
  user_id: number | null;
  created_at: number;
  updated_at: number;
}

export interface CmsSavedViewInput {
  id?: string;
  app_id?: string | null;
  collection: string;
  name: string;
  filters?: Record<string, unknown>;
  sort?: Record<string, unknown> | null;
  columns?: string[];
  layout?: string;
  visibility?: SavedViewVisibility;
  role_id?: number | null;
}

function isFacade(client: SqlClient): client is Db {
  return typeof (client as Db).query_bind === "function";
}

async function query_rows<T = Row>(
  sql: string,
  params: unknown[] = [],
  client: SqlClient = activeDbAdapter
): Promise<T[]> {
  if (isFacade(client)) {
    return (await client.query_bind(sql, params)) as T[];
  }
  const prepared = prepareQuery(sql, params, client.dialect);
  return client.query<T>(prepared.sql, prepared.params as unknown[]);
}

async function execute_statement(
  sql: string,
  params: unknown[] = [],
  client: SqlClient = activeDbAdapter
): Promise<void> {
  if (isFacade(client)) {
    await client.query_bind(sql, params);
    return;
  }
  const prepared = prepareQuery(sql, params, client.dialect);
  await client.execute(prepared.sql, prepared.params as unknown[]);
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function parse_object(value: unknown): Record<string, unknown> {
  if (typeof value !== "string" || value.trim() === "") return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function parse_sort(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function parse_columns(value: unknown): string[] {
  if (typeof value !== "string" || value.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    return [];
  }
}

function view_from_row(row: Row): CmsSavedView {
  const visibility =
    row.visibility === "shared" || row.visibility === "role"
      ? row.visibility
      : "private";
  return {
    id: String(row.id),
    app_id: row.app_id === null || row.app_id === undefined ? null : String(row.app_id),
    collection: String(row.collection),
    name: String(row.name),
    filters: parse_object(row.filters),
    sort: parse_sort(row.sort),
    columns: parse_columns(row.columns),
    layout: String(row.layout ?? "table"),
    visibility,
    role_id:
      row.role_id === null || row.role_id === undefined
        ? null
        : Number(row.role_id),
    user_id:
      row.user_id === null || row.user_id === undefined
        ? null
        : Number(row.user_id),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

export async function list_saved_views(
  collection: string,
  principal: CmsPrincipal
): Promise<CmsSavedView[]> {
  const rows = await query_rows(
    `SELECT * FROM cms_saved_views
      WHERE "collection" = ?
        AND (
          ? = 1
          OR visibility = 'shared'
          OR (visibility = 'role' AND role_id = ?)
          OR user_id = ?
        )
      ORDER BY name ASC`,
    [
      collection,
      principal.role.admin_access ? 1 : 0,
      principal.role.id,
      principal.user_id,
    ]
  );
  return rows.map(view_from_row);
}

export async function save_saved_view(
  input: CmsSavedViewInput,
  principal: CmsPrincipal
): Promise<CmsSavedView> {
  const collection = input.collection.trim();
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(collection)) {
    throw new EtHttpError(400, "A valid collection is required.");
  }
  const name = input.name.trim();
  if (name === "" || name.length > 80) {
    throw new EtHttpError(400, "A view name between 1 and 80 characters is required.");
  }
  const visibility: SavedViewVisibility =
    input.visibility === "shared" || input.visibility === "role"
      ? input.visibility
      : "private";
  if (visibility === "role" && !input.role_id) {
    throw new EtHttpError(400, "Choose a role for a role-visible view.");
  }
  const now = nowSeconds();
  const filters = input.filters ?? {};
  const sort = input.sort ?? null;
  const columns = Array.isArray(input.columns)
    ? input.columns.filter((entry): entry is string => typeof entry === "string")
    : [];
  const layout = input.layout || "table";

  if (input.id) {
    const rows = await query_rows(
      `SELECT * FROM cms_saved_views WHERE id = ? LIMIT 1`,
      [input.id]
    );
    const existing = rows[0];
    if (!existing) throw new EtHttpError(404, "The saved view was not found.");
    if (
      !principal.role.admin_access &&
      Number(existing.user_id ?? 0) !== Number(principal.user_id ?? 0)
    ) {
      throw new EtHttpError(403, "You cannot change this saved view.");
    }
    await execute_statement(
      `UPDATE cms_saved_views
          SET name = ?, filters = ?, sort = ?, columns = ?, layout = ?,
              visibility = ?, role_id = ?, updated_at = ?
        WHERE id = ?`,
      [
        name,
        JSON.stringify(filters),
        JSON.stringify(sort),
        JSON.stringify(columns),
        layout,
        visibility,
        visibility === "role" ? input.role_id ?? null : null,
        now,
        input.id,
      ]
    );
    const updated = await query_rows(
      `SELECT * FROM cms_saved_views WHERE id = ? LIMIT 1`,
      [input.id]
    );
    return view_from_row(updated[0]);
  }

  const id = crypto.randomUUID();
  await execute_statement(
    `INSERT INTO cms_saved_views
       (id, app_id, "collection", name, filters, sort, columns, layout,
        visibility, role_id, user_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.app_id ?? null,
      collection,
      name,
      JSON.stringify(filters),
      JSON.stringify(sort),
      JSON.stringify(columns),
      layout,
      visibility,
      visibility === "role" ? input.role_id ?? null : null,
      principal.user_id,
      now,
      now,
    ]
  );
  const rows = await query_rows(
    `SELECT * FROM cms_saved_views WHERE id = ? LIMIT 1`,
    [id]
  );
  return view_from_row(rows[0]);
}

export async function delete_saved_view(
  id: string,
  principal: CmsPrincipal
): Promise<void> {
  const rows = await query_rows(
    `SELECT user_id FROM cms_saved_views WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!rows[0]) throw new EtHttpError(404, "The saved view was not found.");
  if (
    !principal.role.admin_access &&
    Number(rows[0].user_id ?? 0) !== Number(principal.user_id ?? 0)
  ) {
    throw new EtHttpError(403, "You cannot delete this saved view.");
  }
  await execute_statement(`DELETE FROM cms_saved_views WHERE id = ?`, [id]);
}
