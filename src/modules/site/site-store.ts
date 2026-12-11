import crypto from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import { get_collection, get_record, list_records } from "@/modules/cms/cms-store";

type SqlClient = IDatabaseAdapter | Db;

import type { SiteBlock } from "./blocks";
import {
  empty_site_document,
  normalize_site_document,
  serialize_site_document,
  validate_site_document,
  type SiteDocument,
} from "./puck/data";

export {
  SITE_BLOCK_TYPES,
  site_theme_css,
  type SiteBlock,
  type SiteBlockType,
} from "./blocks";

export type { SiteDocument };

export interface SiteTheme {
  primary: string;
  accent: string;
  background: string;
  text: string;
  font: string;
  radius: number;
  container?: string;
  spacing?: string;
  fontScale?: number;
  headingFont?: string;
  bodyFont?: string;
  buttonRadius?: number;
  globalCss?: string;
}

export interface SiteNavigationItem {
  label: string;
  href: string;
}

export interface SiteSeo {
  title: string;
  description: string;
  image: string;
  noindex: boolean;
}

export interface SitePage {
  id: string;
  title: string;
  path: string;
  status: string;
  /** Canonical builder document. May be legacy blocks or a Puck page. */
  document: SiteDocument;
  published_document: SiteDocument | null;
  /** Legacy view for the old editor/renderer; empty for Puck documents. */
  blocks: SiteBlock[];
  published_blocks: SiteBlock[] | null;
  seo: SiteSeo;
  settings: Record<string, unknown>;
  publish_at: number | null;
  published_at: number | null;
  revision: number;
  created_by: number | null;
  created_at: number;
  updated_at: number;
}

export interface SiteSettings {
  site_name: string;
  logo: string;
  theme: SiteTheme;
  navigation: SiteNavigationItem[];
  footer: Record<string, unknown>;
  seo: SiteSeo;
}

const DEFAULT_THEME: SiteTheme = {
  primary: "#111827",
  accent: "#2563eb",
  background: "#ffffff",
  text: "#111827",
  font: "ui-sans-serif, system-ui, sans-serif",
  radius: 14,
  container: "1120px",
  spacing: "1rem",
  fontScale: 1,
  headingFont: "",
  bodyFont: "",
  buttonRadius: 10,
  globalCss: "",
};

const DEFAULT_SEO: SiteSeo = {
  title: "",
  description: "",
  image: "",
  noindex: false,
};

function isFacade(client: SqlClient): client is Db {
  return typeof (client as Db).query_bind === "function";
}

async function query_rows<T = Row>(
  sql: string,
  params: unknown[] = [],
  client: SqlClient = activeDbAdapter
): Promise<T[]> {
  if (isFacade(client)) return (await client.query_bind(sql, params)) as T[];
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

function now(): number {
  return Math.floor(Date.now() / 1000);
}

function parse_object(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value !== "string" || value.trim() === "") return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function normalize_path(value: string): string {
  const trimmed = value.trim();
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withSlash === "/" ? "/" : withSlash.replace(/\/+$/g, "");
}

export function site_slugify(value: string): string {
  return normalize_path(
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9/_-]+/g, "-")
      .replace(/-+/g, "-")
  );
}

function theme_from(value: unknown): SiteTheme {
  const raw = parse_object(value);
  return {
    primary: String(raw.primary ?? DEFAULT_THEME.primary),
    accent: String(raw.accent ?? DEFAULT_THEME.accent),
    background: String(raw.background ?? DEFAULT_THEME.background),
    text: String(raw.text ?? DEFAULT_THEME.text),
    font: String(raw.font ?? DEFAULT_THEME.font),
    radius: Math.max(0, Math.min(40, Number(raw.radius ?? DEFAULT_THEME.radius))),
    container: String(raw.container ?? DEFAULT_THEME.container),
    spacing: String(raw.spacing ?? DEFAULT_THEME.spacing),
    fontScale: Math.max(
      0.75,
      Math.min(1.5, Number(raw.fontScale ?? DEFAULT_THEME.fontScale))
    ),
    headingFont: String(raw.headingFont ?? ""),
    bodyFont: String(raw.bodyFont ?? ""),
    buttonRadius: Math.max(
      0,
      Math.min(40, Number(raw.buttonRadius ?? DEFAULT_THEME.buttonRadius))
    ),
    globalCss: typeof raw.globalCss === "string" ? raw.globalCss : "",
  };
}

