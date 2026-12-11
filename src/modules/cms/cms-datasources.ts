import crypto from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { get_context, has_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import { write_audit_event } from "@/modules/cms/cms-audit-event";

type SqlClient = IDatabaseAdapter | Db;

export interface AppDatasource {
  id: string;
  app_id: string;
  name: string;
  kind: "http";
  base_url: string;
  allowed_hosts: string[];
  created_by: number | null;
  created_at: number;
  updated_at: number;
}

export interface AppDatasourceSecretVersion {
  id: string;
  datasource_id: string;
  version: number;
  fingerprint: string;
  created_by: number | null;
  created_at: number;
  retired_at: number | null;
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

function secret_key(secret?: string): Buffer {
  const value =
    secret ??
    process.env.ET_SECRET ??
    process.env.ET_APP_SECRET ??
    "eterc-local-datasource-secret";
  return crypto.createHash("sha256").update(value).digest();
}

function previous_secret_keys(): string[] {
  return (process.env.ET_SECRET_PREVIOUS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function decrypt_with_key(value: string, key: Buffer): Record<string, string> | null {
  if (!value) return {};
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  try {
    const iv = Buffer.from(parts[1]!, "base64url");
    const tag = Buffer.from(parts[2]!, "base64url");
    const data = Buffer.from(parts[3]!, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decoded = Buffer.concat([
      decipher.update(data),
      decipher.final(),
    ]).toString("utf8");
    const parsed: unknown = JSON.parse(decoded);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).map(([key, entry]) => [
        key,
        String(entry),
      ])
    );
  } catch {
    return null;
  }
}

export function decrypt_headers_with_status(value: string): {
  headers: Record<string, string>;
  key: "current" | "previous" | "none";
} {
  const current = decrypt_with_key(value, secret_key());
  if (current !== null) return { headers: current, key: "current" };
  for (const previous of previous_secret_keys()) {
    const decoded = decrypt_with_key(value, secret_key(previous));
    if (decoded !== null) return { headers: decoded, key: "previous" };
  }
  return { headers: {}, key: "none" };
}

export function encrypt_headers(
  headers: Record<string, string>
): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", secret_key(), iv);
  const encoded = JSON.stringify(headers);
  const encrypted = Buffer.concat([
    cipher.update(encoded, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decrypt_headers(value: string): Record<string, string> {
  return decrypt_headers_with_status(value).headers;
}

function datasource_from_row(row: Row): AppDatasource {
  return {
    id: String(row.id),
    app_id: String(row.app_id),
    name: String(row.name ?? ""),
    kind: "http",
    base_url: String(row.base_url ?? ""),
    allowed_hosts: parse_array(row.allowed_hosts),
    created_by:
      row.created_by === null || row.created_by === undefined
        ? null
        : Number(row.created_by),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

export async function list_app_datasources(
  appId: string
): Promise<AppDatasource[]> {
  const rows = await query_rows(
    `SELECT id, app_id, name, kind, base_url, allowed_hosts, created_by,
            created_at, updated_at
       FROM cms_app_datasources WHERE app_id = ? ORDER BY name ASC`,
    [appId]
  );
  return rows.map(datasource_from_row);
}

export async function get_app_datasource(
  id: string
): Promise<AppDatasource> {
  const rows = await query_rows(
    `SELECT id, app_id, name, kind, base_url, allowed_hosts, created_by,
            created_at, updated_at
       FROM cms_app_datasources WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!rows[0]) throw new EtHttpError(404, "Datasource not found.");
  return datasource_from_row(rows[0]);
}

function headers_fingerprint(headers: Record<string, string>): string {
  const canonical = JSON.stringify(
    Object.keys(headers)
      .sort()
      .map((key) => [key, headers[key]])
  );
  return crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 16);
}

async function write_secret_version(input: {
  datasourceId: string;
  headers: Record<string, string>;
  createdBy: number | null;
}): Promise<number> {
  const rows = await query_rows<{ version: number | string }>(
    `SELECT COALESCE(MAX(version), 0) AS version
       FROM cms_app_datasource_secrets WHERE datasource_id = ?`,
    [input.datasourceId]
  );
  const version = Number(rows[0]?.version ?? 0) + 1;
  const now = nowSeconds();
  await execute_statement(
    `UPDATE cms_app_datasource_secrets
        SET retired_at = ?
      WHERE datasource_id = ? AND retired_at IS NULL`,
    [now, input.datasourceId]
  );
  await execute_statement(
    `INSERT INTO cms_app_datasource_secrets
       (id, datasource_id, version, headers, fingerprint, created_by,
        created_at, retired_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
    [
      crypto.randomUUID(),
      input.datasourceId,
      version,
      encrypt_headers(input.headers),
      headers_fingerprint(input.headers),
      input.createdBy,
      now,
    ]
  );
  await execute_statement(
    `UPDATE cms_app_datasources SET headers = ?, updated_at = ? WHERE id = ?`,
    [encrypt_headers(input.headers), now, input.datasourceId]
  );
  const retention = Math.max(
    1,
    Math.min(100, Number(process.env.DATASOURCE_SECRET_RETENTION ?? 20) || 20)
  );
  if (version > retention) {
    await execute_statement(
      `DELETE FROM cms_app_datasource_secrets
        WHERE datasource_id = ? AND retired_at IS NOT NULL AND version <= ?`,
      [input.datasourceId, version - retention]
    );
  }
  return version;
}

export async function list_app_datasource_secrets(
  datasourceId: string
): Promise<AppDatasourceSecretVersion[]> {
  const rows = await query_rows(
    `SELECT id, datasource_id, version, fingerprint, created_by, created_at,
            retired_at
       FROM cms_app_datasource_secrets
      WHERE datasource_id = ?
      ORDER BY version DESC`,
    [datasourceId]
  );
  return rows.map((row) => ({
    id: String(row.id),
    datasource_id: String(row.datasource_id),
    version: Number(row.version ?? 0),
    fingerprint: String(row.fingerprint ?? ""),
    created_by:
      row.created_by === null || row.created_by === undefined
        ? null
        : Number(row.created_by),
    created_at: Number(row.created_at ?? 0),
    retired_at:
      row.retired_at === null || row.retired_at === undefined
        ? null
        : Number(row.retired_at),
  }));
}

export async function reencrypt_app_datasource_secrets(
  createdBy: number | null = null
): Promise<{
  datasources: number;
  versions: number;
  reencrypted: number;
  failed: number;
}> {
  const datasources = await query_rows<{ id: string }>(
    `SELECT id FROM cms_app_datasources`
  );
  let versions = 0;
  let reencrypted = 0;
  let failed = 0;
  for (const datasource of datasources) {
    const rows = await query_rows<{
      id: string;
      headers: string;
      version: number;
      retired_at: number | null;
    }>(
      `SELECT id, headers, version, retired_at
         FROM cms_app_datasource_secrets
        WHERE datasource_id = ? ORDER BY version DESC`,
      [datasource.id]
    );
    let active: Record<string, string> | null = null;
    for (const row of rows) {
      versions += 1;
      const decoded = decrypt_headers_with_status(String(row.headers ?? ""));
      if (decoded.key === "none") {
        failed += 1;
        continue;
      }
      if (row.retired_at === null || row.retired_at === undefined) {
        active = decoded.headers;
      }
      if (decoded.key === "current") continue;
      await execute_statement(
        `UPDATE cms_app_datasource_secrets SET headers = ? WHERE id = ?`,
        [encrypt_headers(decoded.headers), row.id]
      );
      reencrypted += 1;
    }
    if (active === null) {
      const latest = rows[0];
      if (latest) {
        const decoded = decrypt_headers_with_status(String(latest.headers ?? ""));
        if (decoded.key !== "none") active = decoded.headers;
      }
    }
    if (active !== null) {
      await execute_statement(
        `UPDATE cms_app_datasources SET headers = ?, updated_at = ? WHERE id = ?`,
        [encrypt_headers(active), nowSeconds(), datasource.id]
      );
    }
  }
  await write_audit_event({
    actorKind: "user",
    actorId: createdBy,
    action: "datasource.secret_reencrypt",
    subject: "all",
    detail: `${reencrypted} reencrypted, ${failed} failed`,
    ip: has_context() ? get_context().headers.get("x-forwarded-for") : null,
  });
  return {
    datasources: datasources.length,
    versions,
    reencrypted,
    failed,
  };
}

export async function rotate_app_datasource_secret(
  id: string,
  headers: Record<string, string>,
  createdBy: number | null
): Promise<AppDatasource> {
  const current = await get_app_datasource(id);
  const version = await write_secret_version({
    datasourceId: current.id,
    headers,
    createdBy,
  });
  await write_audit_event({
    actorKind: "user",
    actorId: createdBy,
    action: "datasource.secret_rotate",
    subject: current.id,
    detail: `Version ${version}`,
    ip: has_context() ? get_context().headers.get("x-forwarded-for") : null,
  });
  return await get_app_datasource(id);
}

export async function restore_app_datasource_secret(
  datasourceId: string,
  versionId: string,
  createdBy: number | null
): Promise<AppDatasource> {
  const current = await get_app_datasource(datasourceId);
  const rows = await query_rows<{ version: number | string; headers: string }>(
    `SELECT version, headers FROM cms_app_datasource_secrets
      WHERE id = ? AND datasource_id = ? LIMIT 1`,
    [versionId, datasourceId]
  );
  if (!rows[0]) throw new EtHttpError(404, "Secret version not found.");
  const headers = decrypt_headers(String(rows[0].headers ?? ""));
  const version = await write_secret_version({
    datasourceId,
    headers,
    createdBy,
  });
  await write_audit_event({
    actorKind: "user",
    actorId: createdBy,
    action: "datasource.secret_restore",
    subject: current.id,
    detail: `From v${String(rows[0].version)} to v${version}`,
    ip: has_context() ? get_context().headers.get("x-forwarded-for") : null,
  });
  return await get_app_datasource(datasourceId);
}

export async function create_app_datasource(input: {
  appId: string;
  name: string;
  baseUrl: string;
  allowedHosts: string[];
  headers: Record<string, string>;
  createdBy: number | null;
}): Promise<AppDatasource> {
  const name = input.name.trim();
  if (!name) throw new EtHttpError(400, "A datasource name is required.");
  const baseUrl = input.baseUrl.trim();
  if (!is_valid_base_url(baseUrl)) {
    throw new EtHttpError(400, "Enter a relative path or an http(s) URL.");
  }
  const id = crypto.randomUUID();
  const now = nowSeconds();
  await execute_statement(
    `INSERT INTO cms_app_datasources
       (id, app_id, name, kind, base_url, allowed_hosts, headers, created_by,
        created_at, updated_at)
     VALUES (?, ?, ?, 'http', ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.appId,
      name,
      baseUrl,
      JSON.stringify(input.allowedHosts),
      encrypt_headers(input.headers),
      input.createdBy,
      now,
      now,
    ]
  );
  await write_secret_version({
    datasourceId: id,
    headers: input.headers,
    createdBy: input.createdBy,
  });
  await write_audit_event({
    actorKind: "user",
    actorId: input.createdBy,
    action: "datasource.create",
    subject: id,
    detail: name,
    ip: has_context() ? get_context().headers.get("x-forwarded-for") : null,
  });
  return await get_app_datasource(id);
}

export async function update_app_datasource(
  id: string,
  patch: {
    name?: string;
    baseUrl?: string;
    allowedHosts?: string[];
    headers?: Record<string, string>;
  },
  updatedBy: number | null = null
): Promise<AppDatasource> {
  const current = await get_app_datasource(id);
  const name = patch.name?.trim() || current.name;
  const baseUrl = patch.baseUrl?.trim() || current.base_url;
  if (!is_valid_base_url(baseUrl)) {
    throw new EtHttpError(400, "Enter a relative path or an http(s) URL.");
  }
  if (patch.headers === undefined) {
    await execute_statement(
      `UPDATE cms_app_datasources
          SET name = ?, base_url = ?, allowed_hosts = ?, updated_at = ?
        WHERE id = ?`,
      [
        name,
        baseUrl,
        JSON.stringify(patch.allowedHosts ?? current.allowed_hosts),
        nowSeconds(),
        id,
      ]
    );
  } else {
    await execute_statement(
      `UPDATE cms_app_datasources
          SET name = ?, base_url = ?, allowed_hosts = ?, updated_at = ?
        WHERE id = ?`,
      [
        name,
        baseUrl,
        JSON.stringify(patch.allowedHosts ?? current.allowed_hosts),
        nowSeconds(),
        id,
      ]
    );
    await write_secret_version({
      datasourceId: id,
      headers: patch.headers,
      createdBy: updatedBy,
    });
  }
  await write_audit_event({
    actorKind: "user",
    actorId: updatedBy,
    action: "datasource.update",
    subject: id,
    detail: name,
    ip: has_context() ? get_context().headers.get("x-forwarded-for") : null,
  });
  return await get_app_datasource(id);
}

export async function delete_app_datasource(
  id: string,
  deletedBy: number | null = null
): Promise<void> {
  await execute_statement(
    `DELETE FROM cms_app_datasource_secrets WHERE datasource_id = ?`,
    [id]
  );
  await execute_statement(`DELETE FROM cms_app_datasources WHERE id = ?`, [id]);
  await write_audit_event({
    actorKind: "user",
    actorId: deletedBy,
    action: "datasource.delete",
    subject: id,
    ip: has_context() ? get_context().headers.get("x-forwarded-for") : null,
  });
}

function is_valid_base_url(value: string): boolean {
  if (!value) return false;
  if (value.startsWith("/")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function is_private_host(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host === "0.0.0.0" || host === "::1" || host === "[::1]") return true;
  if (/^127\./.test(host)) return true;
  if (/^10\./.test(host)) return true;
  if (/^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (/^169\.254\./.test(host)) return true;
  return false;
}

function host_matches(hostname: string, pattern: string): boolean {
  const host = hostname.toLowerCase();
  const rule = pattern.trim().toLowerCase();
  if (!rule) return false;
  if (rule.startsWith("*.")) {
    return host.endsWith(rule.slice(1));
  }
  return host === rule;
}

export function assert_datasource_url(
  datasource: AppDatasource,
  url: URL
): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new EtHttpError(400, "Only http and https URLs are allowed.");
  }
  const relativeBase = datasource.base_url.startsWith("/");
  if (relativeBase) {
    const origin = datasource_origin();
    if (origin && url.origin !== origin) {
      throw new EtHttpError(
        400,
        "Relative datasource URLs must stay on this origin."
      );
    }
    return;
  }
  const explicitHost = datasource.allowed_hosts.some((pattern) =>
    host_matches(url.hostname, pattern)
  );
  if (!explicitHost && is_private_host(url.hostname)) {
    throw new EtHttpError(
      400,
      "Private and local network hosts are blocked for external datasources."
    );
  }
  if (
    datasource.allowed_hosts.length > 0 &&
    !explicitHost
  ) {
    throw new EtHttpError(400, "This host is not in the datasource allowlist.");
  }
  if (!datasource.base_url.startsWith("/")) {
    const base = new URL(datasource.base_url);
    const basePath = base.pathname.replace(/\/+$/, "");
    if (
      base.origin !== url.origin ||
      (basePath &&
        !(url.pathname === basePath || url.pathname.startsWith(`${basePath}/`)))
    ) {
      throw new EtHttpError(
        400,
        "This URL is outside the datasource base URL."
      );
    }
  }
}

export function assert_public_http_url(value: string): void {
  const url = new URL(value);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new EtHttpError(400, "Only http and https URLs are allowed.");
  }
  if (is_private_host(url.hostname)) {
    throw new EtHttpError(
      400,
      "Private and local network hosts are blocked for HTTP queries. Use a datasource to allow them."
    );
  }
}

export function datasource_origin(): string {
  if (!has_context()) return "";
  try {
    return new URL(get_context().url).origin;
  } catch {
    return "";
  }
}

export function resolve_datasource_url(
  datasource: AppDatasource,
  path: string
): string {
  const value = path.trim();
  if (/^https?:\/\//i.test(value)) {
    const url = new URL(value);
    assert_datasource_url(datasource, url);
    return url.toString();
  }
  const base = datasource.base_url.trim();
  if (!base) throw new EtHttpError(400, "This datasource has no base URL.");
  if (base.startsWith("/")) {
    const origin = datasource_origin();
    if (!origin) {
      throw new EtHttpError(400, "Relative datasource URLs need a request origin.");
    }
    const url = new URL(`${origin}${base.replace(/\/+$/, "")}/${value.replace(/^\/+/, "")}`);
    assert_datasource_url(datasource, url);
    return url.toString();
  }
  const url = new URL(
    value
      ? `${base.replace(/\/+$/, "")}/${value.replace(/^\/+/, "")}`
      : base
  );
  assert_datasource_url(datasource, url);
  return url.toString();
}

export async function datasource_headers(
  datasource: AppDatasource
): Promise<Record<string, string>> {
  const rows = await query_rows<{ headers: string }>(
    `SELECT headers FROM cms_app_datasources WHERE id = ? LIMIT 1`,
    [datasource.id]
  );
  return decrypt_headers(String(rows[0]?.headers ?? ""));
}
