import crypto from "node:crypto";
import vm from "node:vm";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import type { Db, Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";

type SqlClient = IDatabaseAdapter | Db;

export interface CmsAppLogic {
  id: string;
  app_id: string;
  name: string;
  body: string;
  enabled: boolean;
  sort: number;
  created_at: number;
  updated_at: number;
}

const MAX_BODY_BYTES = 20_000;
const SANDBOX_TIMEOUT_MS = 100;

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

function logic_name(value: string): string {
  const name = value.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(name)) {
    throw new EtHttpError(
      400,
      "Use a letter or underscore, then letters, numbers, or underscores."
    );
  }
  return name;
}

function logic_from_row(row: Row): CmsAppLogic {
  return {
    id: String(row.id),
    app_id: String(row.app_id),
    name: String(row.name ?? ""),
    body: String(row.body ?? ""),
    enabled: Number(row.enabled ?? 1) !== 0,
    sort: Number(row.sort ?? 0),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

export async function list_app_logic(appId: string): Promise<CmsAppLogic[]> {
  const rows = await query_rows(
    `SELECT * FROM cms_app_logic WHERE app_id = ? ORDER BY sort ASC, name ASC`,
    [appId]
  );
  return rows.map(logic_from_row);
}

export async function save_app_logic(input: {
  appId: string;
  id?: string;
  name: string;
  body: string;
  enabled?: boolean;
  sort?: number;
}): Promise<CmsAppLogic> {
  const name = logic_name(input.name);
  const body = input.body.trim();
  if (body.length === 0) {
    throw new EtHttpError(400, "The logic body is empty.");
  }
  if (body.length > MAX_BODY_BYTES) {
    throw new EtHttpError(400, "The logic body is too large.");
  }
  const now = nowSeconds();
  if (input.id) {
    const existing = await query_rows(
      `SELECT id FROM cms_app_logic WHERE id = ? AND app_id = ? LIMIT 1`,
      [input.id, input.appId]
    );
    if (!existing[0]) throw new EtHttpError(404, "Logic entry not found.");
    await execute_statement(
      `UPDATE cms_app_logic
          SET name = ?, body = ?, enabled = ?, sort = ?, updated_at = ?
        WHERE id = ?`,
      [
        name,
        body,
        input.enabled === false ? 0 : 1,
        Math.trunc(input.sort ?? 0),
        now,
        input.id,
      ]
    );
    const rows = await query_rows(
      `SELECT * FROM cms_app_logic WHERE id = ? LIMIT 1`,
      [input.id]
    );
    return logic_from_row(rows[0]);
  }
  const id = crypto.randomUUID();
  await execute_statement(
    `INSERT INTO cms_app_logic
       (id, app_id, name, body, enabled, sort, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.appId,
      name,
      body,
      input.enabled === false ? 0 : 1,
      Math.trunc(input.sort ?? 0),
      now,
      now,
    ]
  );
  const rows = await query_rows(
    `SELECT * FROM cms_app_logic WHERE id = ? LIMIT 1`,
    [id]
  );
  return logic_from_row(rows[0]);
}

export async function delete_app_logic(
  appId: string,
  id: string
): Promise<void> {
  await execute_statement(
    `DELETE FROM cms_app_logic WHERE id = ? AND app_id = ?`,
    [id, appId]
  );
}

/**
 * Execute a workspace-authored logic body in an isolated V8 context.
 *
 * This is a guarded expression runtime, not a hard security boundary for
 * hostile code. Only workspace administrators can author logic, and the
 * sandbox has no process, module loader, network, timers, or code generation.
 */
export function run_app_logic_body(
  body: string,
  input: Record<string, unknown>
): unknown {
  const source = body.trim();
  if (!source) return null;
  if (source.length > MAX_BODY_BYTES) {
    throw new EtHttpError(400, "The logic body is too large.");
  }
  const payload = JSON.parse(JSON.stringify(input ?? {})) as Record<
    string,
    unknown
  >;
  const context = vm.createContext(
    { __input: payload },
    {
      codeGeneration: { strings: false, wasm: false },
      microtaskMode: "afterEvaluate",
    }
  );
  const script = new vm.Script(
    `"use strict"; JSON.stringify((function(input){${source}\n})(__input));`,
    { filename: "app-logic.js" }
  );
  let serialized: unknown;
  try {
    serialized = script.runInContext(context, {
      timeout: SANDBOX_TIMEOUT_MS,
      displayErrors: false,
    });
  } catch {
    throw new EtHttpError(400, "The logic could not run.");
  }
  if (typeof serialized !== "string") {
    throw new EtHttpError(400, "The logic must return a JSON value.");
  }
  try {
    return JSON.parse(serialized) as unknown;
  } catch {
    throw new EtHttpError(400, "The logic returned an invalid value.");
  }
}

export async function run_app_logic_definitions(input: {
  appId: string;
  input: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const entries = (await list_app_logic(input.appId)).filter(
    (entry) => entry.enabled
  );
  const results: Record<string, unknown> = {};
  for (const entry of entries) {
    try {
      results[entry.name] = run_app_logic_body(entry.body, input.input);
    } catch {
      results[entry.name] = null;
    }
  }
  return results;
}
