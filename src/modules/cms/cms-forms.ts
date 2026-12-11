import crypto from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import type { CmsField } from "./cms-types";
import { create_record, get_collection } from "./cms-store";
import { SYSTEM_PRINCIPAL } from "@/modules/flows/flow-principal";
import { run_flow } from "@/modules/flows/flow-runner";
import { get_flow } from "@/modules/flows/flow-store";

type SqlClient = IDatabaseAdapter | Db;

export interface CmsPublicForm {
  id: string;
  collection: string;
  name: string;
  status: string;
  fields: string[];
  settings: Record<string, unknown>;
  token_prefix: string;
  created_by: number | null;
  created_at: number;
  updated_at: number;
}

export interface LoadedPublicForm {
  form: CmsPublicForm;
  collection_label: string;
  primary_key: string;
  fields: CmsField[];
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

function hash_token(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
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

function form_from_row(row: Row): CmsPublicForm {
  return {
    id: String(row.id),
    collection: String(row.collection),
    name: String(row.name),
    status: String(row.status ?? "active"),
    fields: parse_array(row.fields),
    settings: parse_object(row.settings),
    token_prefix: String(row.token_prefix ?? ""),
    created_by:
      row.created_by === null || row.created_by === undefined
        ? null
        : Number(row.created_by),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

function public_field(field: CmsField): boolean {
  if (field.type === "alias" || field.readonly || field.hidden) return false;
  if (
    field.interface === "formula" ||
    field.interface === "rollup" ||
    field.interface === "lookup" ||
    field.interface === "child_records" ||
    field.interface === "many_to_many_junction" ||
    field.interface === "reverse_relation"
  ) {
    return false;
  }
  return true;
}

function eligible_public_fields(collection: {
  fields: CmsField[];
}): CmsField[] {
  return collection.fields
    .filter(public_field)
    .filter(
      (field) =>
        ![
          "many_to_one",
          "many_to_many",
          "one_to_many",
          "relation",
          "tree_view",
          "collection_item_dropdown",
          "collection_item_dropdown_multiple",
        ].includes(field.interface)
    );
}

export async function create_public_form(input: {
  collection: string;
  name?: string;
  userId: number | null;
}): Promise<{ form: CmsPublicForm; token: string }> {
  const collection = await get_collection(input.collection);
  const fields = eligible_public_fields(collection).map((field) => field.name);
  if (fields.length === 0) {
    throw new EtHttpError(
      400,
      "This collection has no fields that can be used on a public form."
    );
  }
  const token = crypto.randomBytes(24).toString("base64url");
  const id = crypto.randomUUID();
  const now = nowSeconds();
  await execute_statement(
    `INSERT INTO cms_forms
       (id, "collection", name, status, fields, settings, token_prefix,
        token_hash, created_by, created_at, updated_at)
     VALUES (?, ?, ?, 'active', ?, '{}', ?, ?, ?, ?, ?)`,
    [
      id,
      collection.name,
      input.name?.trim() || `${collection.label || collection.name} form`,
      JSON.stringify(fields),
      token.slice(0, 8),
      hash_token(token),
      input.userId,
      now,
      now,
    ]
  );
  const rows = await query_rows(`SELECT * FROM cms_forms WHERE id = ?`, [id]);
  return { form: form_from_row(rows[0]), token };
}

export async function list_public_forms(): Promise<CmsPublicForm[]> {
  const rows = await query_rows(
    `SELECT * FROM cms_forms ORDER BY created_at DESC LIMIT 500`
  );
  return rows.map(form_from_row);
}

export async function get_public_form(id: string): Promise<CmsPublicForm> {
  const rows = await query_rows(`SELECT * FROM cms_forms WHERE id = ? LIMIT 1`, [
    id,
  ]);
  if (!rows[0]) throw new EtHttpError(404, "Form not found.");
  return form_from_row(rows[0]);
}

export async function update_public_form(
  id: string,
  patch: {
    name?: string;
    fields?: string[];
    settings?: Record<string, unknown>;
    status?: string;
  }
): Promise<CmsPublicForm> {
  const form = await get_public_form(id);
  const collection = await get_collection(form.collection);
  const eligible = new Map(
    eligible_public_fields(collection).map((field) => [field.name, field])
  );
  const requested = patch.fields ?? form.fields;
  const fields = requested.filter((name) => eligible.has(name));
  if (fields.length === 0) {
    throw new EtHttpError(400, "Choose at least one public field.");
  }
  await execute_statement(
    `UPDATE cms_forms
        SET name = ?, fields = ?, settings = ?, status = ?, updated_at = ?
      WHERE id = ?`,
    [
      patch.name?.trim() || form.name,
      JSON.stringify(fields),
      JSON.stringify({ ...form.settings, ...(patch.settings ?? {}) }),
      patch.status === "inactive" ? "inactive" : patch.status === "active" ? "active" : form.status,
      nowSeconds(),
      id,
    ]
  );
  return await get_public_form(id);
}

export async function delete_public_form(id: string): Promise<void> {
  await execute_statement(`DELETE FROM cms_forms WHERE id = ?`, [id]);
}

export async function rotate_public_form_token(
  id: string
): Promise<{ form: CmsPublicForm; token: string }> {
  await get_public_form(id);
  const token = crypto.randomBytes(24).toString("base64url");
  await execute_statement(
    `UPDATE cms_forms
        SET token_prefix = ?, token_hash = ?, updated_at = ?
      WHERE id = ?`,
    [token.slice(0, 8), hash_token(token), nowSeconds(), id]
  );
  return { form: await get_public_form(id), token };
}

export async function list_form_submissions(
  formId: string,
  limit = 200
): Promise<
  Array<{
    id: string;
    form_id: string;
    collection: string;
    record_key: string | null;
    status: string;
    payload: unknown;
    ip: string | null;
    created_at: number;
  }>
> {
  const rows = await query_rows(
    `SELECT * FROM cms_form_submissions
      WHERE form_id = ?
      ORDER BY created_at DESC LIMIT ?`,
    [formId, Math.max(1, Math.min(1000, limit))]
  );
  return rows.map((row) => ({
    id: String(row.id),
    form_id: String(row.form_id),
    collection: String(row.collection),
    record_key:
      row.record_key === null || row.record_key === undefined
        ? null
        : String(row.record_key),
    status: String(row.status ?? "created"),
    payload: (() => {
      try {
        return JSON.parse(String(row.payload ?? "null")) as unknown;
      } catch {
        return null;
      }
    })(),
    ip: row.ip === null || row.ip === undefined ? null : String(row.ip),
    created_at: Number(row.created_at ?? 0),
  }));
}

export async function update_form_submission_status(
  id: string,
  status: "created" | "reviewed" | "spam"
): Promise<void> {
  await execute_statement(
    `UPDATE cms_form_submissions SET status = ? WHERE id = ?`,
    [status, id]
  );
}

export async function load_public_form(
  token: string
): Promise<LoadedPublicForm> {
  if (!token) throw new EtHttpError(404, "Form not found.");
  const rows = await query_rows(
    `SELECT * FROM cms_forms WHERE token_hash = ? AND status = 'active' LIMIT 1`,
    [hash_token(token)]
  );
  if (!rows[0]) throw new EtHttpError(404, "Form not found.");
  const form = form_from_row(rows[0]);
  const collection = await get_collection(form.collection);
  const allowed = new Set(form.fields);
  return {
    form,
    collection_label: collection.label || collection.name,
    primary_key: collection.primary_key,
    fields: collection.fields.filter(
      (field) => allowed.has(field.name) && public_field(field)
    ),
  };
}

export async function submit_public_form(input: {
  token: string;
  values: Record<string, unknown>;
  ip: string;
}): Promise<Record<string, unknown>> {
  const loaded = await load_public_form(input.token);
  const at = nowSeconds();
  const attemptId = crypto.randomUUID();
  await execute_statement(
    `INSERT INTO cms_form_attempts (id, form_id, ip, accepted, created_at)
     VALUES (?, ?, ?, 0, ?)`,
    [attemptId, loaded.form.id, input.ip, at]
  );
  if (input.ip) {
    const formRecent = await query_rows<{ count: number | string }>(
      `SELECT COUNT(*) AS count FROM cms_form_attempts
        WHERE form_id = ? AND ip = ? AND created_at > ?`,
      [loaded.form.id, input.ip, at - 60]
    );
    if (Number(formRecent[0]?.count ?? 0) > 20) {
      throw new EtHttpError(
        429,
        "Too many attempts for this form. Wait a minute and try again."
      );
    }
    const ipRecent = await query_rows<{ count: number | string }>(
      `SELECT COUNT(*) AS count FROM cms_form_attempts
        WHERE ip = ? AND created_at > ?`,
      [input.ip, at - 60]
    );
    if (Number(ipRecent[0]?.count ?? 0) > 60) {
      throw new EtHttpError(
        429,
        "Too many submissions from this network. Wait a minute and try again."
      );
    }
  }
  if (input.values.__hp && String(input.values.__hp) !== "") {
    await execute_statement(
      `UPDATE cms_form_attempts SET accepted = 0 WHERE id = ?`,
      [attemptId]
    );
    throw new EtHttpError(400, "Submission rejected.");
  }
  const allowed = new Set(loaded.fields.map((field) => field.name));
  const values = Object.fromEntries(
    Object.entries(input.values).filter(([key]) => allowed.has(key))
  );
  if (Object.keys(values).length === 0) {
    throw new EtHttpError(400, "Complete at least one field.");
  }
  const record = await create_record(loaded.form.collection, values, null);
  const now = nowSeconds();
  await execute_statement(
    `UPDATE cms_form_attempts SET accepted = 1 WHERE id = ?`,
    [attemptId]
  );
  await execute_statement(
    `INSERT INTO cms_form_submissions
       (id, form_id, "collection", record_key, status, payload, ip, created_at)
     VALUES (?, ?, ?, ?, 'created', ?, ?, ?)`,
    [
      crypto.randomUUID(),
      loaded.form.id,
      loaded.form.collection,
      String(record[loaded.primary_key] ?? ""),
      JSON.stringify(values),
      input.ip,
      now,
    ]
  );
  const flowId = String(loaded.form.settings.flow_id ?? "").trim();
  if (flowId) {
    try {
      const flow = await get_flow(flowId);
      if (flow && flow.status === "active") {
        await run_flow({
          flow,
          trigger: {
            type: "manual",
            collection: loaded.form.collection,
            key: (record[loaded.primary_key] ?? null) as string | number | null,
            form_id: loaded.form.id,
            payload: record,
          },
          principal: SYSTEM_PRINCIPAL,
        });
      }
    } catch {
      /* form submission must succeed even if the follow-up flow fails */
    }
  }
  return record;
}
