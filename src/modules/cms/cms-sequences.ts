import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import type { CmsField } from "./cms-types";

type SqlClient = IDatabaseAdapter | Db;

function isFacade(client: SqlClient): client is Db {
  return typeof (client as Db).query_bind === "function";
}

function dialect(client: SqlClient): string {
  return isFacade(client) ? activeDbAdapter.dialect : client.dialect;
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
): Promise<{ changes: number; lastInsertRowid: number }> {
  if (isFacade(client)) {
    const result = (await client.query_bind(sql, params)) as {
      affectedRows?: number;
      lastInsertId?: number;
    };
    return {
      changes: Number(result.affectedRows ?? 0),
      lastInsertRowid: Number(result.lastInsertId ?? 0),
    };
  }
  const prepared = prepareQuery(sql, params, client.dialect);
  const result = await client.execute(prepared.sql, prepared.params as unknown[]);
  return {
    changes: result.changes,
    lastInsertRowid: Number(result.lastInsertRowid ?? 0),
  };
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function integer(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

function scope_key(policy: string, now: Date): string {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  switch (policy) {
    case "year":
      return year;
    case "month":
      return `${year}-${month}`;
    case "day":
      return `${year}-${month}-${day}`;
    default:
      return "";
  }
}

function format_prefix(prefix: string, now: Date): string {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  return prefix
    .replaceAll("{YYYY}", year)
    .replaceAll("{YY}", year.slice(-2))
    .replaceAll("{MM}", month)
    .replaceAll("{DD}", day);
}

interface SequenceRow {
  id: number;
  next_value: number;
}

async function ensure_sequence_row(
  collection: string,
  field: string,
  key: string,
  start: number,
  client: SqlClient
): Promise<SequenceRow> {
  const existing = await query_rows<SequenceRow>(
    `SELECT id, next_value FROM cms_sequences
      WHERE "collection" = ? AND "field" = ? AND "scope_key" = ?
      LIMIT 1`,
    [collection, field, key],
    client
  );
  if (existing[0]) return existing[0];

  const insert =
    dialect(client) === "mysql"
      ? `INSERT IGNORE INTO cms_sequences
           ("collection", "field", "scope_key", "next_value", "updated_at")
         VALUES (?, ?, ?, ?, ?)`
      : `INSERT INTO cms_sequences
           ("collection", "field", "scope_key", "next_value", "updated_at")
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT("collection", "field", "scope_key") DO NOTHING`;
  await execute_statement(
    insert,
    [collection, field, key, start, nowSeconds()],
    client
  );

  const rows = await query_rows<SequenceRow>(
    `SELECT id, next_value FROM cms_sequences
      WHERE "collection" = ? AND "field" = ? AND "scope_key" = ?
      LIMIT 1`,
    [collection, field, key],
    client
  );
  if (!rows[0]) {
    throw new Error("The auto-number sequence could not be created.");
  }
  return rows[0];
}

export interface AutoNumberFieldOptions {
  prefix?: string;
  suffix?: string;
  padding?: number;
  start?: number;
  reset?: "none" | "year" | "month" | "day";
}

/**
 * Reserve and format the next value for an auto-number field.
 *
 * The caller should pass the same transaction client used for the record
 * insert. The sequence row is updated before the record is inserted, so a
 * failed insert consumes a number (the normal behavior for invoices and
 * student IDs) but never produces a duplicate.
 */
export async function next_auto_number(
  collectionName: string,
  field: Pick<CmsField, "name" | "options">,
  client: SqlClient = db
): Promise<string> {
  const options = (field.options ?? {}) as AutoNumberFieldOptions;
  const now = new Date();
  const policy = options.reset === "year" || options.reset === "month" || options.reset === "day"
    ? options.reset
    : "none";
  const key = scope_key(policy, now);
  const start = Math.max(1, integer(options.start, 1));
  const padding = Math.max(1, Math.min(12, integer(options.padding, 4)));
  const prefix = format_prefix(text(options.prefix), now);
  const suffix = text(options.suffix);

  const row = await ensure_sequence_row(
    collectionName,
    field.name,
    key,
    start,
    client
  );
  const updated = await execute_statement(
    `UPDATE cms_sequences
        SET next_value = next_value + 1, updated_at = ?
      WHERE id = ?`,
    [nowSeconds(), row.id],
    client
  );
  if (updated.changes === 0) {
    throw new Error("The auto-number sequence could not be advanced.");
  }
  const current = await query_rows<{ next_value: number }>(
    `SELECT next_value FROM cms_sequences WHERE id = ? LIMIT 1`,
    [row.id],
    client
  );
  const value = Number(current[0]?.next_value ?? row.next_value + 1) - 1;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error("The auto-number sequence is exhausted.");
  }
  return `${prefix}${String(value).padStart(padding, "0")}${suffix}`;
}
