import crypto from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { get_context, has_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import { authorize, filter_fields, row_matches_rule_group, rule_group_to_filter } from "@/modules/cms/cms-access";
import { write_audit_event } from "@/modules/cms/cms-audit-event";
import { list_app_logic, save_app_logic } from "@/modules/cms/cms-app-logic";
import { get_collection, get_record, list_records } from "@/modules/cms/cms-store";
import { validate_app_manifest } from "@/modules/app_runtime/app-schema";
import {
  assert_public_http_url,
  datasource_headers,
  get_app_datasource,
  resolve_datasource_url,
} from "@/modules/cms/cms-datasources";
import type { CmsPrincipal } from "./cms-types";

type SqlClient = IDatabaseAdapter | Db;

export type AppPageType =
  | "list"
  | "detail"
  | "form"
  | "dashboard"
  | "custom"
  | "canvas";
export type AppAudience = "staff" | "portal" | "public";

export interface CmsApp {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  type: string;
  status: string;
  settings: Record<string, unknown>;
  created_by: number | null;
  created_at: number;
  updated_at: number;
}

export interface CmsAppPage {
  id: string;
  app_id: string;
  name: string;
  slug: string;
  type: AppPageType;
  collection: string | null;
  audience: AppAudience;
  layout: Record<string, unknown>;
  published_layout: Record<string, unknown> | null;
  settings: Record<string, unknown>;
  status: string;
  revision: number;
  sort: number;
  created_by: number | null;
  created_at: number;
  updated_at: number;
}

export interface CmsAppMenuItem {
  id: string;
  app_id: string;
  parent_id: string | null;
  label: string;
  icon: string | null;
  page_id: string | null;
  url: string | null;
  sort: number;
  roles: string[];
  visible: boolean;
}

export type AppQueryType = "collection" | "count" | "record" | "http";

export interface CmsAppQuery {
  id: string;
  app_id: string;
  page_id: string | null;
  name: string;
  type: AppQueryType;
  config: Record<string, unknown>;
  run_on: string;
  cache_ttl: number;
  roles: string[];
  created_at: number;
  updated_at: number;
}

export interface AppQueryResult {
  query: CmsAppQuery;
  rows: Array<Record<string, unknown>>;
  total: number;
  count: number;
  record: Record<string, unknown> | null;
  fields: string[];
}

export interface AppAccessGrant {
  access: string;
  page_ids: string[];
}

export function page_allowed_by_grant(
  pageId: string,
  grant: AppAccessGrant
): boolean {
  if (grant.access === "none") return false;
  if (grant.page_ids.length === 0) return true;
  return grant.page_ids.includes(pageId);
}

export function filter_app_pages_by_grant<T extends { id: string }>(
  pages: T[],
  grant: AppAccessGrant
): T[] {
  return pages.filter((page) => page_allowed_by_grant(page.id, grant));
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

function parse_array(value: unknown): string[] {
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

export function app_slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** Query names are referenced from binding expressions, so keep them identifier-safe. */
export function app_query_name(value: string): string {
  const name = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  if (!name) return "";
  return /^[0-9]/.test(name) ? `q_${name}` : name;
}

function app_from_row(row: Row): CmsApp {
  return {
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description ?? ""),
    icon: String(row.icon ?? "layout-grid"),
    color: String(row.color ?? ""),
    type: String(row.type ?? "app"),
    status: String(row.status ?? "active"),
    settings: parse_object(row.settings),
    created_by:
      row.created_by === null || row.created_by === undefined
        ? null
        : Number(row.created_by),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

function page_from_row(row: Row): CmsAppPage {
  const type =
    row.type === "detail" ||
    row.type === "form" ||
    row.type === "dashboard" ||
    row.type === "custom" ||
    row.type === "canvas"
      ? row.type
      : "list";
  const audience =
    row.audience === "portal" || row.audience === "public"
      ? row.audience
      : "staff";
  return {
    id: String(row.id),
    app_id: String(row.app_id),
    name: String(row.name),
    slug: String(row.slug),
    type,
    collection:
      row.collection === null || row.collection === undefined
        ? null
        : String(row.collection),
    audience,
    layout: parse_object(row.layout),
    published_layout: row.published_layout
      ? parse_object(row.published_layout)
      : null,
    settings: parse_object(row.settings),
    status: String(row.status ?? "draft"),
    revision: Number(row.revision ?? 1),
    sort: Number(row.sort ?? 0),
    created_by:
      row.created_by === null || row.created_by === undefined
        ? null
        : Number(row.created_by),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

async function write_app_page_revision(
  page: CmsAppPage,
  userId: number | null = null
): Promise<void> {
  await execute_statement(
    `INSERT INTO cms_app_page_revisions
      (id, app_id, page_id, revision, name, slug, type, collection, audience,
       layout, settings, status, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      page.app_id,
      page.id,
      page.revision,
      page.name,
      page.slug,
      page.type,
      page.collection,
      page.audience,
      JSON.stringify(page.layout),
      JSON.stringify(page.settings),
      page.status,
      userId,
      nowSeconds(),
    ]
  );
}

function menu_from_row(row: Row): CmsAppMenuItem {
  return {
    id: String(row.id),
    app_id: String(row.app_id),
    parent_id:
      row.parent_id === null || row.parent_id === undefined
        ? null
        : String(row.parent_id),
    label: String(row.label),
    icon:
      row.icon === null || row.icon === undefined ? null : String(row.icon),
    page_id:
      row.page_id === null || row.page_id === undefined
        ? null
        : String(row.page_id),
    url: row.url === null || row.url === undefined ? null : String(row.url),
    sort: Number(row.sort ?? 0),
    roles: parse_array(row.roles),
    visible: Number(row.visible ?? 1) !== 0,
  };
}

function query_from_row(row: Row): CmsAppQuery {
  return {
    id: String(row.id),
    app_id: String(row.app_id),
    page_id:
      row.page_id === null || row.page_id === undefined
        ? null
        : String(row.page_id),
    name: String(row.name),
    type:
      row.type === "count" || row.type === "record" || row.type === "http"
        ? row.type
        : "collection",
    config: parse_object(row.config),
    run_on: String(row.run_on ?? "page_load"),
    cache_ttl: Number(row.cache_ttl ?? 0),
    roles: parse_array(row.roles),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

export async function list_app_queries(
  appId: string,
  pageId?: string | null
): Promise<CmsAppQuery[]> {
  const rows = pageId
    ? await query_rows(
        `SELECT * FROM cms_app_queries
          WHERE app_id = ? AND (page_id = ? OR page_id IS NULL)
          ORDER BY name ASC`,
        [appId, pageId]
      )
    : await query_rows(
        `SELECT * FROM cms_app_queries WHERE app_id = ? ORDER BY name ASC`,
        [appId]
      );
  return rows.map(query_from_row);
}

export async function get_app_query(queryId: string): Promise<CmsAppQuery> {
  const rows = await query_rows(`SELECT * FROM cms_app_queries WHERE id = ? LIMIT 1`, [
    queryId,
  ]);
  if (!rows[0]) throw new EtHttpError(404, "App query not found.");
  return query_from_row(rows[0]);
}

export async function create_app_query(input: {
  appId: string;
  pageId?: string | null;
  name: string;
  type?: AppQueryType;
  config?: Record<string, unknown>;
  runOn?: string;
  cacheTtl?: number;
  roles?: string[];
}): Promise<CmsAppQuery> {
  const name = app_query_name(input.name);
  if (!name) throw new EtHttpError(400, "A query name is required.");
  const existing = await query_rows(
    `SELECT id FROM cms_app_queries WHERE app_id = ? AND name = ? LIMIT 1`,
    [input.appId, name]
  );
  if (existing[0]) throw new EtHttpError(409, "That query name is already used.");
  const id = crypto.randomUUID();
  const now = nowSeconds();
  await execute_statement(
    `INSERT INTO cms_app_queries
      (id, app_id, page_id, name, type, config, run_on, cache_ttl, roles,
       created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.appId,
      input.pageId ?? null,
      name,
      input.type === "count" || input.type === "record" || input.type === "http"
        ? input.type
        : "collection",
      JSON.stringify(input.config ?? {}),
      input.runOn || "page_load",
      Math.max(0, Number(input.cacheTtl) || 0),
      JSON.stringify(input.roles ?? []),
      now,
      now,
    ]
  );
  const rows = await query_rows(`SELECT * FROM cms_app_queries WHERE id = ?`, [
    id,
  ]);
  return query_from_row(rows[0]);
}

export async function update_app_query(
  queryId: string,
  patch: {
    name?: string;
    type?: AppQueryType;
    config?: Record<string, unknown>;
    runOn?: string;
    cacheTtl?: number;
    roles?: string[];
    pageId?: string | null;
  }
): Promise<CmsAppQuery> {
  const rows = await query_rows(`SELECT * FROM cms_app_queries WHERE id = ?`, [
    queryId,
  ]);
  if (!rows[0]) throw new EtHttpError(404, "App query not found.");
  const query = query_from_row(rows[0]);
  const name = patch.name ? app_query_name(patch.name) : query.name;
  if (!name) throw new EtHttpError(400, "A query name is required.");
  const collision = await query_rows(
    `SELECT id FROM cms_app_queries WHERE app_id = ? AND name = ? AND id <> ? LIMIT 1`,
    [query.app_id, name, queryId]
  );
  if (collision[0]) throw new EtHttpError(409, "That query name is already used.");
  await execute_statement(
    `UPDATE cms_app_queries
        SET name = ?, type = ?, config = ?, run_on = ?, cache_ttl = ?, roles = ?,
            page_id = ?, updated_at = ?
      WHERE id = ?`,
    [
      name,
      patch.type === "count" ||
      patch.type === "record" ||
      patch.type === "http"
        ? patch.type
        : patch.type === "collection"
          ? "collection"
          : query.type,
      JSON.stringify(patch.config ?? query.config),
      patch.runOn ?? query.run_on,
      patch.cacheTtl === undefined
        ? query.cache_ttl
        : Math.max(0, Number(patch.cacheTtl) || 0),
      JSON.stringify(patch.roles ?? query.roles),
      patch.pageId === undefined ? query.page_id : patch.pageId,
      nowSeconds(),
      queryId,
    ]
  );
  const updated = await query_rows(`SELECT * FROM cms_app_queries WHERE id = ?`, [
    queryId,
  ]);
  return query_from_row(updated[0]);
}

export async function delete_app_query(queryId: string): Promise<void> {
  await execute_statement(`DELETE FROM cms_app_queries WHERE id = ?`, [queryId]);
}

function query_visible(query: CmsAppQuery, principal: CmsPrincipal): boolean {
  if (principal.role.admin_access) return true;
  if (query.roles.length === 0) return true;
  return (
    query.roles.includes(principal.role.slug) ||
    query.roles.includes(String(principal.role.id))
  );
}

const app_query_cache = new Map<
  string,
  { expires: number; result: AppQueryResult }
>();

function query_cache_key(
  query: CmsAppQuery,
  config: Record<string, unknown>,
  principal: CmsPrincipal
): string {
  return JSON.stringify({
    id: query.id,
    config,
    role: principal.role.id,
    portal: principal.portal_user_id ?? null,
    user: principal.user_id ?? null,
  });
}

function read_query_cache(key: string): AppQueryResult | null {
  const entry = app_query_cache.get(key);
  if (!entry) return null;
  if (entry.expires <= nowSeconds()) {
    app_query_cache.delete(key);
    return null;
  }
  return entry.result;
}

function write_query_cache(
  key: string,
  ttl: number,
  result: AppQueryResult
): AppQueryResult {
  if (ttl > 0) {
    app_query_cache.set(key, {
      expires: nowSeconds() + ttl,
      result,
    });
  }
  return result;
}

function request_origin(): string {
  if (!has_context()) return "";
  try {
    return new URL(get_context().url).origin;
  } catch {
    return "";
  }
}

function read_path(value: unknown, path: string): unknown {
  if (!path.trim()) return value;
  let current: unknown = value;
  for (const part of path.split(".")) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== "object" ||
      Array.isArray(current)
    ) {
      return null;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

async function run_http_query(
  query: CmsAppQuery,
  config: Record<string, unknown>
): Promise<AppQueryResult> {
  const datasourceId = String(config.datasource_id ?? "").trim();
  const datasource = datasourceId
    ? await get_app_datasource(datasourceId)
    : null;
  const rawUrl = String(config.url ?? config.path ?? "").trim();
  if (datasource) {
    if (datasource.app_id !== query.app_id) {
      throw new EtHttpError(400, "This datasource belongs to another app.");
    }
  }
  if (!rawUrl && !datasource) {
    throw new EtHttpError(400, "This HTTP query needs a URL.");
  }
  const url = datasource
    ? resolve_datasource_url(datasource, rawUrl)
    : /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : rawUrl.startsWith("/")
        ? `${request_origin()}${rawUrl}`
        : "";
  if (!url) {
    throw new EtHttpError(400, "HTTP query URLs must be absolute or start with /.");
  }
  if (!datasource && /^https?:\/\//i.test(rawUrl)) {
    assert_public_http_url(url);
  }
  const method = ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(
    String(config.method ?? "GET").toUpperCase()
  )
    ? String(config.method ?? "GET").toUpperCase()
    : "GET";
  const headers: Record<string, string> = datasource
    ? await datasource_headers(datasource)
    : {};
  if (config.headers && typeof config.headers === "object" && !Array.isArray(config.headers)) {
    for (const [key, value] of Object.entries(
      config.headers as Record<string, unknown>
    )) {
      headers[key] = String(value);
    }
  }
  let body: string | undefined;
  if (method !== "GET" && method !== "DELETE" && config.body !== undefined) {
    body =
      typeof config.body === "string"
        ? config.body
        : JSON.stringify(config.body);
    if (!Object.keys(headers).some((key) => key.toLowerCase() === "content-type")) {
      headers["Content-Type"] = "application/json";
    }
  }
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new EtHttpError(
      502,
      error instanceof Error ? `HTTP query failed: ${error.message}` : "HTTP query failed."
    );
  }
  const text = await response.text();
  if (!response.ok) {
    throw new EtHttpError(
      502,
      `HTTP query failed (${response.status}): ${text.slice(0, 240)}`
    );
  }
  let payload: unknown = text;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    payload = text;
  }
  payload = read_path(payload, String(config.response_path ?? ""));
  const rows = Array.isArray(payload)
    ? payload.filter(
        (entry): entry is Record<string, unknown> =>
          Boolean(entry) && typeof entry === "object" && !Array.isArray(entry)
      )
    : payload && typeof payload === "object"
      ? [payload as Record<string, unknown>]
      : [{ value: payload }];
  const fields = Object.keys(rows[0] ?? {});
  return {
    query,
    rows,
    total: rows.length,
    count: rows.length,
    record:
      !Array.isArray(payload) && payload && typeof payload === "object"
        ? (payload as Record<string, unknown>)
        : null,
    fields,
  };
}

export async function run_app_query(input: {
  query: CmsAppQuery;
  principal: CmsPrincipal;
  scope?: Record<string, unknown>;
}): Promise<AppQueryResult> {
  const { query, principal } = input;
  if (!query_visible(query, principal)) {
    throw new EtHttpError(403, "This query is not available to your role.");
  }
  const { resolve_bindings } = await import("@/modules/app_runtime/bindings");
  const config = resolve_bindings(query.config, input.scope ?? {}) as Record<
    string,
    unknown
  >;
  const cacheKey = query_cache_key(query, config, principal);
  if (query.cache_ttl > 0) {
    const cached = read_query_cache(cacheKey);
    if (cached) return cached;
  }
  if (query.type === "http") {
    const result = await run_http_query(query, config);
    return write_query_cache(cacheKey, query.cache_ttl, result);
  }
  const collectionName = String(config.collection ?? "");
  if (!collectionName) {
    throw new EtHttpError(400, "This query has no collection configured.");
  }
  const policy = await authorize(principal, collectionName, "read");
  const accessFilter = await rule_group_to_filter(
    policy.filter,
    principal,
    collectionName
  );
  const collection = await get_collection(collectionName);
  const allowed = new Set(
    policy.fields.includes("*")
      ? collection.fields.map((field) => field.name)
      : [collection.primary_key, ...policy.fields]
  );
  const fields = collection.fields
    .filter((field) => allowed.has(field.name))
    .map((field) => field.name);

  if (query.type === "record") {
    const key = String(config.key ?? "");
    if (!key) throw new EtHttpError(400, "This query needs a record key.");
    const row = await get_record(collectionName, key);
    if (
      !(await row_matches_rule_group(
        row,
        policy.filter,
        principal,
        collectionName
      ))
    ) {
      throw new EtHttpError(403, "This record is outside your access policy.");
    }
    return write_query_cache(cacheKey, query.cache_ttl, {
      query,
      rows: [],
      total: 1,
      count: 1,
      record: filter_fields(policy.fields, row, collection.primary_key),
      fields,
    });
  }

  const limit = Math.max(
    1,
    Math.min(500, Number(config.limit) || (query.type === "count" ? 1 : 25))
  );
  const result = await list_records(collectionName, {
    page: 1,
    limit,
    search: String(config.search ?? "") || undefined,
    sort: String(config.sort ?? "") || undefined,
    direction: config.direction === "asc" ? "asc" : "desc",
    filter:
      config.filter &&
      typeof config.filter === "object" &&
      !Array.isArray(config.filter)
        ? (config.filter as Record<string, unknown>)
        : undefined,
    access_filter: accessFilter,
  });
  return write_query_cache(cacheKey, query.cache_ttl, {
    query,
    rows: result.rows.map((row) =>
      filter_fields(policy.fields, row, collection.primary_key)
    ),
    total: result.total,
    count: result.rows.length,
    record: null,
    fields,
  });
}

export async function run_page_queries(input: {
  appId: string;
  pageId: string;
  principal: CmsPrincipal;
  scope?: Record<string, unknown>;
}): Promise<Record<string, AppQueryResult>> {
  const queries = await list_app_queries(input.appId, input.pageId);
  const results: Record<string, AppQueryResult> = {};
  for (const query of queries) {
    if (query.run_on !== "page_load" || !query_visible(query, input.principal)) {
      continue;
    }
    try {
      results[query.name] = await run_app_query({
        query,
        principal: input.principal,
        scope: input.scope,
      });
    } catch (error) {
      console.error(`[app-query:${query.name}]`, error);
      /* a broken query must not break the page */
    }
  }
  return results;
}

export async function list_apps_for_principal(
  principal: CmsPrincipal
): Promise<CmsApp[]> {
  if (principal.role.admin_access) {
    const rows = await query_rows(
      `SELECT * FROM cms_apps ORDER BY name ASC`
    );
    return rows.map(app_from_row);
  }
  if (principal.kind === "portal" && principal.portal_user_id) {
    const rows = await query_rows(
      `SELECT a.* FROM cms_apps a
        WHERE a.status = 'active'
          AND (
            EXISTS (
              SELECT 1 FROM cms_portal_app_access p
               WHERE p.app_id = a.id AND p.user_id = ? AND p.access <> 'none'
            )
            OR (
              NOT EXISTS (
                SELECT 1 FROM cms_portal_app_access p2
                 WHERE p2.app_id = a.id AND p2.user_id = ?
              )
              AND EXISTS (
                SELECT 1 FROM cms_app_role_access r
                 WHERE r.app_id = a.id AND r.role_id = ? AND r.access <> 'none'
              )
            )
          )
        ORDER BY a.name ASC`,
      [principal.portal_user_id, principal.portal_user_id, principal.role.id]
    );
    return rows.map(app_from_row);
  }
  const rows = await query_rows(
    `SELECT a.* FROM cms_apps a
       JOIN cms_app_role_access r ON r.app_id = a.id
      WHERE r.role_id = ? AND r.access <> 'none' AND a.status = 'active'
      ORDER BY a.name ASC`,
    [principal.role.id]
  );
  return rows.map(app_from_row);
}

export async function get_app_by_slug(slug: string): Promise<CmsApp> {
  const rows = await query_rows(
    `SELECT * FROM cms_apps WHERE slug = ? LIMIT 1`,
    [slug]
  );
  if (!rows[0]) throw new EtHttpError(404, "App not found.");
  return app_from_row(rows[0]);
}

export async function get_app(appId: string): Promise<CmsApp> {
  const rows = await query_rows(`SELECT * FROM cms_apps WHERE id = ? LIMIT 1`, [
    appId,
  ]);
  if (!rows[0]) throw new EtHttpError(404, "App not found.");
  return app_from_row(rows[0]);
}

export async function assert_app_access(
  app: CmsApp,
  principal: CmsPrincipal
): Promise<AppAccessGrant> {
  if (principal.role.admin_access) {
    return { access: "manage", page_ids: [] };
  }
  if (app.status !== "active") {
    throw new EtHttpError(403, "This app is not active.");
  }
  if (principal.kind === "portal" && principal.portal_user_id) {
    const explicit = await query_rows(
      `SELECT access, role_id FROM cms_portal_app_access
        WHERE app_id = ? AND user_id = ? LIMIT 1`,
      [app.id, principal.portal_user_id]
    );
    if (explicit[0]) {
      if (String(explicit[0].access) === "none") {
        throw new EtHttpError(403, "You do not have access to this app.");
      }
      const roleGrant = await query_rows(
        `SELECT access, page_ids FROM cms_app_role_access
          WHERE app_id = ? AND role_id = ? LIMIT 1`,
        [app.id, Number(explicit[0].role_id)]
      );
      return {
        access: String(explicit[0].access ?? "view"),
        page_ids: roleGrant[0] ? parse_array(roleGrant[0].page_ids) : [],
      };
    }
  }
  const rows = await query_rows(
    `SELECT access, page_ids FROM cms_app_role_access
      WHERE app_id = ? AND role_id = ? LIMIT 1`,
    [app.id, principal.role.id]
  );
  if (!rows[0] || String(rows[0].access) === "none") {
    throw new EtHttpError(403, "You do not have access to this app.");
  }
  return {
    access: String(rows[0].access ?? "view"),
    page_ids: parse_array(rows[0].page_ids),
  };
}

export async function assert_app_page_access(
  app: CmsApp,
  principal: CmsPrincipal,
  pageId: string
): Promise<AppAccessGrant> {
  const grant = await assert_app_access(app, principal);
  if (!page_allowed_by_grant(pageId, grant)) {
    throw new EtHttpError(403, "You do not have access to this page.");
  }
  return grant;
}

export async function list_app_pages(
  appId: string,
  publishedOnly = false,
  audience?: AppAudience
): Promise<CmsAppPage[]> {
  const filters = [`app_id = ?`];
  const params: unknown[] = [appId];
  if (publishedOnly) filters.push(`status = 'published'`);
  if (audience) {
    filters.push(`audience = ?`);
    params.push(audience);
  }
  const rows = await query_rows(
    `SELECT * FROM cms_app_pages
      WHERE ${filters.join(" AND ")}
      ORDER BY sort ASC, name ASC`,
    params
  );
  return rows.map(page_from_row);
}

export async function count_app_pages(appId: string): Promise<number> {
  const rows = await query_rows<{ total: number | string }>(
    `SELECT COUNT(*) AS total FROM cms_app_pages WHERE app_id = ?`,
    [appId]
  );
  return Number(rows[0]?.total ?? 0);
}

export async function get_app_page(
  appId: string,
  pageSlug: string
): Promise<CmsAppPage> {
  const rows = await query_rows(
    `SELECT * FROM cms_app_pages WHERE app_id = ? AND slug = ? LIMIT 1`,
    [appId, pageSlug]
  );
  if (!rows[0]) throw new EtHttpError(404, "App page not found.");
  return page_from_row(rows[0]);
}

export async function list_app_menu(
  appId: string,
  includeHidden = false
): Promise<CmsAppMenuItem[]> {
  const rows = await query_rows(
    `SELECT * FROM cms_app_menu
      WHERE app_id = ?${includeHidden ? "" : " AND visible = 1"}
      ORDER BY sort ASC, label ASC`,
    [appId]
  );
  return rows.map(menu_from_row);
}

export async function create_app(input: {
  name: string;
  slug?: string;
  description?: string;
  icon?: string;
  color?: string;
  type?: string;
  status?: string;
  settings?: Record<string, unknown>;
  createdBy: number | null;
}): Promise<CmsApp> {
  const name = input.name.trim();
  if (name === "") throw new EtHttpError(400, "An app name is required.");
  const slug = app_slugify(input.slug || name);
  if (!slug) throw new EtHttpError(400, "A valid app slug is required.");
  const existing = await query_rows(
    `SELECT id FROM cms_apps WHERE slug = ? LIMIT 1`,
    [slug]
  );
  if (existing[0]) throw new EtHttpError(409, "That app slug is already used.");
  const id = crypto.randomUUID();
  const now = nowSeconds();
  await execute_statement(
    `INSERT INTO cms_apps
       (id, name, slug, description, icon, color, type, status, settings,
        created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      name,
      slug,
      input.description?.trim() ?? "",
      input.icon || "layout-grid",
      input.color ?? "",
      input.type || "app",
      input.status === "inactive" ? "inactive" : "active",
      JSON.stringify(input.settings ?? {}),
      input.createdBy,
      now,
      now,
    ]
  );
  return await get_app_by_slug(slug);
}

export async function update_app(
  appId: string,
  patch: {
    name?: string;
    description?: string;
    icon?: string;
    color?: string;
    status?: string;
    settings?: Record<string, unknown>;
  }
): Promise<CmsApp> {
  const rows = await query_rows(`SELECT * FROM cms_apps WHERE id = ?`, [appId]);
  if (!rows[0]) throw new EtHttpError(404, "App not found.");
  await execute_statement(
    `UPDATE cms_apps
        SET name = ?, description = ?, icon = ?, color = ?, status = ?, settings = ?, updated_at = ?
      WHERE id = ?`,
    [
      patch.name?.trim() || rows[0].name,
      patch.description ?? rows[0].description,
      patch.icon ?? rows[0].icon,
      patch.color ?? rows[0].color,
      patch.status === "active" || patch.status === "inactive"
        ? patch.status
        : rows[0].status,
      JSON.stringify(patch.settings ?? parse_object(rows[0].settings)),
      nowSeconds(),
      appId,
    ]
  );
  const updated = await query_rows(`SELECT * FROM cms_apps WHERE id = ?`, [appId]);
  return app_from_row(updated[0]);
}

export async function delete_app(appId: string): Promise<void> {
  await execute_statement(`DELETE FROM cms_app_pages WHERE app_id = ?`, [appId]);
  await execute_statement(`DELETE FROM cms_app_menu WHERE app_id = ?`, [appId]);
  await execute_statement(
    `DELETE FROM cms_app_role_access WHERE app_id = ?`,
    [appId]
  );
  await execute_statement(
    `DELETE FROM cms_portal_app_access WHERE app_id = ?`,
    [appId]
  );
  await execute_statement(`DELETE FROM cms_app_queries WHERE app_id = ?`, [appId]);
  await execute_statement(
    `DELETE FROM cms_app_page_revisions WHERE app_id = ?`,
    [appId]
  );
  await execute_statement(
    `DELETE FROM cms_app_share_views WHERE app_id = ?`,
    [appId]
  );
  await execute_statement(
    `DELETE FROM cms_app_share_sessions
      WHERE share_id IN (SELECT id FROM cms_app_shares WHERE app_id = ?)`,
    [appId]
  );
  await execute_statement(
    `DELETE FROM cms_app_share_states
      WHERE share_id IN (SELECT id FROM cms_app_shares WHERE app_id = ?)`,
    [appId]
  );
  await execute_statement(`DELETE FROM cms_app_shares WHERE app_id = ?`, [appId]);
  await execute_statement(
    `DELETE FROM cms_app_datasource_secrets
      WHERE datasource_id IN (
        SELECT id FROM cms_app_datasources WHERE app_id = ?
      )`,
    [appId]
  );
  await execute_statement(
    `DELETE FROM cms_app_datasources WHERE app_id = ?`,
    [appId]
  );
  await execute_statement(`DELETE FROM cms_app_logic WHERE app_id = ?`, [appId]);
  await execute_statement(`DELETE FROM cms_apps WHERE id = ?`, [appId]);
}

export interface AppManifest {
  schema_version: 1;
  app: {
    name: string;
    slug: string;
    description: string;
    icon: string;
    color: string;
    type: string;
    status: string;
    settings: Record<string, unknown>;
  };
  pages: Array<{
    name: string;
    slug: string;
    type: AppPageType;
    collection: string | null;
    audience: AppAudience;
    layout: Record<string, unknown>;
    settings: Record<string, unknown>;
    status: string;
    sort: number;
  }>;
  menu: Array<{
    label: string;
    icon: string | null;
    page_slug: string | null;
    url: string | null;
    sort: number;
    roles: string[];
    visible: boolean;
  }>;
  access: Array<{ role_id: number; access: string; page_slugs: string[] }>;
  queries: Array<{
    name: string;
    page_slug: string | null;
    type: AppQueryType;
    config: Record<string, unknown>;
    run_on: string;
    roles: string[];
  }>;
  logic?: Array<{
    name: string;
    body: string;
    enabled: boolean;
    sort: number;
  }>;
}

export async function export_app(appId: string): Promise<AppManifest> {
  const rows = await query_rows(`SELECT * FROM cms_apps WHERE id = ?`, [appId]);
  if (!rows[0]) throw new EtHttpError(404, "App not found.");
  const app = app_from_row(rows[0]);
  const pages = await list_app_pages(appId);
  const pageById = new Map(pages.map((page) => [page.id, page]));
  const menu = await list_app_menu(appId, true);
  const access = await query_rows<Row>(
    `SELECT * FROM cms_app_role_access WHERE app_id = ? ORDER BY role_id`,
    [appId]
  );
  const queries = await list_app_queries(appId);
  const logic = await list_app_logic(appId);
  return {
    schema_version: 1,
    app: {
      name: app.name,
      slug: app.slug,
      description: app.description,
      icon: app.icon,
      color: app.color,
      type: app.type,
      status: app.status,
      settings: app.settings,
    },
    pages: pages.map((page) => ({
      name: page.name,
      slug: page.slug,
      type: page.type,
      collection: page.collection,
      audience: page.audience,
      layout: page.layout,
      settings: page.settings,
      status: page.status,
      sort: page.sort,
    })),
    menu: menu.map((item) => ({
      label: item.label,
      icon: item.icon,
      page_slug: item.page_id ? pageById.get(item.page_id)?.slug ?? null : null,
      url: item.url,
      sort: item.sort,
      roles: item.roles,
      visible: item.visible,
    })),
    access: access.map((row) => {
      const pageIds = parse_array(row.page_ids);
      return {
        role_id: Number(row.role_id),
        access: String(row.access ?? "view"),
        page_slugs: pageIds
          .map((id) => pageById.get(id)?.slug)
          .filter((slug): slug is string => Boolean(slug)),
      };
    }),
    queries: queries.map((query) => ({
      name: query.name,
      page_slug: query.page_id ? pageById.get(query.page_id)?.slug ?? null : null,
      type: query.type,
      config: query.config,
      run_on: query.run_on,
      roles: query.roles,
    })),
    logic: logic.map((entry) => ({
      name: entry.name,
      body: entry.body,
      enabled: entry.enabled,
      sort: entry.sort,
    })),
  };
}

export async function import_app(
  manifest: AppManifest,
  input: { userId: number | null; name?: string; slug?: string }
): Promise<CmsApp> {  if (!manifest || typeof manifest !== "object" || !manifest.app) {
    throw new EtHttpError(400, "This is not a valid app manifest.");
  }
  if (manifest.schema_version !== 1) {
    throw new EtHttpError(400, "Unsupported app manifest version.");
  }
  const validated = validate_app_manifest(manifest);
  const app = await create_app({
    name: input.name?.trim() || validated.app.name,
    slug: input.slug?.trim() || validated.app.slug,
    description: validated.app.description,
    icon: validated.app.icon,
    color: validated.app.color,
    type: validated.app.type,
    status: validated.app.status === "inactive" ? "inactive" : "active",
    settings: validated.app.settings,
    createdBy: input.userId,
  });
  const pageIds = new Map<string, string>();
  for (const page of [...validated.pages].sort(
    (a, b) => (a.sort ?? 0) - (b.sort ?? 0)
  )) {
    const created = await create_app_page({
      appId: app.id,
      name: page.name,
      slug: page.slug,
      type: page.type,
      collection: page.collection ?? null,
      audience: page.audience ?? "staff",
      layout: page.layout ?? {},
      settings: page.settings ?? {},
      sort: page.sort,
      createdBy: input.userId,
    });
    if (page.status === "published") {
      await set_app_page_status(created.id, "published");
    }
    pageIds.set(page.slug, created.id);
  }
  for (const item of validated.menu ?? []) {
    await create_app_menu_item({
      appId: app.id,
      label: item.label,
      pageId: item.page_slug ? pageIds.get(item.page_slug) ?? null : null,
      url: item.url ?? null,
      icon: item.icon ?? null,
      roles: item.roles ?? [],
      sort: item.sort,
      visible: item.visible,
    });
  }
  for (const query of validated.queries ?? []) {
    await create_app_query({
      appId: app.id,
      pageId: query.page_slug ? pageIds.get(query.page_slug) ?? null : null,
      name: query.name,
      type: query.type,
      config: query.config ?? {},
      runOn: query.run_on ?? "page_load",
      roles: query.roles ?? [],
    });
  }
  for (const entry of validated.logic ?? []) {
    await save_app_logic({
      appId: app.id,
      name: entry.name,
      body: entry.body,
      enabled: entry.enabled,
      sort: entry.sort,
    });
  }
  for (const access of validated.access ?? []) {
    try {
      await save_app_access({
        appId: app.id,
        roleId: access.role_id,
        access: access.access as "none" | "view" | "edit" | "manage",
        pageIds: (access.page_slugs ?? [])
          .map((slug) => pageIds.get(slug))
          .filter((id): id is string => Boolean(id)),
      });
    } catch {
      /* ignore roles that do not exist in this project */
    }
  }
  return app;
}

export interface CmsAppVersion {
  id: string;
  app_id: string;
  version: number;
  name: string;
  created_by: number | null;
  created_at: number;
}

export async function list_app_versions(
  appId: string
): Promise<CmsAppVersion[]> {
  const rows = await query_rows(
    `SELECT id, app_id, version, name, created_by, created_at
       FROM cms_app_versions WHERE app_id = ? ORDER BY version DESC`,
    [appId]
  );
  return rows.map((row) => ({
    id: String(row.id),
    app_id: String(row.app_id),
    version: Number(row.version),
    name: String(row.name ?? ""),
    created_by:
      row.created_by === null || row.created_by === undefined
        ? null
        : Number(row.created_by),
    created_at: Number(row.created_at ?? 0),
  }));
}

export async function create_app_version(
  appId: string,
  input: { name?: string; createdBy: number | null }
): Promise<CmsAppVersion> {
  const appRows = await query_rows(`SELECT id FROM cms_apps WHERE id = ?`, [
    appId,
  ]);
  if (!appRows[0]) throw new EtHttpError(404, "App not found.");
  const manifest = await export_app(appId);
  const maxRows = await query_rows<{ maximum: number | null }>(
    `SELECT MAX(version) AS maximum FROM cms_app_versions WHERE app_id = ?`,
    [appId]
  );
  const version = Number(maxRows[0]?.maximum ?? 0) + 1;
  const id = crypto.randomUUID();
  const name = input.name?.trim() || `Version ${version}`;
  await execute_statement(
    `INSERT INTO cms_app_versions
       (id, app_id, version, name, manifest, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      appId,
      version,
      name,
      JSON.stringify(manifest),
      input.createdBy,
      nowSeconds(),
    ]
  );
  return {
    id,
    app_id: appId,
    version,
    name,
    created_by: input.createdBy,
    created_at: nowSeconds(),
  };
}

export async function delete_app_version(versionId: string): Promise<void> {
  await execute_statement(`DELETE FROM cms_app_versions WHERE id = ?`, [
    versionId,
  ]);
}

export async function restore_app_version(
  versionId: string,
  input: { userId: number | null }
): Promise<CmsApp> {
  const rows = await query_rows(
    `SELECT app_id, manifest FROM cms_app_versions WHERE id = ? LIMIT 1`,
    [versionId]
  );
  if (!rows[0]) throw new EtHttpError(404, "App version not found.");
  const appId = String(rows[0].app_id);
  const app = await get_app_by_slug(
    String((await query_rows(`SELECT slug FROM cms_apps WHERE id = ?`, [appId]))[0]?.slug ?? "")
  );
  const manifest = validate_app_manifest(
    JSON.parse(String(rows[0].manifest ?? "{}"))
  );
  await update_app(app.id, {
    name: manifest.app.name,
    description: manifest.app.description ?? "",
    icon: manifest.app.icon,
    color: manifest.app.color,
    status: manifest.app.status === "inactive" ? "inactive" : "active",
    settings: manifest.app.settings ?? {},
  });
  const shareRows = await query_rows(
    `SELECT s.*, p.slug AS page_slug
       FROM cms_app_shares s
       JOIN cms_app_pages p ON p.id = s.page_id
      WHERE s.app_id = ?`,
    [appId]
  );
  for (const table of [
    "cms_app_pages",
    "cms_app_menu",
    "cms_app_role_access",
    "cms_app_queries",
    "cms_app_page_revisions",
    "cms_app_shares",
    "cms_app_logic",
  ]) {
    await execute_statement(`DELETE FROM ${table} WHERE app_id = ?`, [appId]);
  }
  const pageIds = new Map<string, string>();
  for (const page of [...manifest.pages].sort(
    (a, b) => (a.sort ?? 0) - (b.sort ?? 0)
  )) {
    const created = await create_app_page({
      appId,
      name: page.name,
      slug: page.slug,
      type: page.type,
      collection: page.collection ?? null,
      audience: page.audience ?? "staff",
      layout: page.layout ?? {},
      settings: page.settings ?? {},
      sort: page.sort,
      createdBy: input.userId,
    });
    if (page.status === "published") {
      await set_app_page_status(created.id, "published");
    }
    pageIds.set(page.slug, created.id);
  }
  for (const share of shareRows) {
    const pageId = pageIds.get(String(share.page_slug ?? ""));
    if (!pageId) continue;
    await execute_statement(
      `INSERT INTO cms_app_shares
         (id, app_id, page_id, token, public_fields, expires_at, revoked_at,
          access_mode, sso_groups, sso_domains, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(share.id),
        appId,
        pageId,
        String(share.token),
        String(share.public_fields ?? "[]"),
        share.expires_at ?? null,
        share.revoked_at ?? null,
        String(share.access_mode ?? "token"),
        String(share.sso_groups ?? "[]"),
        String(share.sso_domains ?? "[]"),
        share.created_by ?? null,
        Number(share.created_at ?? nowSeconds()),
      ]
    );
  }
  for (const item of manifest.menu ?? []) {
    await create_app_menu_item({
      appId,
      label: item.label,
      pageId: item.page_slug ? pageIds.get(item.page_slug) ?? null : null,
      url: item.url ?? null,
      icon: item.icon ?? null,
      roles: item.roles ?? [],
      sort: item.sort,
      visible: item.visible,
    });
  }
  for (const query of manifest.queries ?? []) {
    await create_app_query({
      appId,
      pageId: query.page_slug ? pageIds.get(query.page_slug) ?? null : null,
      name: query.name,
      type: query.type,
      config: query.config ?? {},
      runOn: query.run_on ?? "page_load",
      roles: query.roles ?? [],
    });
  }
  for (const entry of manifest.logic ?? []) {
    await save_app_logic({
      appId,
      name: entry.name,
      body: entry.body,
      enabled: entry.enabled,
      sort: entry.sort,
    });
  }
  for (const access of manifest.access ?? []) {
    try {
      await save_app_access({
        appId,
        roleId: access.role_id,
        access: access.access as "none" | "view" | "edit" | "manage",
        pageIds: (access.page_slugs ?? [])
          .map((slug) => pageIds.get(slug))
          .filter((id): id is string => Boolean(id)),
      });
    } catch {
      /* Role may no longer exist in this project. */
    }
  }
  return app;
}

export interface CmsAppShare {
  id: string;
  app_id: string;
  page_id: string;
  page_name: string;
  page_slug: string;
  token: string;
  public_fields: string[];
  expires_at: number | null;
  revoked_at: number | null;
  access_mode: "token" | "sso";
  sso_groups: string[];
  sso_domains: string[];
  created_by: number | null;
  created_at: number;
}

export interface CmsAppShareView {
  id: string;
  share_id: string;
  status: string;
  ip: string;
  user_agent: string;
  subject: string;
  created_at: number;
}

export interface CmsAppShareSession {
  id: string;
  share_id: string;
  provider: string;
  subject: string;
  email: string;
  name: string;
  groups: string[];
  ip: string;
  user_agent: string;
  created_at: number;
  expires_at: number;
  revoked_at: number | null;
}

export async function create_app_share(input: {
  appId: string;
  pageId: string;
  publicFields: string[];
  expiresAt?: number | null;
  accessMode?: "token" | "sso";
  ssoGroups?: string[];
  ssoDomains?: string[];
  createdBy: number | null;
}): Promise<CmsAppShare> {
  const rows = await query_rows(
    `SELECT * FROM cms_app_pages WHERE id = ? AND app_id = ? LIMIT 1`,
    [input.pageId, input.appId]
  );
  const page = rows[0];
  if (!page) throw new EtHttpError(404, "App page not found.");
  if (String(page.status) !== "published") {
    throw new EtHttpError(409, "Publish the page before sharing it.");
  }
  if (String(page.type) === "form") {
    throw new EtHttpError(400, "Form pages cannot be shared publicly.");
  }
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(32).toString("base64url");
  await execute_statement(
    `INSERT INTO cms_app_shares
       (id, app_id, page_id, token, public_fields, expires_at, revoked_at,
        access_mode, sso_groups, sso_domains, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
    [
      id,
      input.appId,
      input.pageId,
      token,
      JSON.stringify(input.publicFields),
      input.expiresAt ?? null,
      input.accessMode === "sso" ? "sso" : "token",
      JSON.stringify(input.ssoGroups ?? []),
      JSON.stringify(input.ssoDomains ?? []),
      input.createdBy,
      nowSeconds(),
    ]
  );
  const created = await query_rows(
    `SELECT s.*, p.name AS page_name, p.slug AS page_slug
       FROM cms_app_shares s
       JOIN cms_app_pages p ON p.id = s.page_id
      WHERE s.id = ? LIMIT 1`,
    [id]
  );
  const share = share_from_row(created[0]);
  await write_audit_event({
    actorKind: "user",
    actorId: input.createdBy,
    action: "app_share.create",
    subject: share.id,
    detail: `${share.page_slug} (${share.access_mode})`,
  });
  return share;
}

function share_from_row(row: Row): CmsAppShare {
  return {
    id: String(row.id),
    app_id: String(row.app_id),
    page_id: String(row.page_id),
    page_name: String(row.page_name ?? ""),
    page_slug: String(row.page_slug ?? ""),
    token: String(row.token),
    public_fields: parse_array(row.public_fields),
    expires_at:
      row.expires_at === null || row.expires_at === undefined
        ? null
        : Number(row.expires_at),
    revoked_at:
      row.revoked_at === null || row.revoked_at === undefined
        ? null
        : Number(row.revoked_at),
    access_mode: row.access_mode === "sso" ? "sso" : "token",
    sso_groups: parse_array(row.sso_groups),
    sso_domains: parse_array(row.sso_domains),
    created_by:
      row.created_by === null || row.created_by === undefined
        ? null
        : Number(row.created_by),
    created_at: Number(row.created_at ?? 0),
  };
}

export async function get_app_share(id: string): Promise<CmsAppShare> {
  const rows = await query_rows(
    `SELECT s.*, p.name AS page_name, p.slug AS page_slug
       FROM cms_app_shares s
       JOIN cms_app_pages p ON p.id = s.page_id
      WHERE s.id = ? LIMIT 1`,
    [id]
  );
  if (!rows[0]) throw new EtHttpError(404, "Share link not found.");
  return share_from_row(rows[0]);
}

export async function list_app_shares(
  appId: string,
  pageId?: string
): Promise<CmsAppShare[]> {
  const rows = pageId
    ? await query_rows(
        `SELECT s.*, p.name AS page_name, p.slug AS page_slug
           FROM cms_app_shares s
           JOIN cms_app_pages p ON p.id = s.page_id
          WHERE s.app_id = ? AND s.page_id = ?
          ORDER BY s.created_at DESC`,
        [appId, pageId]
      )
    : await query_rows(
        `SELECT s.*, p.name AS page_name, p.slug AS page_slug
           FROM cms_app_shares s
           JOIN cms_app_pages p ON p.id = s.page_id
          WHERE s.app_id = ?
          ORDER BY s.created_at DESC`,
        [appId]
      );
  return rows.map(share_from_row);
}

export async function revoke_app_share(
  id: string,
  revokedBy: number | null = null
): Promise<void> {
  await execute_statement(
    `UPDATE cms_app_shares SET revoked_at = ? WHERE id = ?`,
    [nowSeconds(), id]
  );
  await execute_statement(
    `UPDATE cms_app_share_sessions SET revoked_at = ?
      WHERE share_id = ? AND revoked_at IS NULL`,
    [nowSeconds(), id]
  );
  await write_audit_event({
    actorKind: "user",
    actorId: revokedBy,
    action: "app_share.revoke",
    subject: id,
  });
}

export async function delete_app_share(
  id: string,
  deletedBy: number | null = null
): Promise<void> {
  await execute_statement(
    `DELETE FROM cms_app_share_views WHERE share_id = ?`,
    [id]
  );
  await execute_statement(
    `DELETE FROM cms_app_share_sessions WHERE share_id = ?`,
    [id]
  );
  await execute_statement(
    `DELETE FROM cms_app_share_states WHERE share_id = ?`,
    [id]
  );
  await execute_statement(`DELETE FROM cms_app_shares WHERE id = ?`, [id]);
  await write_audit_event({
    actorKind: "user",
    actorId: deletedBy,
    action: "app_share.delete",
    subject: id,
  });
}

export async function rotate_app_share(
  id: string,
  rotatedBy: number | null = null
): Promise<CmsAppShare> {
  const rows = await query_rows(
    `SELECT s.*, p.name AS page_name, p.slug AS page_slug
       FROM cms_app_shares s
       JOIN cms_app_pages p ON p.id = s.page_id
      WHERE s.id = ? LIMIT 1`,
    [id]
  );
  if (!rows[0]) throw new EtHttpError(404, "Share link not found.");
  const token = crypto.randomBytes(32).toString("base64url");
  await execute_statement(
    `UPDATE cms_app_shares
        SET token = ?, revoked_at = NULL, created_at = ?
      WHERE id = ?`,
    [token, nowSeconds(), id]
  );
  await execute_statement(
    `UPDATE cms_app_share_sessions SET revoked_at = ?
      WHERE share_id = ? AND revoked_at IS NULL`,
    [nowSeconds(), id]
  );
  const updated = await query_rows(
    `SELECT s.*, p.name AS page_name, p.slug AS page_slug
       FROM cms_app_shares s
       JOIN cms_app_pages p ON p.id = s.page_id
      WHERE s.id = ? LIMIT 1`,
    [id]
  );
  await write_audit_event({
    actorKind: "user",
    actorId: rotatedBy,
    action: "app_share.rotate",
    subject: id,
  });
  return share_from_row(updated[0]);
}

export async function resolve_app_share(token: string): Promise<{
  share: CmsAppShare;
  app: CmsApp;
  page: CmsAppPage;
}> {
  if (!token) throw new EtHttpError(404, "Share link not found.");
  const rows = await query_rows(
    `SELECT s.*, p.name AS page_name, p.slug AS page_slug
       FROM cms_app_shares s
       JOIN cms_app_pages p ON p.id = s.page_id
      WHERE s.token = ? LIMIT 1`,
    [token]
  );
  if (!rows[0]) throw new EtHttpError(404, "Share link not found.");
  const share = share_from_row(rows[0]);
  if (share.revoked_at !== null) {
    throw new EtHttpError(410, "This share link was revoked.");
  }
  if (share.expires_at !== null && share.expires_at <= nowSeconds()) {
    throw new EtHttpError(410, "This share link has expired.");
  }
  const app = await get_app_by_slug(
    String(
      (
        await query_rows(`SELECT slug FROM cms_apps WHERE id = ? LIMIT 1`, [
          share.app_id,
        ])
      )[0]?.slug ?? ""
    )
  );
  const page = await get_app_page(share.app_id, share.page_slug);
  if (page.status !== "published") {
    throw new EtHttpError(410, "This page is no longer published.");
  }
  return { share, app, page };
}

export async function record_app_share_view(input: {
  share: CmsAppShare;
  status: string;
  ip?: string;
  userAgent?: string;
  subject?: string;
}): Promise<void> {
  const now = nowSeconds();
  await execute_statement(
    `INSERT INTO cms_app_share_views
       (id, share_id, app_id, page_id, status, ip, user_agent, subject,
        created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      input.share.id,
      input.share.app_id,
      input.share.page_id,
      input.status.slice(0, 40),
      (input.ip ?? "").slice(0, 120),
      (input.userAgent ?? "").slice(0, 500),
      (input.subject ?? "").slice(0, 255),
      now,
    ]
  );
  await execute_statement(
    `DELETE FROM cms_app_share_views
      WHERE share_id = ? AND created_at < ?`,
    [input.share.id, now - 86_400]
  );
}

export async function list_app_share_views(
  shareId: string,
  limit = 50
): Promise<CmsAppShareView[]> {
  const rows = await query_rows(
    `SELECT id, share_id, status, ip, user_agent, subject, created_at
       FROM cms_app_share_views
      WHERE share_id = ?
      ORDER BY created_at DESC
      LIMIT ?`,
    [shareId, Math.max(1, Math.min(200, limit))]
  );
  return rows.map((row) => ({
    id: String(row.id),
    share_id: String(row.share_id),
    status: String(row.status ?? "ok"),
    ip: String(row.ip ?? ""),
    user_agent: String(row.user_agent ?? ""),
    subject: String(row.subject ?? ""),
    created_at: Number(row.created_at ?? 0),
  }));
}

export async function app_share_view_counts(
  shareId: string
): Promise<{ last_hour: number; last_day: number; denied_last_day: number }> {
  const now = nowSeconds();
  const rows = await query_rows<{
    last_hour: number | string;
    last_day: number | string;
    denied_last_day: number | string;
  }>(
    `SELECT
        SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS last_hour,
        SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS last_day,
        SUM(CASE WHEN created_at >= ? AND status <> 'ok' THEN 1 ELSE 0 END)
          AS denied_last_day
       FROM cms_app_share_views WHERE share_id = ?`,
    [now - 3_600, now - 86_400, now - 86_400, shareId]
  );
  return {
    last_hour: Number(rows[0]?.last_hour ?? 0),
    last_day: Number(rows[0]?.last_day ?? 0),
    denied_last_day: Number(rows[0]?.denied_last_day ?? 0),
  };
}

export async function assert_app_share_rate_limit(
  shareId: string,
  ip: string
): Promise<void> {
  const now = nowSeconds();
  if (ip) {
    const ipRows = await query_rows<{ total: number | string }>(
      `SELECT COUNT(*) AS total FROM cms_app_share_views
        WHERE share_id = ? AND ip = ? AND created_at > ?`,
      [shareId, ip, now - 60]
    );
    if (Number(ipRows[0]?.total ?? 0) >= 60) {
      throw new EtHttpError(
        429,
        "Too many views from this address. Wait a minute and try again."
      );
    }
  }
  const shareRows = await query_rows<{ total: number | string }>(
    `SELECT COUNT(*) AS total FROM cms_app_share_views
      WHERE share_id = ? AND created_at > ?`,
    [shareId, now - 60]
  );
  if (Number(shareRows[0]?.total ?? 0) >= 600) {
    throw new EtHttpError(
      429,
      "This share link is receiving too much traffic. Try again shortly."
    );
  }
}

export function share_allows_identity(
  share: CmsAppShare,
  identity: { email?: string; groups?: string[] }
): { ok: boolean; reason: string } {
  const groups = (identity.groups ?? []).map((entry) => entry.toLowerCase());
  if (share.sso_groups.length > 0) {
    const allowed = share.sso_groups.map((entry) => entry.toLowerCase());
    if (!groups.some((group) => allowed.includes(group))) {
      return { ok: false, reason: "This account is not in an allowed group." };
    }
  }
  const domain = String(identity.email ?? "").split("@")[1]?.toLowerCase() ?? "";
  if (share.sso_domains.length > 0) {
    const allowed = share.sso_domains.map((entry) =>
      entry.replace(/^@/, "").toLowerCase()
    );
    if (!domain || !allowed.includes(domain)) {
      return { ok: false, reason: "This email domain is not allowed." };
    }
  }
  return { ok: true, reason: "" };
}

export async function create_app_share_state(input: {
  shareId: string;
  provider: string;
  verifier: string;
  nonce?: string;
  redirectUri: string;
  returnTo: string;
  ttlSeconds?: number;
}): Promise<string> {
  const state = crypto.randomBytes(32).toString("base64url");
  const now = nowSeconds();
  const ttl = Math.max(60, Math.min(30 * 60, input.ttlSeconds ?? 600));
  await execute_statement(
    `DELETE FROM cms_app_share_states WHERE expires_at < ?`,
    [now]
  );
  await execute_statement(
    `INSERT INTO cms_app_share_states
       (state, share_id, provider, verifier, nonce, redirect_uri, return_to,
        created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      state,
      input.shareId,
      input.provider.slice(0, 60),
      input.verifier,
      (input.nonce ?? "").slice(0, 255),
      input.redirectUri,
      input.returnTo.slice(0, 2000),
      now,
      now + ttl,
    ]
  );
  return state;
}

export async function consume_app_share_state(state: string): Promise<{
  share_id: string;
  provider: string;
  verifier: string;
  nonce: string;
  redirect_uri: string;
  return_to: string;
} | null> {
  if (!state || state.length > 200) return null;
  const rows = await query_rows(
    `SELECT share_id, provider, verifier, nonce, redirect_uri, return_to,
            expires_at
       FROM cms_app_share_states WHERE state = ? LIMIT 1`,
    [state]
  );
  await execute_statement(`DELETE FROM cms_app_share_states WHERE state = ?`, [
    state,
  ]);
  const row = rows[0];
  if (!row) return null;
  if (Number(row.expires_at ?? 0) < nowSeconds()) return null;
  return {
    share_id: String(row.share_id),
    provider: String(row.provider ?? "oidc"),
    verifier: String(row.verifier),
    nonce: String(row.nonce ?? ""),
    redirect_uri: String(row.redirect_uri),
    return_to: String(row.return_to ?? ""),
  };
}

export async function create_app_share_session(input: {
  shareId: string;
  provider: string;
  subject: string;
  email: string;
  name: string;
  groups: string[];
  ip?: string;
  userAgent?: string;
  ttlSeconds?: number;
}): Promise<string> {
  const id = crypto.randomBytes(32).toString("base64url");
  const now = nowSeconds();
  const ttl = Math.max(300, Math.min(86_400, input.ttlSeconds ?? 28_800));
  await execute_statement(
    `INSERT INTO cms_app_share_sessions
       (id, share_id, provider, subject, email, name, groups, ip, user_agent,
        created_at, expires_at, revoked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    [
      id,
      input.shareId,
      input.provider.slice(0, 60),
      input.subject.slice(0, 255),
      input.email.slice(0, 320),
      input.name.slice(0, 200),
      JSON.stringify(input.groups.slice(0, 200)),
      (input.ip ?? "").slice(0, 120),
      (input.userAgent ?? "").slice(0, 500),
      now,
      now + ttl,
    ]
  );
  return id;
}

export async function get_app_share_session(
  sessionId: string
): Promise<CmsAppShareSession | null> {
  if (!sessionId || sessionId.length > 200) return null;
  const rows = await query_rows(
    `SELECT * FROM cms_app_share_sessions WHERE id = ? LIMIT 1`,
    [sessionId]
  );
  const row = rows[0];
  if (!row) return null;
  if (row.revoked_at !== null && row.revoked_at !== undefined) return null;
  if (Number(row.expires_at ?? 0) <= nowSeconds()) return null;
  return {
    id: String(row.id),
    share_id: String(row.share_id),
    provider: String(row.provider ?? "oidc"),
    subject: String(row.subject),
    email: String(row.email ?? ""),
    name: String(row.name ?? ""),
    groups: parse_array(row.groups),
    ip: String(row.ip ?? ""),
    user_agent: String(row.user_agent ?? ""),
    created_at: Number(row.created_at ?? 0),
    expires_at: Number(row.expires_at ?? 0),
    revoked_at:
      row.revoked_at === null || row.revoked_at === undefined
        ? null
        : Number(row.revoked_at),
  };
}

export async function revoke_app_share_session(id: string): Promise<void> {
  await execute_statement(
    `UPDATE cms_app_share_sessions SET revoked_at = ? WHERE id = ?`,
    [nowSeconds(), id]
  );
}

export async function list_app_share_sessions(
  shareId: string,
  limit = 50
): Promise<CmsAppShareSession[]> {
  const rows = await query_rows(
    `SELECT * FROM cms_app_share_sessions
      WHERE share_id = ? ORDER BY created_at DESC LIMIT ?`,
    [shareId, Math.max(1, Math.min(200, limit))]
  );
  return rows.map((row) => ({
    id: String(row.id),
    share_id: String(row.share_id),
    provider: String(row.provider ?? "oidc"),
    subject: String(row.subject),
    email: String(row.email ?? ""),
    name: String(row.name ?? ""),
    groups: parse_array(row.groups),
    ip: String(row.ip ?? ""),
    user_agent: String(row.user_agent ?? ""),
    created_at: Number(row.created_at ?? 0),
    expires_at: Number(row.expires_at ?? 0),
    revoked_at:
      row.revoked_at === null || row.revoked_at === undefined
        ? null
        : Number(row.revoked_at),
  }));
}

export async function create_app_page(input: {
  appId: string;
  name: string;
  slug?: string;
  type: AppPageType;
  collection?: string | null;
  audience?: AppAudience;
  layout?: Record<string, unknown>;
  settings?: Record<string, unknown>;
  sort?: number;
  createdBy: number | null;
}): Promise<CmsAppPage> {
  const name = input.name.trim();
  const slug = app_slugify(input.slug || name);
  if (!name || !slug) throw new EtHttpError(400, "A page name is required.");
  const type: AppPageType =
    input.type === "detail" ||
    input.type === "form" ||
    input.type === "dashboard" ||
    input.type === "custom" ||
    input.type === "canvas"
      ? input.type
      : "list";
  if (
    (type === "list" || type === "detail" || type === "form") &&
    !input.collection
  ) {
    throw new EtHttpError(400, "Choose a collection for this page.");
  }
  const appRows = await query_rows(`SELECT id FROM cms_apps WHERE id = ? LIMIT 1`, [
    input.appId,
  ]);
  if (!appRows[0]) throw new EtHttpError(404, "App not found.");
  const existing = await query_rows(
    `SELECT id FROM cms_app_pages WHERE app_id = ? AND slug = ? LIMIT 1`,
    [input.appId, slug]
  );
  if (existing[0]) throw new EtHttpError(409, "That page slug is already used.");
  const maxSort = await query_rows<{ maximum: number | null }>(
    `SELECT MAX(sort) AS maximum FROM cms_app_pages WHERE app_id = ?`,
    [input.appId]
  );
  const id = crypto.randomUUID();
  const now = nowSeconds();
  const audience: AppAudience =
    input.audience === "portal" || input.audience === "public"
      ? input.audience
      : "staff";
  const sort =
    input.sort !== undefined && Number.isFinite(input.sort)
      ? Number(input.sort)
      : Number(maxSort[0]?.maximum ?? 0) + 1;
  await execute_statement(
    `INSERT INTO cms_app_pages
       (id, app_id, name, slug, type, collection, audience, layout,
        published_layout, settings, status, revision, sort, created_by,
        created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'draft', 1, ?, ?, ?, ?)`,
    [
      id,
      input.appId,
      name,
      slug,
      type,
      input.collection ?? null,
      audience,
      JSON.stringify(input.layout ?? {}),
      JSON.stringify(input.settings ?? {}),
      sort,
      input.createdBy,
      now,
      now,
    ]
  );
  const page = await get_app_page(input.appId, slug);
  await write_app_page_revision(page, input.createdBy);
  return page;
}

export async function update_app_page(
  pageId: string,
  patch: {
    name?: string;
    audience?: AppAudience;
    type?: AppPageType;
    collection?: string | null;
    status?: "draft" | "published";
    settings?: Record<string, unknown>;
    layout?: Record<string, unknown>;
  }
): Promise<CmsAppPage> {
  const rows = await query_rows(`SELECT * FROM cms_app_pages WHERE id = ?`, [
    pageId,
  ]);
  if (!rows[0]) throw new EtHttpError(404, "App page not found.");
  const page = page_from_row(rows[0]);
  const audience =
    patch.audience === "portal" || patch.audience === "public"
      ? patch.audience
      : patch.audience === "staff"
        ? "staff"
        : page.audience;
  const status = patch.status ?? page.status;
  const layout = patch.layout ?? page.layout;
  const type: AppPageType =
    patch.type === "detail" ||
    patch.type === "form" ||
    patch.type === "dashboard" ||
    patch.type === "custom" ||
    patch.type === "canvas" ||
    patch.type === "list"
      ? patch.type
      : page.type;
  const collection =
    patch.collection === undefined ? page.collection : patch.collection;
  if ((type === "list" || type === "detail" || type === "form") && !collection) {
    throw new EtHttpError(400, "Choose a collection for this page.");
  }
  await execute_statement(
    `UPDATE cms_app_pages
        SET name = ?, type = ?, collection = ?, audience = ?, layout = ?,
            settings = ?, status = ?, published_layout = ?,
            revision = revision + 1, updated_at = ?
      WHERE id = ?`,
    [
      patch.name?.trim() || page.name,
      type,
      collection,
      audience,
      JSON.stringify(layout),
      JSON.stringify(patch.settings ?? page.settings),
      status,
      status === "published" ? JSON.stringify(layout) : page.published_layout ? JSON.stringify(page.published_layout) : null,
      nowSeconds(),
      pageId,
    ]
  );
  const updated = await query_rows(`SELECT * FROM cms_app_pages WHERE id = ?`, [
    pageId,
  ]);
  const nextPage = page_from_row(updated[0]);
  await write_app_page_revision(nextPage);
  return nextPage;
}

export async function set_app_page_status(
  pageId: string,
  status: "draft" | "published"
): Promise<CmsAppPage> {
  const rows = await query_rows(`SELECT * FROM cms_app_pages WHERE id = ?`, [
    pageId,
  ]);
  if (!rows[0]) throw new EtHttpError(404, "App page not found.");
  await execute_statement(
    `UPDATE cms_app_pages
        SET status = ?, published_layout = layout, revision = revision + 1, updated_at = ?
      WHERE id = ?`,
    [status, nowSeconds(), pageId]
  );
  const updated = await query_rows(`SELECT * FROM cms_app_pages WHERE id = ?`, [
    pageId,
  ]);
  const nextPage = page_from_row(updated[0]);
  await write_app_page_revision(nextPage);
  return nextPage;
}

export async function delete_app_page(pageId: string): Promise<void> {
  const pageRows = await query_rows(
    `SELECT app_id FROM cms_app_pages WHERE id = ? LIMIT 1`,
    [pageId]
  );
  if (pageRows[0]) {
    const appId = String(pageRows[0].app_id);
    const accessRows = await query_rows<Row>(
      `SELECT id, page_ids FROM cms_app_role_access WHERE app_id = ?`,
      [appId]
    );
    for (const row of accessRows) {
      const pageIds = parse_array(row.page_ids);
      if (!pageIds.includes(pageId)) continue;
      await execute_statement(
        `UPDATE cms_app_role_access SET page_ids = ?, updated_at = ? WHERE id = ?`,
        [
          JSON.stringify(pageIds.filter((id) => id !== pageId)),
          nowSeconds(),
          row.id,
        ]
      );
    }
  }
  await execute_statement(`DELETE FROM cms_app_menu WHERE page_id = ?`, [pageId]);
  await execute_statement(`DELETE FROM cms_app_queries WHERE page_id = ?`, [
    pageId,
  ]);
  await execute_statement(
    `DELETE FROM cms_app_page_revisions WHERE page_id = ?`,
    [pageId]
  );
  await execute_statement(`DELETE FROM cms_app_shares WHERE page_id = ?`, [
    pageId,
  ]);
  await execute_statement(`DELETE FROM cms_app_pages WHERE id = ?`, [pageId]);
}

export async function list_app_page_revisions(
  pageId: string
): Promise<
  Array<{
    id: string;
    page_id: string;
    revision: number;
    name: string;
    status: string;
    created_at: number;
  }>
> {
  const rows = await query_rows(
    `SELECT id, page_id, revision, name, status, created_at
       FROM cms_app_page_revisions
      WHERE page_id = ?
      ORDER BY revision DESC LIMIT 100`,
    [pageId]
  );
  return rows.map((row) => ({
    id: String(row.id),
    page_id: String(row.page_id),
    revision: Number(row.revision),
    name: String(row.name),
    status: String(row.status),
    created_at: Number(row.created_at ?? 0),
  }));
}

export async function restore_app_page_revision(
  revisionId: string
): Promise<CmsAppPage> {
  const rows = await query_rows(
    `SELECT * FROM cms_app_page_revisions WHERE id = ? LIMIT 1`,
    [revisionId]
  );
  if (!rows[0]) throw new EtHttpError(404, "Page revision not found.");
  const revision = rows[0];
  return await update_app_page(String(revision.page_id), {
    name: String(revision.name ?? ""),
    audience: String(revision.audience ?? "staff") as AppAudience,
    type: String(revision.type ?? "list") as AppPageType,
    collection:
      revision.collection === null || revision.collection === undefined
        ? null
        : String(revision.collection),
    settings: parse_object(revision.settings),
    layout: parse_object(revision.layout),
    status: String(revision.status) === "published" ? "published" : "draft",
  });
}

async function validate_menu_target(input: {
  appId: string;
  pageId?: string | null;
  url?: string | null;
}): Promise<{ page_id: string | null; url: string | null }> {
  const pageId = input.pageId?.trim() || null;
  const url = input.url?.trim() || null;
  if (!pageId && !url) {
    throw new EtHttpError(400, "Choose a page or enter a URL.");
  }
  if (pageId) {
    const page = await query_rows(
      `SELECT id FROM cms_app_pages WHERE id = ? AND app_id = ? LIMIT 1`,
      [pageId, input.appId]
    );
    if (!page[0]) {
      throw new EtHttpError(400, "The selected page was not found in this app.");
    }
    return { page_id: pageId, url: null };
  }
  if (!url || /^\s*(?:javascript|data|vbscript):/i.test(url)) {
    throw new EtHttpError(400, "Enter a valid URL.");
  }
  return { page_id: null, url };
}

export async function create_app_menu_item(input: {
  appId: string;
  label: string;
  pageId?: string | null;
  url?: string | null;
  icon?: string | null;
  roles?: string[];
  sort?: number;
  visible?: boolean;
}): Promise<CmsAppMenuItem> {
  const label = input.label.trim();
  if (!label) throw new EtHttpError(400, "A menu label is required.");
  const appRows = await query_rows(`SELECT id FROM cms_apps WHERE id = ? LIMIT 1`, [
    input.appId,
  ]);
  if (!appRows[0]) throw new EtHttpError(404, "App not found.");
  const target = await validate_menu_target(input);
  const id = crypto.randomUUID();
  const maxSort = await query_rows<{ maximum: number | null }>(
    `SELECT MAX(sort) AS maximum FROM cms_app_menu WHERE app_id = ?`,
    [input.appId]
  );
  const sort =
    input.sort !== undefined && Number.isFinite(input.sort)
      ? Number(input.sort)
      : Number(maxSort[0]?.maximum ?? 0) + 1;
  await execute_statement(
    `INSERT INTO cms_app_menu
       (id, app_id, parent_id, label, icon, page_id, url, sort, roles, visible)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.appId,
      label,
      input.icon ?? null,
      target.page_id,
      target.url,
      sort,
      JSON.stringify(input.roles ?? []),
      input.visible === false ? 0 : 1,
    ]
  );
  const rows = await query_rows(`SELECT * FROM cms_app_menu WHERE id = ?`, [id]);
  return menu_from_row(rows[0]);
}

export async function update_app_menu_item(
  id: string,
  patch: {
    label?: string;
    pageId?: string | null;
    url?: string | null;
    icon?: string | null;
    roles?: string[];
    sort?: number;
    visible?: boolean;
  }
): Promise<CmsAppMenuItem> {
  const rows = await query_rows(`SELECT * FROM cms_app_menu WHERE id = ?`, [id]);
  if (!rows[0]) throw new EtHttpError(404, "Menu item not found.");
  const item = menu_from_row(rows[0]);
  const label = patch.label?.trim() ?? item.label;
  if (!label) throw new EtHttpError(400, "A menu label is required.");
  const target =
    patch.pageId === undefined && patch.url === undefined
      ? { page_id: item.page_id, url: item.url }
      : await validate_menu_target({
          appId: item.app_id,
          pageId: patch.pageId,
          url: patch.url,
        });
  await execute_statement(
    `UPDATE cms_app_menu
        SET label = ?, icon = ?, page_id = ?, url = ?, sort = ?, roles = ?, visible = ?
      WHERE id = ?`,
    [
      label,
      patch.icon === undefined ? item.icon : patch.icon,
      target.page_id,
      target.url,
      patch.sort !== undefined && Number.isFinite(patch.sort)
        ? Number(patch.sort)
        : item.sort,
      JSON.stringify(
        Array.isArray(patch.roles) ? patch.roles : item.roles
      ),
      patch.visible === undefined ? (item.visible ? 1 : 0) : patch.visible ? 1 : 0,
      id,
    ]
  );
  const updated = await query_rows(`SELECT * FROM cms_app_menu WHERE id = ?`, [id]);
  return menu_from_row(updated[0]);
}

export async function delete_app_menu_item(id: string): Promise<void> {
  await execute_statement(`DELETE FROM cms_app_menu WHERE id = ?`, [id]);
}

export async function list_app_access(
  appId: string
): Promise<Array<{ role_id: number; access: string; page_ids: string[] }>> {
  const rows = await query_rows(
    `SELECT role_id, access, page_ids FROM cms_app_role_access WHERE app_id = ?`,
    [appId]
  );
  return rows.map((row) => ({
    role_id: Number(row.role_id),
    access: String(row.access ?? "none"),
    page_ids: parse_array(row.page_ids),
  }));
}

export async function save_app_access(input: {
  appId: string;
  roleId: number;
  access: "none" | "view" | "edit" | "manage";
  pageIds?: string[];
}): Promise<void> {
  const now = nowSeconds();
  const existing = await query_rows(
    `SELECT id FROM cms_app_role_access WHERE app_id = ? AND role_id = ? LIMIT 1`,
    [input.appId, input.roleId]
  );
  if (existing[0]) {
    await execute_statement(
      `UPDATE cms_app_role_access
          SET access = ?, page_ids = ?, updated_at = ?
        WHERE app_id = ? AND role_id = ?`,
      [
        input.access,
        JSON.stringify(input.pageIds ?? []),
        now,
        input.appId,
        input.roleId,
      ]
    );
    return;
  }
  await execute_statement(
    `INSERT INTO cms_app_role_access
       (app_id, role_id, access, page_ids, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.appId,
      input.roleId,
      input.access,
      JSON.stringify(input.pageIds ?? []),
      now,
      now,
    ]
  );
}
