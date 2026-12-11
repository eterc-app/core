import crypto from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import type { ParsedSheet } from "./cms-excel";

type SqlClient = IDatabaseAdapter | Db;

export interface StoredImport {
  id: string;
  collection: string;
  filename: string;
  status: string;
  sheets: ParsedSheet[];
  created_by: number | null;
  created_at: number;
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

export async function save_import(input: {
  collection: string;
  filename: string;
  sheets: ParsedSheet[];
  userId: number | null;
}): Promise<string> {
  const id = crypto.randomUUID();
  const payload = JSON.stringify({ sheets: input.sheets });
  if (payload.length > 20 * 1024 * 1024) {
    throw new EtHttpError(
      413,
      "The parsed workbook is too large to stage. Import fewer rows."
    );
  }
  const now = nowSeconds();
  await execute_statement(
    `INSERT INTO cms_imports
       (id, "collection", filename, status, payload, created_by, created_at, updated_at)
     VALUES (?, ?, ?, 'parsed', ?, ?, ?, ?)`,
    [id, input.collection, input.filename, payload, input.userId, now, now]
  );
  return id;
}

export async function load_import(
  id: string,
  userId: number | null,
  isAdmin: boolean
): Promise<StoredImport> {
  const rows = await query_rows(
    `SELECT * FROM cms_imports WHERE id = ? LIMIT 1`,
    [id]
  );
  const row = rows[0];
  if (!row) throw new EtHttpError(404, "The import session was not found.");
  if (
    !isAdmin &&
    Number(row.created_by ?? 0) !== Number(userId ?? 0)
  ) {
    throw new EtHttpError(403, "This import belongs to another user.");
  }
  let sheets: ParsedSheet[] = [];
  try {
    const parsed = JSON.parse(String(row.payload ?? "{}")) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const list = (parsed as Record<string, unknown>).sheets;
      if (Array.isArray(list)) sheets = list as ParsedSheet[];
    }
  } catch {
    throw new EtHttpError(400, "The import session data is invalid.");
  }
  return {
    id: String(row.id),
    collection: String(row.collection),
    filename: String(row.filename ?? ""),
    status: String(row.status ?? "parsed"),
    sheets,
    created_by:
      row.created_by === null || row.created_by === undefined
        ? null
        : Number(row.created_by),
    created_at: Number(row.created_at ?? 0),
  };
}

export async function mark_import(
  id: string,
  status: string
): Promise<void> {
  await execute_statement(
    `UPDATE cms_imports SET status = ?, updated_at = ? WHERE id = ?`,
    [status, nowSeconds(), id]
  );
}

export async function cleanup_old_imports(): Promise<void> {
  await execute_statement(
    `DELETE FROM cms_imports WHERE created_at < ?`,
    [nowSeconds() - 86_400]
  );
}
