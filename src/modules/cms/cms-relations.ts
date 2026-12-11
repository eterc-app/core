import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import { is_safe_identifier, quote_identifier } from "./cms-schema";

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
): Promise<{ changes: number }> {
  if (isFacade(client)) {
    const result = (await client.query_bind(sql, params)) as {
      affectedRows?: number;
    };
    return { changes: Number(result.affectedRows ?? 0) };
  }
  const prepared = prepareQuery(sql, params, client.dialect);
  const result = await client.execute(prepared.sql, prepared.params as unknown[]);
  return { changes: result.changes };
}

function parse_options(value: unknown): Record<string, unknown> {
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

function option(
  options: Record<string, unknown>,
  ...keys: string[]
): string {
  for (const key of keys) {
    const value = options[key];
    if (typeof value === "string" && value !== "") return value;
  }
  return "";
}

export function junction_table_name(
  sourceCollection: string,
  fieldName: string
): string {
  const name = `cms_rel_${sourceCollection}_${fieldName}`;
  if (name.length <= 60) return name;
  return `${name.slice(0, 52)}_${Math.abs(
    [...name].reduce((hash, character) => hash * 31 + character.charCodeAt(0), 7)
  ).toString(36)}`;
}

export async function ensure_junction_table(
  sourceCollection: string,
  fieldName: string,
  client: SqlClient = activeDbAdapter
): Promise<string> {
  if (!is_safe_identifier(sourceCollection) || !is_safe_identifier(fieldName)) {
    throw new EtHttpError(400, "Invalid junction relation name.");
  }
  const table = junction_table_name(sourceCollection, fieldName);
  await execute_statement(
    `CREATE TABLE IF NOT EXISTS ${quote_identifier(table)} (
       "source_id" TEXT NOT NULL,
       "target_id" TEXT NOT NULL,
       "sort" INTEGER NOT NULL DEFAULT 0,
       UNIQUE("source_id", "target_id")
     )`,
    [],
    client
  );
  await execute_statement(
    `CREATE INDEX IF NOT EXISTS ${quote_identifier(`idx_${table}_source`)}
       ON ${quote_identifier(table)}("source_id", "sort")`,
    [],
    client
  );
  await execute_statement(
    `CREATE INDEX IF NOT EXISTS ${quote_identifier(`idx_${table}_target`)}
       ON ${quote_identifier(table)}("target_id")`,
    [],
    client
  );
  return table;
}

export async function drop_junction_table(
  sourceCollection: string,
  fieldName: string,
  client: SqlClient = activeDbAdapter
): Promise<void> {
  if (!is_safe_identifier(sourceCollection) || !is_safe_identifier(fieldName)) {
    return;
  }
  await execute_statement(
    `DROP TABLE IF EXISTS ${quote_identifier(
      junction_table_name(sourceCollection, fieldName)
    )}`,
    [],
    client
  );
}

export async function list_junction_ids(
  sourceCollection: string,
  fieldName: string,
  sourceId: string | number,
  client: SqlClient = activeDbAdapter
): Promise<string[]> {
  const table = await ensure_junction_table(sourceCollection, fieldName, client);
  const rows = await query_rows<{ target_id: string }>(
    `SELECT target_id FROM ${quote_identifier(table)}
      WHERE source_id = ? ORDER BY sort ASC, target_id ASC`,
    [String(sourceId)],
    client
  );
  return rows.map((row) => String(row.target_id));
}

export async function save_junction_ids(input: {
  sourceCollection: string;
  fieldName: string;
  sourceId: string | number;
  targetCollection: string;
  targetIds: Array<string | number>;
  client?: SqlClient;
}): Promise<string[]> {
  const client = input.client ?? activeDbAdapter;
  const targetCollection = input.targetCollection;
  if (!is_safe_identifier(targetCollection)) {
    throw new EtHttpError(400, "Choose a valid related collection.");
  }
  const meta = await query_rows<{ primary_key: string }>(
    `SELECT primary_key FROM cms_collections WHERE name = ? LIMIT 1`,
    [targetCollection],
    client
  );
  const primaryKey = String(meta[0]?.primary_key ?? "id");
  const unique = [...new Set(input.targetIds.map((id) => String(id)).filter(Boolean))];
  if (unique.length > 0) {
    const placeholders = unique.map(() => "?").join(", ");
    const rows = await query_rows<{ id: string | number }>(
      `SELECT ${quote_identifier(primaryKey)} AS id
         FROM ${quote_identifier(targetCollection)}
        WHERE ${quote_identifier(primaryKey)} IN (${placeholders})`,
      unique,
      client
    );
    const found = new Set(rows.map((row) => String(row.id)));
    const missing = unique.filter((id) => !found.has(id));
    if (missing.length > 0) {
      throw new EtHttpError(
        422,
        `Related ${targetCollection} record '${missing[0]}' was not found.`
      );
    }
  }
  const table = await ensure_junction_table(
    input.sourceCollection,
    input.fieldName,
    client
  );
  await execute_statement(
    `DELETE FROM ${quote_identifier(table)} WHERE source_id = ?`,
    [String(input.sourceId)],
    client
  );
  for (const [index, id] of unique.entries()) {
    await execute_statement(
      `INSERT INTO ${quote_identifier(table)} (source_id, target_id, sort)
       VALUES (?, ?, ?)`,
      [String(input.sourceId), id, index],
      client
    );
  }
  return unique;
}

interface RelationFieldRow {
  source_collection: string;
  field_name: string;
  interface: string;
  options: string;
}

async function relation_fields(
  client: SqlClient
): Promise<RelationFieldRow[]> {
  return await query_rows<RelationFieldRow>(
    `SELECT c.name AS source_collection, f.name AS field_name,
            f.interface AS interface, f.options AS options
       FROM cms_fields f
       JOIN cms_collections c ON c.id = f.collection_id
      WHERE f.interface IN
        ('many_to_one', 'relation', 'collection_item_dropdown',
         'many_to_many_junction')`,
    [],
    client
  );
}

function relation_target(options: Record<string, unknown>): string {
  return option(
    options,
    "relatedCollection",
    "selectedCollection",
    "targetCollection",
    "related_collection",
    "selected_collection",
    "target_collection"
  );
}

/**
 * Apply restrict / cascade / set-null policies before deleting a target record.
 * Legacy relation fields with no `onDelete` option keep the old permissive
 * behavior; new fields default to `restrict`.
 */
export async function apply_delete_policies(
  deletedCollection: string,
  deletedId: string | number,
  client: SqlClient = activeDbAdapter
): Promise<void> {
  const fields = await relation_fields(client);
  for (const field of fields) {
    const options = parse_options(field.options);
    if (relation_target(options) !== deletedCollection) continue;
    const onDelete = option(options, "onDelete", "on_delete");
    if (!onDelete) continue;

    if (field.interface === "many_to_many_junction") {
      const table = await ensure_junction_table(
        field.source_collection,
        field.field_name,
        client
      );
      if (onDelete === "restrict") {
        const count = await query_rows<{ count: number | string }>(
          `SELECT COUNT(*) AS count FROM ${quote_identifier(table)}
            WHERE target_id = ?`,
          [String(deletedId)],
          client
        );
        if (Number(count[0]?.count ?? 0) > 0) {
          throw new EtHttpError(
            409,
            `The record is still linked from ${field.source_collection}.${field.field_name}.`
          );
        }
      } else {
        await execute_statement(
          `DELETE FROM ${quote_identifier(table)} WHERE target_id = ?`,
          [String(deletedId)],
          client
        );
      }
      continue;
    }

    const source = field.source_collection;
    const fieldName = field.field_name;
    if (
      !is_safe_identifier(source) ||
      !is_safe_identifier(fieldName)
    ) {
      continue;
    }
    if (onDelete === "restrict") {
      const count = await query_rows<{ count: number | string }>(
        `SELECT COUNT(*) AS count FROM ${quote_identifier(source)}
          WHERE ${quote_identifier(fieldName)} = ?`,
        [String(deletedId)],
        client
      );
      if (Number(count[0]?.count ?? 0) > 0) {
        throw new EtHttpError(
          409,
          `The record is still referenced from ${source}.${fieldName}.`
        );
      }
    } else if (onDelete === "set_null") {
      await execute_statement(
        `UPDATE ${quote_identifier(source)}
            SET ${quote_identifier(fieldName)} = NULL
          WHERE ${quote_identifier(fieldName)} = ?`,
        [String(deletedId)],
        client
      );
    } else if (onDelete === "cascade") {
      await execute_statement(
        `DELETE FROM ${quote_identifier(source)}
          WHERE ${quote_identifier(fieldName)} = ?`,
        [String(deletedId)],
        client
      );
    }
  }
}

/** Remove junction tables owned by a deleted collection. */
export async function drop_collection_junctions(
  collection: string,
  client: SqlClient = activeDbAdapter
): Promise<void> {
  const rows = await query_rows<{ field_name: string }>(
    `SELECT f.name AS field_name
       FROM cms_fields f
       JOIN cms_collections c ON c.id = f.collection_id
      WHERE c.name = ? AND f.interface = 'many_to_many_junction'`,
    [collection],
    client
  );
  for (const row of rows) {
    await drop_junction_table(collection, row.field_name, client);
  }
}
