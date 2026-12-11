import crypto from "node:crypto";
import QRCode from "qrcode";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import { authorize, row_matches_rule_group, rule_group_to_filter } from "@/modules/cms/cms-access";
import { get_collection, get_record, list_records } from "@/modules/cms/cms-store";
import type { CmsPrincipal } from "@/modules/cms/cms-types";

type SqlClient = IDatabaseAdapter | Db;

export interface CmsPrintFormat {
  id: string;
  name: string;
  slug: string;
  collection: string;
  body: string;
  css: string;
  settings: Record<string, unknown>;
  status: string;
  created_at: number;
  updated_at: number;
}

export interface RenderedPrint {
  format: CmsPrintFormat;
  title: string;
  html: string;
  css: string;
}

const DEFAULT_BODY = `<article class="print-document">
  <header class="print-header">
    <div>
      <p class="print-kicker">{{_collection}}</p>
      <h1>{{_title}}</h1>
    </div>
    <img class="print-qr" src="{{_qr}}" alt="QR code" />
  </header>
  <dl class="print-fields">
    {{_fields}}
  </dl>
  <footer class="print-footer">
    Generated {{_date}} · {{_key}}
  </footer>
</article>`;

const DEFAULT_CSS = `* { box-sizing: border-box; }
body { margin: 0; padding: 32px; font-family: ui-sans-serif, system-ui, sans-serif; color: rgb(17, 17, 17); background: rgb(255, 255, 255); }
.print-document { max-width: 780px; margin: 0 auto; }
.print-header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid rgb(17, 17, 17); padding-bottom: 16px; margin-bottom: 24px; }
.print-kicker { text-transform: uppercase; letter-spacing: 0.12em; font-size: 11px; color: rgb(102, 102, 102); margin: 0 0 6px; }
h1 { margin: 0; font-size: 28px; }
.print-qr { width: 96px; height: 96px; }
.print-fields { display: grid; grid-template-columns: 180px 1fr; gap: 10px 18px; margin: 0; }
.print-fields dt { color: rgb(102, 102, 102); font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; }
.print-fields dd { margin: 0; font-size: 14px; }
.print-section { margin-top: 20px; }
.print-section h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: rgb(102, 102, 102); }
.print-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.print-table th, .print-table td { border-bottom: 1px solid rgb(221, 221, 221); padding: 6px 8px; text-align: left; }
.print-table th:last-child, .print-table td:last-child { text-align: right; }
.print-footer { margin-top: 32px; border-top: 1px solid rgb(221, 221, 221); padding-top: 12px; font-size: 11px; color: rgb(119, 119, 119); }
@media print { body { padding: 0; } .no-print { display: none !important; } }`;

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

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function parse_object(value: unknown): Record<string, unknown> {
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

function format_from_row(row: Row): CmsPrintFormat {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    slug: String(row.slug ?? ""),
    collection: String(row.collection ?? ""),
    body: String(row.body ?? ""),
    css: String(row.css ?? ""),
    settings: parse_object(row.settings),
    status: String(row.status ?? "active"),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

export async function list_print_formats(): Promise<CmsPrintFormat[]> {
  const rows = await query_rows(
    `SELECT * FROM cms_print_formats ORDER BY name ASC`
  );
  return rows.map(format_from_row);
}

export async function get_print_format(id: string): Promise<CmsPrintFormat> {
  const rows = await query_rows(
    `SELECT * FROM cms_print_formats WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!rows[0]) throw new EtHttpError(404, "Print format not found.");
  return format_from_row(rows[0]);
}

export async function get_print_format_by_slug(
  slug: string
): Promise<CmsPrintFormat> {
  const rows = await query_rows(
    `SELECT * FROM cms_print_formats WHERE slug = ? LIMIT 1`,
    [slug]
  );
  if (!rows[0]) throw new EtHttpError(404, "Print format not found.");
  return format_from_row(rows[0]);
}

export async function create_print_format(input: {
  name: string;
  slug?: string;
  collection: string;
  body?: string;
  css?: string;
  settings?: Record<string, unknown>;
  status?: string;
}): Promise<CmsPrintFormat> {
  await get_collection(input.collection);
  const name = input.name.trim();
  if (!name) throw new EtHttpError(400, "A print format name is required.");
  const slug = slugify(input.slug || name);
  if (!slug) throw new EtHttpError(400, "A print format slug is required.");
  const exists = await query_rows(
    `SELECT id FROM cms_print_formats WHERE slug = ? LIMIT 1`,
    [slug]
  );
  if (exists[0]) throw new EtHttpError(409, "That print slug is already used.");
  const id = crypto.randomUUID();
  await execute_statement(
    `INSERT INTO cms_print_formats
      (id, name, slug, collection, body, css, settings, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      name,
      slug,
      input.collection,
      input.body?.trim() || DEFAULT_BODY,
      input.css?.trim() || DEFAULT_CSS,
      JSON.stringify(input.settings ?? {}),
      input.status === "inactive" ? "inactive" : "active",
      now(),
      now(),
    ]
  );
  return await get_print_format(id);
}

export async function update_print_format(
  id: string,
  patch: {
    name?: string;
    slug?: string;
    collection?: string;
    body?: string;
    css?: string;
    settings?: Record<string, unknown>;
    status?: string;
  }
): Promise<CmsPrintFormat> {
  const format = await get_print_format(id);
  const name = patch.name?.trim() || format.name;
  const slug = patch.slug ? slugify(patch.slug) : format.slug;
  if (!slug) throw new EtHttpError(400, "A print format slug is required.");
  const collision = await query_rows(
    `SELECT id FROM cms_print_formats WHERE slug = ? AND id <> ? LIMIT 1`,
    [slug, id]
  );
  if (collision[0]) throw new EtHttpError(409, "That print slug is already used.");
  const collection = patch.collection ?? format.collection;
  await get_collection(collection);
  await execute_statement(
    `UPDATE cms_print_formats
        SET name = ?, slug = ?, collection = ?, body = ?, css = ?, settings = ?,
            status = ?, updated_at = ?
      WHERE id = ?`,
    [
      name,
      slug,
      collection,
      patch.body ?? format.body,
      patch.css ?? format.css,
      JSON.stringify(patch.settings ?? format.settings),
      patch.status === "inactive" ? "inactive" : patch.status === "active" ? "active" : format.status,
      now(),
      id,
    ]
  );
  return await get_print_format(id);
}

export async function delete_print_format(id: string): Promise<void> {
  await execute_statement(`DELETE FROM cms_print_formats WHERE id = ?`, [id]);
}

function escape_html(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function display(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") {
    try {
      return escape_html(JSON.stringify(value));
    } catch {
      return "—";
    }
  }
  return escape_html(value);
}

export async function render_print_document(input: {
  format: CmsPrintFormat;
  collection: string;
  key: string;
  principal: CmsPrincipal;
  publicBaseUrl?: string;
}): Promise<RenderedPrint> {
  if (input.format.status !== "active") {
    throw new EtHttpError(403, "This print format is not active.");
  }
  if (input.format.collection !== input.collection) {
    throw new EtHttpError(400, "This print format belongs to another collection.");
  }
  const collection = await get_collection(input.collection);
  const primaryKey = collection.primary_key;
  const row = await get_record(input.collection, input.key);
  const policy = await authorize(input.principal, input.collection, "read");
  if (
    !(await row_matches_rule_group(
      row,
      policy.filter,
      input.principal,
      input.collection
    ))
  ) {
    throw new EtHttpError(403, "This record is outside your access policy.");
  }
  const allowed = new Set(
    policy.fields.includes("*")
      ? collection.fields.map((field) => field.name)
      : [primaryKey, ...policy.fields]
  );
  const titleTemplate = String(input.format.settings.title ?? "");
  const title =
    (titleTemplate
      ? titleTemplate.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, name: string) =>
          String(row[name] ?? "")
        )
      : `${collection.label || collection.name} ${String(row[primaryKey] ?? "")}`) ||
    input.format.name;
  const printUrl = input.publicBaseUrl
    ? `${input.publicBaseUrl}/print/${input.format.slug}/${input.collection}/${encodeURIComponent(
        input.key
      )}`
    : `print:${input.collection}:${input.key}`;
  const qr = await QRCode.toDataURL(printUrl, { width: 180, margin: 1 });

  const fieldRows = collection.fields
    .filter(
      (field) =>
        allowed.has(field.name) &&
        !field.hidden &&
        field.name !== primaryKey
    )
    .map(
      (field) =>
        `<dt>${escape_html(field.label || field.name)}</dt><dd>${display(
          row[field.name]
        )}</dd>`
    )
    .join("");

  const tokens: Record<string, string> = {
    _title: escape_html(title),
    _collection: escape_html(collection.label || collection.name),
    _key: escape_html(row[primaryKey] ?? input.key),
    _date: escape_html(new Date().toLocaleString()),
    _qr: qr,
    _fields: fieldRows,
  };

  const sectionConfigs = Array.isArray(input.format.settings.sections)
    ? (input.format.settings.sections as Array<Record<string, unknown>>)
    : [];
  for (const section of sectionConfigs) {
    const key = String(section.key ?? "").trim();
    const childCollection = String(section.collection ?? "").trim();
    const foreignKey = String(section.foreign_key ?? section.foreignKey ?? "").trim();
    if (!key || !childCollection || !foreignKey) continue;
    try {
      const childMeta = await get_collection(childCollection);
      const childPolicy = await authorize(
        input.principal,
        childCollection,
        "read"
      );
      const accessFilter = await rule_group_to_filter(
        childPolicy.filter,
        input.principal,
        childCollection
      );
      const childRows = await list_records(childCollection, {
        filter: { [foreignKey]: { _eq: String(input.key) } },
        access_filter: accessFilter,
        limit: Math.max(1, Math.min(1000, Number(section.limit ?? 200) || 200)),
        page: 1,
      });
      const configuredFields = Array.isArray(section.fields)
        ? section.fields.filter((field): field is string => typeof field === "string")
        : [];
      const childFields = configuredFields.length
        ? childMeta.fields.filter((field) => configuredFields.includes(field.name))
        : childMeta.fields.filter(
            (field) => !field.hidden && field.name !== childMeta.primary_key
          );
      const headers = childFields
        .map((field) => `<th>${escape_html(field.label || field.name)}</th>`)
        .join("");
      const body = childRows.rows
        .map(
          (childRow) =>
            `<tr>${childFields
              .map(
                (field) =>
                  `<td>${display(childRow[field.name])}</td>`
              )
              .join("")}</tr>`
        )
        .join("");
      const heading = String(section.title ?? "").trim();
      tokens[`_${key}`] = `<section class="print-section">${
        heading ? `<h2>${escape_html(heading)}</h2>` : ""
      }<table class="print-table"><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table></section>`;
    } catch {
      tokens[`_${key}`] = "";
    }
  }
  for (const [name, value] of Object.entries(row)) {
    if (!allowed.has(name)) continue;
    tokens[name] = display(value);
  }
  let html = input.format.body.replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
    (_, name: string) => tokens[name] ?? ""
  );
  if (!html.includes("{{_fields}}") && !input.format.body.includes("{{ _fields }}")) {
    html = html.replace(
      /<\/article>|<\/main>|<\/body>/i,
      `<dl class="print-fields">${fieldRows}</dl>$&`
    );
  }
  return {
    format: input.format,
    title,
    html,
    css: input.format.css,
  };
}

export const PRINT_DEFAULT_BODY = DEFAULT_BODY;
export const PRINT_DEFAULT_CSS = DEFAULT_CSS;
