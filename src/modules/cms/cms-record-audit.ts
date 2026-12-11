import crypto from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import { quote_identifier } from "./cms-schema";

type SqlClient = IDatabaseAdapter | Db;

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

function serialize(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  try {
    const text = JSON.stringify(value);
    return text.length > 262_144 ? `${text.slice(0, 262_144)}…` : text;
  } catch {
    return null;
  }
}

export interface RecordRevisionInput {
  collection: string;
  recordKey: string | number;
  action: "create" | "update" | "delete" | "restore";
  before?: unknown;
  after?: unknown;
  actorUserId?: number | null;
}

/** Best-effort audit write; never breaks the caller's record transaction. */
export async function write_record_revision(
  input: RecordRevisionInput,
  client: SqlClient = db
): Promise<void> {
  try {
    await execute_statement(
      `INSERT INTO cms_revisions
         (id, "collection", record_key, action, "before", "after", actor_user_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        input.collection,
        String(input.recordKey),
        input.action,
        serialize(input.before),
        serialize(input.after),
        input.actorUserId ?? null,
        nowSeconds(),
      ],
      client
    );
  } catch (error) {
    console.error("[cms] record revision write failed", error);
  }
}

export interface RecycleBinInput {
  collection: string;
  recordKey: string | number;
  row: Record<string, unknown>;
  actorUserId?: number | null;
}

/** Best-effort recycle-bin write; the row is still deleted if this fails. */
export async function write_recycle_bin(
  input: RecycleBinInput,
  client: SqlClient = db
): Promise<void> {
  try {
    await execute_statement(
      `INSERT INTO cms_recycle_bin
         (id, "collection", record_key, row_data, deleted_by, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        input.collection,
        String(input.recordKey),
        serialize(input.row) ?? "{}",
        input.actorUserId ?? null,
        nowSeconds(),
      ],
      client
    );
  } catch (error) {
    console.error("[cms] recycle bin write failed", error);
  }
}

export interface RecordRevision {
  id: string;
  collection: string;
  record_key: string;
  action: string;
  before: unknown;
  after: unknown;
  actor_user_id: number | null;
  created_at: number;
}

export interface RecycleBinEntry {
  id: string;
  collection: string;
  record_key: string;
  row_data: Record<string, unknown>;
  deleted_by: number | null;
  deleted_at: number;
}

/** Read deleted records, newest first. */
export async function list_recycle_bin(
  limit = 100,
  collection?: string,
  client: SqlClient = db
): Promise<RecycleBinEntry[]> {
  const rows = await query_rows(
    `SELECT id, "collection", record_key, row_data, deleted_by, deleted_at
       FROM cms_recycle_bin
      WHERE (? = '' OR "collection" = ?)
        AND restored_at IS NULL
      ORDER BY deleted_at DESC
      LIMIT ?`,
    [collection ?? "", collection ?? "", Math.max(1, Math.min(500, limit))],
    client
  );
  return rows.map((row) => {
    let data: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(String(row.row_data ?? "{}")) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      data = {};
    }
    return {
      id: String(row.id),
      collection: String(row.collection),
      record_key: String(row.record_key),
      row_data: data,
      deleted_by:
        row.deleted_by === null || row.deleted_by === undefined
          ? null
          : Number(row.deleted_by),
      deleted_at: Number(row.deleted_at ?? 0),
    };
  });
}

/** Restore one deleted row. Throws when the primary key now exists. */
export async function restore_recycle_bin(
  id: string,
  actorUserId: number | null = null,
  client: SqlClient = db
): Promise<{ collection: string; record_key: string }> {
  const rows = await query_rows(
    `SELECT id, "collection", record_key, row_data
       FROM cms_recycle_bin
      WHERE id = ? AND restored_at IS NULL
      LIMIT 1`,
    [id],
    client
  );
  const entry = rows[0];
  if (!entry) throw new EtHttpError(404, "The deleted record was not found.");

  const collection = String(entry.collection);
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(collection)) {
    throw new EtHttpError(400, "The deleted record has an invalid collection.");
  }
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(String(entry.row_data ?? "{}")) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("invalid row");
    }
    data = parsed as Record<string, unknown>;
  } catch {
    throw new EtHttpError(400, "The deleted record data is invalid.");
  }

  const fieldRows = await query_rows<{ name: string }>(
    `SELECT f.name
       FROM cms_fields f
       JOIN cms_collections c ON c.id = f.collection_id
      WHERE c.name = ? AND f.type <> 'alias'`,
    [collection],
    client
  );
  const allowed = new Set(fieldRows.map((field) => String(field.name)));
  const columns = Object.keys(data).filter(
    (key) =>
      /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key) &&
      (allowed.size === 0 || allowed.has(key))
  );
  if (columns.length === 0) {
    throw new EtHttpError(400, "The deleted record has no restorable values.");
  }

  try {
    await execute_statement(
      `INSERT INTO ${quote_identifier(collection)}
         (${columns.map(quote_identifier).join(", ")})
       VALUES (${columns.map(() => "?").join(", ")})`,
      columns.map((column) => data[column]),
      client
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/UNIQUE constraint failed/i.test(message)) {
      throw new EtHttpError(
        409,
        "A record with the same primary key already exists. Rename or delete it before restoring."
      );
    }
    throw error;
  }

  await execute_statement(
    `UPDATE cms_recycle_bin
        SET restored_at = ?, restored_by = ?
      WHERE id = ?`,
    [nowSeconds(), actorUserId ?? null, id],
    client
  );
  await write_record_revision(
    {
      collection,
      recordKey: String(entry.record_key),
      action: "restore",
      after: data,
      actorUserId,
    },
    client
  );
  return { collection, record_key: String(entry.record_key) };
}

/** Permanently remove a recycle-bin entry. */
export async function delete_recycle_bin_entry(
  id: string,
  client: SqlClient = db
): Promise<void> {
  await execute_statement(
    `DELETE FROM cms_recycle_bin WHERE id = ?`,
    [id],
    client
  );
}

/** Read a record's revision timeline, newest first. */
export async function list_record_revisions(
  collection: string,
  recordKey: string | number,
  limit = 50,
  client: SqlClient = db
): Promise<RecordRevision[]> {
  const rows = await query_rows(
    `SELECT id, "collection", record_key, action, "before", "after", actor_user_id, created_at
       FROM cms_revisions
      WHERE "collection" = ? AND record_key = ?
      ORDER BY created_at DESC
      LIMIT ?`,
    [collection, String(recordKey), Math.max(1, Math.min(200, limit))],
    client
  );
  return rows.map((row) => ({
    id: String(row.id),
    collection: String(row.collection),
    record_key: String(row.record_key),
    action: String(row.action),
    before: row.before ? JSON.parse(String(row.before)) as unknown : null,
    after: row.after ? JSON.parse(String(row.after)) as unknown : null,
    actor_user_id:
      row.actor_user_id === null || row.actor_user_id === undefined
        ? null
        : Number(row.actor_user_id),
    created_at: Number(row.created_at ?? 0),
  }));
}