function seo_from(value: unknown): SiteSeo {
  const raw = parse_object(value);
  return {
    title: String(raw.title ?? ""),
    description: String(raw.description ?? ""),
    image: String(raw.image ?? ""),
    noindex: raw.noindex === true,
  };
}

function navigation_from(value: unknown): SiteNavigationItem[] {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (entry): entry is Record<string, unknown> =>
        Boolean(entry) && typeof entry === "object"
    )
    .map((entry) => ({
      label: String(entry.label ?? ""),
      href: String(entry.href ?? "/"),
    }))
    .filter((entry) => entry.label !== "");
}

function page_from_row(row: Row): SitePage {
  const document = normalize_site_document(row.blocks);
  const publishedDocument =
    row.published_blocks === null || row.published_blocks === undefined
      ? null
      : normalize_site_document(row.published_blocks);
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    path: String(row.path ?? "/"),
    status: String(row.status ?? "draft"),
    document,
    published_document: publishedDocument,
    blocks: document.engine === "blocks" ? document.blocks : [],
    published_blocks:
      publishedDocument?.engine === "blocks" ? publishedDocument.blocks : null,
    seo: seo_from(row.seo),
    settings: parse_object(row.settings),
    publish_at:
      row.publish_at === null || row.publish_at === undefined
        ? null
        : Number(row.publish_at),
    published_at:
      row.published_at === null || row.published_at === undefined
        ? null
        : Number(row.published_at),
    revision: Number(row.revision ?? 1),
    created_by:
      row.created_by === null || row.created_by === undefined
        ? null
        : Number(row.created_by),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

export async function get_site_settings(): Promise<SiteSettings> {
  const rows = await query_rows(`SELECT * FROM cms_site_settings WHERE id = 1 LIMIT 1`);
  const row = rows[0];
  if (!row) {
    return {
      site_name: "Website",
      logo: "",
      theme: { ...DEFAULT_THEME },
      navigation: [],
      footer: {},
      seo: { ...DEFAULT_SEO },
    };
  }
  return {
    site_name: String(row.site_name ?? "Website"),
    logo: String(row.logo ?? ""),
    theme: theme_from(row.theme),
    navigation: navigation_from(row.navigation),
    footer: parse_object(row.footer),
    seo: seo_from(row.seo),
  };
}

export async function save_site_settings(input: {
  siteName: string;
  logo?: string;
  theme?: Record<string, unknown>;
  navigation?: SiteNavigationItem[];
  footer?: Record<string, unknown>;
  seo?: Record<string, unknown>;
}): Promise<SiteSettings> {
  const existing = await query_rows(`SELECT id FROM cms_site_settings WHERE id = 1`);
  const values = [
    input.siteName.trim() || "Website",
    input.logo ?? "",
    JSON.stringify(input.theme ?? {}),
    JSON.stringify(input.navigation ?? []),
    JSON.stringify(input.footer ?? {}),
    JSON.stringify(input.seo ?? {}),
    now(),
  ];
  if (existing[0]) {
    await execute_statement(
      `UPDATE cms_site_settings
          SET site_name = ?, logo = ?, theme = ?, navigation = ?, footer = ?,
              seo = ?, updated_at = ?
        WHERE id = 1`,
      values
    );
  } else {
    await execute_statement(
      `INSERT INTO cms_site_settings
        (id, site_name, logo, theme, navigation, footer, seo, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?)`,
      values
    );
  }
  return await get_site_settings();
}

export async function list_site_pages(): Promise<SitePage[]> {
  const rows = await query_rows(
    `SELECT * FROM cms_site_pages ORDER BY path ASC, title ASC`
  );
  return rows.map(page_from_row);
}

export async function get_site_page(id: string): Promise<SitePage> {
  const rows = await query_rows(`SELECT * FROM cms_site_pages WHERE id = ? LIMIT 1`, [
    id,
  ]);
  if (!rows[0]) throw new EtHttpError(404, "Website page not found.");
  return page_from_row(rows[0]);
}

export async function get_site_page_by_path(path: string): Promise<SitePage | null> {
  const rows = await query_rows(
    `SELECT * FROM cms_site_pages WHERE path = ? LIMIT 1`,
    [normalize_path(path)]
  );
  return rows[0] ? page_from_row(rows[0]) : null;
}

export async function create_site_page(input: {
  title: string;
  path?: string;
  document?: SiteDocument;
  blocks?: SiteBlock[];
  settings?: Record<string, unknown>;
  seo?: Record<string, unknown>;
  createdBy: number | null;
}): Promise<SitePage> {
  const title = input.title.trim();
  if (!title) throw new EtHttpError(400, "A page title is required.");
  const path = site_slugify(input.path || title);
  if (!path) throw new EtHttpError(400, "A page path is required.");
  const exists = await query_rows(
    `SELECT id FROM cms_site_pages WHERE path = ? LIMIT 1`,
    [path]
  );
  if (exists[0]) throw new EtHttpError(409, "That page path is already used.");
  const document = input.document
    ? normalize_site_document(input.document)
    : input.blocks
      ? normalize_site_document(input.blocks)
      : empty_site_document();
  const issues = validate_site_document(document);
  if (issues.length > 0) throw new EtHttpError(400, issues[0] ?? "Invalid page.");
  const id = crypto.randomUUID();
  await execute_statement(
    `INSERT INTO cms_site_pages
      (id, title, path, status, blocks, published_blocks, seo, settings,
       publish_at, published_at, revision, created_by, created_at, updated_at)
     VALUES (?, ?, ?, 'draft', ?, NULL, ?, ?, NULL, NULL, 1, ?, ?, ?)`,
    [
      id,
      title,
      path,
      JSON.stringify(serialize_site_document(document)),
      JSON.stringify(input.seo ?? {}),
      JSON.stringify(input.settings ?? {}),
      input.createdBy,
      now(),
      now(),
    ]
  );
  return await get_site_page(id);
}

export async function update_site_page(
  id: string,
  patch: {
    title?: string;
    path?: string;
    document?: SiteDocument;
    blocks?: SiteBlock[];
    seo?: Record<string, unknown>;
    settings?: Record<string, unknown>;
    status?: string;
    publishAt?: number | null;
  }
): Promise<SitePage> {
  const page = await get_site_page(id);
  const title = patch.title?.trim() || page.title;
  const path = patch.path ? site_slugify(patch.path) : page.path;
  const collision = await query_rows(
    `SELECT id FROM cms_site_pages WHERE path = ? AND id <> ? LIMIT 1`,
    [path, id]
  );
  if (collision[0]) throw new EtHttpError(409, "That page path is already used.");
  const document = patch.document
    ? normalize_site_document(patch.document)
    : patch.blocks
      ? normalize_site_document(patch.blocks)
      : page.document;
  const issues = validate_site_document(document);
  if (issues.length > 0) throw new EtHttpError(400, issues[0] ?? "Invalid page.");
  await execute_statement(
    `UPDATE cms_site_pages
        SET title = ?, path = ?, blocks = ?, seo = ?, settings = ?,
            status = ?, publish_at = ?, updated_at = ?
      WHERE id = ?`,
    [
      title,
      path,
      JSON.stringify(serialize_site_document(document)),
      JSON.stringify(patch.seo ?? page.seo),
      JSON.stringify(patch.settings ?? page.settings),
      patch.status === "published" || patch.status === "scheduled" || patch.status === "draft"
        ? patch.status
        : page.status,
      patch.publishAt === undefined ? page.publish_at : patch.publishAt,
      now(),
      id,
    ]
  );
  return await get_site_page(id);
}

export async function publish_site_page(input: {
  id: string;
  userId: number | null;
  publishAt?: number | null;
}): Promise<SitePage> {
  const page = await get_site_page(input.id);
  const at = input.publishAt ?? null;
  const status = at !== null && at > now() ? "scheduled" : "published";
  const revision = page.revision + 1;
  const snapshot = JSON.stringify(serialize_site_document(page.document));
  await execute_statement(
    `INSERT INTO cms_site_revisions
      (id, page_id, revision, title, blocks, seo, settings, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      page.id,
      revision,
      page.title,
      snapshot,
      JSON.stringify(page.seo),
      JSON.stringify(page.settings),
      input.userId,
      now(),
    ]
  );
  await execute_statement(
    `UPDATE cms_site_pages
        SET status = ?, published_blocks = ?, publish_at = ?, published_at = ?,
            revision = ?, updated_at = ?
      WHERE id = ?`,
    [status, snapshot, at, status === "published" ? now() : null, revision, now(), page.id]
  );
  return await get_site_page(page.id);
}

export async function unpublish_site_page(id: string): Promise<SitePage> {
  const page = await get_site_page(id);
  await execute_statement(
    `UPDATE cms_site_pages SET status = 'draft', publish_at = NULL, updated_at = ? WHERE id = ?`,
    [now(), page.id]
  );
  return await get_site_page(page.id);
}

export async function delete_site_page(id: string): Promise<void> {
  await execute_statement(`DELETE FROM cms_site_revisions WHERE page_id = ?`, [id]);
  await execute_statement(
    `DELETE FROM cms_site_preview_tokens WHERE page_id = ?`,
    [id]
  );
  await execute_statement(`DELETE FROM cms_site_pages WHERE id = ?`, [id]);
}

function hash_preview_token(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function create_site_preview_token(input: {
  pageId: string;
  userId: number | null;
  expiresInHours?: number;
}): Promise<{ token: string; expires_at: number }> {
  await get_site_page(input.pageId);
  const token = crypto.randomBytes(24).toString("base64url");
  const expires = now() + Math.max(
    1,
    Math.min(24 * 30, input.expiresInHours ?? 72)
  ) * 3600;
  await execute_statement(
    `INSERT INTO cms_site_preview_tokens
      (id, page_id, expires_at, created_by, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [hash_preview_token(token), input.pageId, expires, input.userId, now()]
  );
  return { token, expires_at: expires };
}

export async function load_site_preview_page(
  token: string
): Promise<SitePage | null> {
  if (!token) return null;
  const rows = await query_rows(
    `SELECT * FROM cms_site_preview_tokens
      WHERE id = ? AND revoked_at IS NULL
      LIMIT 1`,
    [hash_preview_token(token)]
  );
  const row = rows[0];
  if (!row) return null;
  if (Number(row.expires_at) <= now()) return null;
  return await get_site_page(String(row.page_id));
}

export async function revoke_site_preview_tokens(pageId: string): Promise<void> {
  await execute_statement(
    `UPDATE cms_site_preview_tokens SET revoked_at = ? WHERE page_id = ? AND revoked_at IS NULL`,
    [now(), pageId]
  );
}

export async function list_site_revisions(
  pageId: string
): Promise<
  Array<{
    id: string;
    page_id: string;
    revision: number;
    title: string;
    created_at: number;
  }>
> {
  const rows = await query_rows(
    `SELECT id, page_id, revision, title, created_at FROM cms_site_revisions
      WHERE page_id = ? ORDER BY revision DESC LIMIT 100`,
    [pageId]
  );
  return rows.map((row) => ({
    id: String(row.id),
    page_id: String(row.page_id),
    revision: Number(row.revision),
    title: String(row.title),
    created_at: Number(row.created_at ?? 0),
  }));
}

export async function restore_site_revision(
  revisionId: string,
  userId: number | null
): Promise<SitePage> {
  const rows = await query_rows(
    `SELECT * FROM cms_site_revisions WHERE id = ? LIMIT 1`,
    [revisionId]
  );
  if (!rows[0]) throw new EtHttpError(404, "Revision not found.");
  const revision = rows[0];
  const page = await get_site_page(String(revision.page_id));
  return await update_site_page(page.id, {
    title: String(revision.title ?? page.title),
    document: normalize_site_document(revision.blocks),
    seo: parse_object(revision.seo),
    settings: parse_object(revision.settings),
  });
}

export async function load_site_collection_records(
  page: SitePage,
  limit = 20
): Promise<Array<Record<string, unknown>>> {
  const collectionName = String(page.settings.dynamic_collection ?? "").trim();
  if (!collectionName) return [];
  const collection = await get_collection(collectionName);
  const configured = Array.isArray(page.settings.public_fields)
    ? page.settings.public_fields.filter(
        (field): field is string => typeof field === "string"
      )
    : [];
  const allowed = new Set(
    configured.length > 0
      ? configured
      : collection.fields
          .filter((field) => !field.hidden)
          .slice(0, 8)
          .map((field) => field.name)
  );
  allowed.add(collection.primary_key);
  const filter = parse_object(page.settings.public_filter);
  const result = await list_records(collectionName, {
    page: 1,
    limit: Math.max(1, Math.min(100, Number(page.settings.limit) || limit)),
    filter: Object.keys(filter).length > 0 ? filter : undefined,
  });
  return result.rows.map((row) =>
    Object.fromEntries(
      [...allowed]
        .filter((field) => collection.fields.some((entry) => entry.name === field))
        .map((field) => [field, row[field] ?? null])
    )
  );
}

export async function load_site_collection_record(
  page: SitePage,
  key: string
): Promise<Record<string, unknown> | null> {
  const collectionName = String(page.settings.dynamic_collection ?? "").trim();
  if (!collectionName) return null;
  const collection = await get_collection(collectionName);
  const configured = Array.isArray(page.settings.public_fields)
    ? page.settings.public_fields.filter(
        (field): field is string => typeof field === "string"
      )
    : [];
  const allowed = new Set(
    configured.length > 0
      ? configured
      : collection.fields
          .filter((field) => !field.hidden)
          .slice(0, 12)
          .map((field) => field.name)
  );
  allowed.add(collection.primary_key);
  const filter = parse_object(page.settings.public_filter);
  const combined =
    Object.keys(filter).length > 0
      ? {
          _and: [
            { [collection.primary_key]: { _eq: key } },
            filter,
          ],
        }
      : { [collection.primary_key]: { _eq: key } };
  const result = await list_records(collectionName, {
    page: 1,
    limit: 1,
    filter: combined,
  });
  const row = result.rows[0];
  if (!row) return null;
  return Object.fromEntries(
    [...allowed]
      .filter((field) => collection.fields.some((entry) => entry.name === field))
      .map((field) => [field, row[field] ?? null])
  );
}

export async function load_site_dynamic_detail(path: string): Promise<{
  page: SitePage;
  record: Record<string, unknown>;
} | null> {
  const segments = path.split("/").filter(Boolean);
  if (segments.length < 2) return null;
  for (let index = segments.length - 1; index >= 1; index -= 1) {
    const base = `/${segments.slice(0, index).join("/")}`;
    const key = segments[index] ?? "";
    const page = await load_published_site_page(base);
    if (!page || page.settings.dynamic_mode !== "detail") continue;
    const record = await load_site_collection_record(page, key);
    if (record) return { page, record };
  }
  return null;
}

export async function load_published_site_page(
  path: string,
  options: { preview?: boolean } = {}
): Promise<SitePage | null> {  const page = await get_site_page_by_path(path);
  if (!page) return null;
  if (options.preview) return page;
  if (page.status === "published") {
    const document = page.published_document ?? page.document;
    return {
      ...page,
      document,
      blocks: document.engine === "blocks" ? document.blocks : [],
    };
  }
  if (
    page.status === "scheduled" &&
    page.publish_at !== null &&
    page.publish_at <= now()
  ) {
    await execute_statement(
      `UPDATE cms_site_pages SET status = 'published', published_at = ?, updated_at = ? WHERE id = ?`,
      [now(), now(), page.id]
    );
    const document = page.published_document ?? page.document;
    return {
      ...page,
      status: "published",
      document,
      published_document: document,
      blocks: document.engine === "blocks" ? document.blocks : [],
    };
  }
  return null;
}

export async function publish_due_site_pages(): Promise<number> {
  const due = await query_rows<{ id: string }>(
    `SELECT id FROM cms_site_pages
      WHERE status = 'scheduled' AND publish_at IS NOT NULL AND publish_at <= ?`,
    [now()]
  );
  for (const row of due) {
    await execute_statement(
      `UPDATE cms_site_pages
          SET status = 'published', published_at = ?, updated_at = ?
        WHERE id = ?`,
      [now(), now(), String(row.id)]
    );
  }
  return due.length;
}


