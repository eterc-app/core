import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { quote_identifier } from "./cms-schema";
import type { CmsField } from "./cms-types";
import { compute_record_formulas } from "./cms-formula";

type SqlClient = IDatabaseAdapter | Db;

interface CollectionMeta {
  primary_key: string;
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

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function option(field: CmsField, ...keys: string[]): string {
  for (const key of keys) {
    const value = field.options?.[key];
    if (typeof value === "string" && value !== "") return value;
  }
  return "";
}

function safe_identifier(value: string): string {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(value)) {
    throw new Error(`Invalid identifier '${value}'.`);
  }
  return value;
}

async function collection_meta(
  name: string,
  client: SqlClient
): Promise<CollectionMeta | null> {
  const rows = await query_rows<{ primary_key: string }>(
    `SELECT primary_key FROM cms_collections WHERE name = ? LIMIT 1`,
    [name],
    client
  );
  if (!rows[0]) return null;
  return { primary_key: String(rows[0].primary_key ?? "id") };
}

function relation_values(value: unknown): Array<string | number> {
  if (value === null || value === undefined || value === "") return [];
  if (Array.isArray(value)) {
    return value.filter(
      (entry): entry is string | number =>
        typeof entry === "string" || typeof entry === "number"
    );
  }
  if (typeof value === "string" && value.trim().startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (entry): entry is string | number =>
            typeof entry === "string" || typeof entry === "number"
        );
      }
    } catch {
      // fall through to the scalar value
    }
  }
  if (typeof value === "string" || typeof value === "number") return [value];
  return [];
}

function number_value(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function aggregate(
  values: unknown[],
  mode: string
): string | number | null {
  if (mode === "count") return values.length;
  const numbers = values
    .map(number_value)
    .filter((value): value is number => value !== null);
  if (numbers.length === 0) {
    return mode === "sum" ? 0 : null;
  }
  if (mode === "avg") {
    return numbers.reduce((total, value) => total + value, 0) / numbers.length;
  }
  if (mode === "min") return Math.min(...numbers);
  if (mode === "max") return Math.max(...numbers);
  return numbers.reduce((total, value) => total + value, 0);
}

function chunk<T>(values: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
}

async function apply_lookup(
  field: CmsField,
  rows: Record<string, unknown>[],
  fields: CmsField[],
  client: SqlClient
): Promise<void> {
  const relationFieldName = option(field, "relationField", "relation_field");
  if (!relationFieldName) return;
  const relationField = fields.find((entry) => entry.name === relationFieldName);
  const targetCollection =
    option(field, "targetCollection", "target_collection") ||
    (relationField
      ? text(
          relationField.options?.relatedCollection ??
            relationField.options?.selectedCollection
        )
      : "");
  const targetField = option(field, "targetField", "target_field");
  if (!targetCollection || !safe_identifier(targetCollection)) return;

  const targetMeta = await collection_meta(targetCollection, client);
  if (!targetMeta) return;
  const valueField = targetField && targetField !== targetMeta.primary_key
    ? safe_identifier(targetField)
    : targetMeta.primary_key;

  const ids = new Set<string>();
  for (const row of rows) {
    for (const value of relation_values(row[relationFieldName])) {
      ids.add(String(value));
    }
  }
  if (ids.size === 0) {
    for (const row of rows) row[field.name] = null;
    return;
  }

  const lookup = new Map<string, unknown>();
  for (const part of chunk([...ids], 400)) {
    const placeholders = part.map(() => "?").join(", ");
    const result = await query_rows(
      `SELECT ${quote_identifier(targetMeta.primary_key)} AS key_value,
              ${quote_identifier(valueField)} AS target_value
         FROM ${quote_identifier(targetCollection)}
        WHERE ${quote_identifier(targetMeta.primary_key)} IN (${placeholders})`,
      part,
      client
    );
    for (const entry of result) {
      lookup.set(String(entry.key_value), entry.target_value);
    }
  }

  for (const row of rows) {
    const values = relation_values(row[relationFieldName]);
    const mapped = values.map((value) => lookup.get(String(value)) ?? null);
    row[field.name] =
      Array.isArray(row[relationFieldName]) || values.length > 1
        ? mapped
        : mapped[0] ?? null;
  }
}

async function apply_rollup(
  field: CmsField,
  rows: Record<string, unknown>[],
  parentCollection: string,
  parentPrimaryKey: string,
  client: SqlClient
): Promise<void> {
  const childCollection = option(field, "childCollection", "child_collection");
  const childForeignKey = option(field, "childForeignKey", "child_foreign_key");
  const targetField = option(field, "targetField", "target_field");
  const mode = option(field, "aggregate") || "sum";
  if (!childCollection || !childForeignKey) return;
  if (!safe_identifier(childCollection) || !safe_identifier(childForeignKey)) {
    return;
  }

  const parentMeta = await collection_meta(parentCollection, client);
  if (!parentMeta) return;
  const keyName = parentPrimaryKey || parentMeta.primary_key;
  const ids = new Set<string>();
  for (const row of rows) {
    const value = row[keyName];
    if (typeof value === "string" || typeof value === "number") {
      ids.add(String(value));
    }
  }
  if (ids.size === 0) {
    for (const row of rows) {
      row[field.name] = mode === "count" || mode === "sum" ? 0 : null;
    }
    return;
  }

  const target =
    targetField && mode !== "count" ? safe_identifier(targetField) : null;
  const selectValue = target
    ? `, ${quote_identifier(target)} AS target_value`
    : "";
  const grouped = new Map<string, unknown[]>();
  for (const part of chunk([...ids], 400)) {
    const placeholders = part.map(() => "?").join(", ");
    const result = await query_rows(
      `SELECT ${quote_identifier(childForeignKey)} AS parent_key${selectValue}
         FROM ${quote_identifier(childCollection)}
        WHERE ${quote_identifier(childForeignKey)} IN (${placeholders})`,
      part,
      client
    );
    for (const entry of result) {
      const key = String(entry.parent_key);
      const values = grouped.get(key) ?? [];
      values.push(target ? entry.target_value : 1);
      grouped.set(key, values);
    }
  }

  for (const row of rows) {
    const values = grouped.get(String(row[keyName])) ?? [];
    row[field.name] = aggregate(values, mode);
  }
}

/**
 * Decorate records with rollups, lookups and formulas. Rollups and lookups
 * are batched by field so a list page does not issue one query per row.
 */
export async function compute_records(
  fields: CmsField[],
  rows: Record<string, unknown>[],
  parentCollection: string,
  parentPrimaryKey: string,
  client: SqlClient = activeDbAdapter
): Promise<Record<string, unknown>[]> {
  if (rows.length === 0) return rows;
  const result = rows.map((row) => ({ ...row }));

  for (const field of fields) {
    if (field.type !== "alias") continue;
    if (field.interface === "lookup") {
      await apply_lookup(field, result, fields, client);
    } else if (field.interface === "rollup") {
      await apply_rollup(
        field,
        result,
        parentCollection,
        parentPrimaryKey,
        client
      );
    }
  }

  return result.map((row) => compute_record_formulas(fields, row));
}

export async function compute_record(
  fields: CmsField[],
  row: Record<string, unknown>,
  parentCollection: string,
  parentPrimaryKey: string,
  client: SqlClient = activeDbAdapter
): Promise<Record<string, unknown>> {
  const rows = await compute_records(
    fields,
    [row],
    parentCollection,
    parentPrimaryKey,
    client
  );
  return rows[0] ?? row;
}
