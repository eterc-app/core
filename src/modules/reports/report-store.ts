import crypto from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import {
  authorize,
  rule_group_to_filter,
} from "@/modules/cms/cms-access";
import { get_collection, list_records } from "@/modules/cms/cms-store";
import { evaluate_formula, formula_identifiers } from "@/modules/cms/cms-formula";
import type {
  CmsPrincipal,
  CmsRuleCondition,
  CmsRuleGroup,
} from "@/modules/cms/cms-types";

type SqlClient = IDatabaseAdapter | Db;

export const REPORT_TYPES = ["table", "bar", "line", "pie", "number"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_AGGREGATES = ["count", "sum", "avg", "min", "max"] as const;
export type ReportAggregate = (typeof REPORT_AGGREGATES)[number];

export interface ReportFilter {
  field: string;
  operator: string;
  value?: unknown;
}

export interface ReportCalculatedColumn {
  name: string;
  label: string;
  expression: string;
}

export interface ReportConfig {
  filters: ReportFilter[];
  columns: string[];
  calculated_columns: ReportCalculatedColumn[];
  group_by: string;
  aggregate: ReportAggregate;
  aggregate_field: string;
  value_field: string;
  label_field: string;
  sort_field: string;
  sort_direction: "asc" | "desc";
  limit: number;
}

export interface CmsReport {
  id: string;
  name: string;
  slug: string;
  collection: string;
  type: ReportType;
  config: ReportConfig;
  roles: string[];
  status: string;
  created_at: number;
  updated_at: number;
}

export interface ReportResult {
  report: CmsReport;
  collection_label: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  labels: string[];
  values: number[];
  total: number;
  count: number;
}

const OPERATORS = new Set([
  "_eq",
  "_neq",
  "_contains",
  "_not_contains",
  "_starts_with",
  "_ends_with",
  "_gt",
  "_gte",
  "_lt",
  "_lte",
  "_null",
  "_in",
]);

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

function parse_array(value: unknown): string[] {
  if (typeof value !== "string" || value.trim() === "") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    return [];
  }
}

function normalize_config(value: unknown): ReportConfig {
  const raw = value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
  const filters = Array.isArray(raw.filters)
    ? raw.filters
        .filter(
          (entry): entry is Record<string, unknown> =>
            Boolean(entry) && typeof entry === "object" && !Array.isArray(entry)
        )
        .map((entry) => ({
          field: String(entry.field ?? ""),
          operator: OPERATORS.has(String(entry.operator))
            ? String(entry.operator)
            : "_eq",
          value: entry.value,
        }))
        .filter((entry) => entry.field !== "")
    : [];
  const aggregate = REPORT_AGGREGATES.includes(
    raw.aggregate as ReportAggregate
  )
    ? (raw.aggregate as ReportAggregate)
    : "count";
  return {
    filters,
    columns: Array.isArray(raw.columns)
      ? raw.columns.filter((entry): entry is string => typeof entry === "string")
      : [],
    calculated_columns: Array.isArray(raw.calculated_columns)
      ? raw.calculated_columns
          .filter(
            (entry): entry is Record<string, unknown> =>
              Boolean(entry) && typeof entry === "object" && !Array.isArray(entry)
          )
          .map((entry) => ({
            name: String(entry.name ?? ""),
            label: String(entry.label ?? ""),
            expression: String(entry.expression ?? ""),
          }))
          .filter((entry) => entry.name && entry.expression)
      : [],
    group_by: String(raw.group_by ?? ""),
    aggregate,
    aggregate_field: String(raw.aggregate_field ?? ""),
    value_field: String(raw.value_field ?? ""),
    label_field: String(raw.label_field ?? ""),
    sort_field: String(raw.sort_field ?? ""),
    sort_direction: raw.sort_direction === "asc" ? "asc" : "desc",
    limit: Math.max(1, Math.min(5000, Number(raw.limit) || 500)),
  };
}

function report_from_row(row: Row): CmsReport {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    slug: String(row.slug ?? ""),
    collection: String(row.collection ?? ""),
    type: REPORT_TYPES.includes(String(row.type) as ReportType)
      ? (String(row.type) as ReportType)
      : "table",
    config: normalize_config(parse_object(row.config)),
    roles: parse_array(row.roles),
    status: String(row.status ?? "active"),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

export async function list_reports(): Promise<CmsReport[]> {
  const rows = await query_rows(`SELECT * FROM cms_reports ORDER BY name ASC`);
  return rows.map(report_from_row);
}

export async function get_report(id: string): Promise<CmsReport> {
  const rows = await query_rows(`SELECT * FROM cms_reports WHERE id = ? LIMIT 1`, [
    id,
  ]);
  if (!rows[0]) throw new EtHttpError(404, "Report not found.");
  return report_from_row(rows[0]);
}

export async function get_report_by_slug(slug: string): Promise<CmsReport> {
  const rows = await query_rows(
    `SELECT * FROM cms_reports WHERE slug = ? LIMIT 1`,
    [slug]
  );
  if (!rows[0]) throw new EtHttpError(404, "Report not found.");
  return report_from_row(rows[0]);
}

async function assert_report_fields(report: {
  collection: string;
  type: ReportType;
  config: ReportConfig;
}): Promise<void> {
  const collection = await get_collection(report.collection);
  const names = new Set(collection.fields.map((field) => field.name));
  const check = (name: string, label: string) => {
    if (name && !names.has(name)) {
      throw new EtHttpError(400, `${label} '${name}' is not a field of '${report.collection}'.`);
    }
  };
  check(report.config.group_by, "Group field");
  check(report.config.aggregate_field, "Aggregate field");
  check(report.config.value_field, "Value field");
  check(report.config.label_field, "Label field");
  check(report.config.sort_field, "Sort field");
  for (const filter of report.config.filters) check(filter.field, "Filter field");
  for (const column of report.config.columns) check(column, "Column");
  const calculatedNames = new Set(
    report.config.calculated_columns.map((column) => column.name)
  );
  for (const column of report.config.calculated_columns) {
    for (const identifier of formula_identifiers(column.expression)) {
      if (!names.has(identifier) && !calculatedNames.has(identifier)) {
        throw new EtHttpError(
          400,
          `Calculated column '${column.name}' references the unknown field '${identifier}'.`
        );
      }
    }
  }
  if (report.type !== "table" && report.config.aggregate !== "count") {
    if (!report.config.aggregate_field) {
      throw new EtHttpError(
        400,
        "Choose the numeric field to aggregate for this report."
      );
    }
  }
}

export async function create_report(input: {
  name: string;
  slug?: string;
  collection: string;
  type: ReportType;
  config?: Partial<ReportConfig> & Record<string, unknown>;
  roles?: string[];
  status?: string;
}): Promise<CmsReport> {
  await get_collection(input.collection);
  const name = input.name.trim();
  if (!name) throw new EtHttpError(400, "A report name is required.");
  const slug = slugify(input.slug || name);
  if (!slug) throw new EtHttpError(400, "A report slug is required.");
  const exists = await query_rows(`SELECT id FROM cms_reports WHERE slug = ? LIMIT 1`, [
    slug,
  ]);
  if (exists[0]) throw new EtHttpError(409, "That report slug is already used.");
  const type = REPORT_TYPES.includes(input.type) ? input.type : "table";
  const config = normalize_config(input.config ?? {});
  await assert_report_fields({ collection: input.collection, type, config });
  const id = crypto.randomUUID();
  await execute_statement(
    `INSERT INTO cms_reports
      (id, name, slug, collection, type, config, roles, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      name,
      slug,
      input.collection,
      type,
      JSON.stringify(config),
      JSON.stringify(input.roles ?? []),
      input.status === "inactive" ? "inactive" : "active",
      now(),
      now(),
    ]
  );
  return await get_report(id);
}

export async function update_report(
  id: string,
  patch: {
    name?: string;
    slug?: string;
    collection?: string;
    type?: ReportType;
    config?: Partial<ReportConfig> & Record<string, unknown>;
    roles?: string[];
    status?: string;
  }
): Promise<CmsReport> {
  const report = await get_report(id);
  const name = patch.name?.trim() || report.name;
  const slug = patch.slug ? slugify(patch.slug) : report.slug;
  if (!slug) throw new EtHttpError(400, "A report slug is required.");
  const collision = await query_rows(
    `SELECT id FROM cms_reports WHERE slug = ? AND id <> ? LIMIT 1`,
    [slug, id]
  );
  if (collision[0]) throw new EtHttpError(409, "That report slug is already used.");
  const collection = patch.collection ?? report.collection;
  const type = patch.type && REPORT_TYPES.includes(patch.type)
    ? patch.type
    : report.type;
  const config = normalize_config({ ...report.config, ...(patch.config ?? {}) });
  await assert_report_fields({ collection, type, config });
  await execute_statement(
    `UPDATE cms_reports
        SET name = ?, slug = ?, collection = ?, type = ?, config = ?, roles = ?,
            status = ?, updated_at = ?
      WHERE id = ?`,
    [
      name,
      slug,
      collection,
      type,
      JSON.stringify(config),
      JSON.stringify(patch.roles ?? report.roles),
      patch.status === "inactive" ? "inactive" : patch.status === "active" ? "active" : report.status,
      now(),
      id,
    ]
  );
  return await get_report(id);
}

export async function delete_report(id: string): Promise<void> {
  await execute_statement(`DELETE FROM cms_reports WHERE id = ?`, [id]);
}

function numeric(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function aggregate_values(
  rows: Array<Record<string, unknown>>,
  aggregate: ReportAggregate,
  field: string
): number {
  if (aggregate === "count") return rows.length;
  const values = rows
    .map((row) => numeric(row[field]))
    .filter((value): value is number => value !== null);
  if (values.length === 0) return 0;
  if (aggregate === "sum") return values.reduce((total, value) => total + value, 0);
  if (aggregate === "avg") {
    return values.reduce((total, value) => total + value, 0) / values.length;
  }
  if (aggregate === "min") return Math.min(...values);
  return Math.max(...values);
}

export async function run_report(input: {
  report: CmsReport;
  principal: CmsPrincipal;
}): Promise<ReportResult> {
  const { report, principal } = input;
  if (report.status !== "active") {
    throw new EtHttpError(403, "This report is not active.");
  }
  const collection = await get_collection(report.collection);
  const policy = await authorize(principal, report.collection, "read");
  const accessFilter = await rule_group_to_filter(
    policy.filter,
    principal,
    report.collection
  );
  let reportFilter: Record<string, unknown> | undefined;
  if (report.config.filters.length > 0) {
    const group: CmsRuleGroup = {
      match: "all",
      conditions: report.config.filters.map(
        (filter): CmsRuleCondition => ({
          field: filter.field,
          operator: filter.operator as CmsRuleCondition["operator"],
          value: filter.value,
        })
      ),
    };
    reportFilter = await rule_group_to_filter(group, principal, report.collection);
  }
  const result = await list_records(report.collection, {
    page: 1,
    limit: report.config.limit,
    sort: report.config.sort_field || undefined,
    direction: report.config.sort_direction,
    filter: reportFilter,
    access_filter: accessFilter,
  });
  const allowed = new Set(
    policy.fields.includes("*")
      ? collection.fields.map((field) => field.name)
      : [collection.primary_key, ...policy.fields]
  );
  const baseColumns =
    report.config.columns.length > 0
      ? report.config.columns.filter((column) => allowed.has(column))
      : collection.fields
          .filter((field) => allowed.has(field.name) && !field.hidden)
          .map((field) => field.name);
  const calculated = report.config.calculated_columns;
  const columns = [
    ...baseColumns,
    ...calculated.map((column) => column.name),
  ];
  const rows = result.rows.map((row) => {
    const output = Object.fromEntries(
      baseColumns.map((column) => [column, row[column] ?? null])
    ) as Record<string, unknown>;
    for (const column of calculated) {
      try {
        output[column.name] = evaluate_formula(column.expression, {
          ...row,
          ...output,
        });
      } catch {
        output[column.name] = null;
      }
    }
    return output;
  });

  if (report.type === "table") {
    return {
      report,
      collection_label: collection.label || collection.name,
      columns,
      rows,
      labels: [],
      values: [],
      total: result.total,
      count: rows.length,
    };
  }

  if (report.type === "number") {
    const value =
      report.config.aggregate === "count"
        ? result.total
        : aggregate_values(
            result.rows,
            report.config.aggregate,
            report.config.aggregate_field
          );
    return {
      report,
      collection_label: collection.label || collection.name,
      columns,
      rows: [],
      labels: [report.name],
      values: [value],
      total: result.total,
      count: rows.length,
    };
  }

  const groupField =
    report.config.group_by ||
    report.config.label_field ||
    collection.primary_key;
  const groups = new Map<string, Array<Record<string, unknown>>>();
  for (const row of result.rows) {
    const key = String(row[groupField] ?? "—");
    const bucket = groups.get(key) ?? [];
    bucket.push(row);
    groups.set(key, bucket);
  }
  const pairs = [...groups.entries()]
    .map(([label, groupRows]) => ({
      label,
      value:
        report.config.aggregate === "count"
          ? groupRows.length
          : aggregate_values(
              groupRows,
              report.config.aggregate,
              report.config.aggregate_field
            ),
    }))
    .sort((left, right) =>
      report.config.sort_direction === "asc"
        ? left.value - right.value
        : right.value - left.value
    );
  return {
    report,
    collection_label: collection.label || collection.name,
    columns,
    rows: [],
    labels: pairs.map((pair) => pair.label),
    values: pairs.map((pair) => pair.value),
    total: result.total,
    count: rows.length,
  };
}

export async function run_reports(input: {
  reports: CmsReport[];
  principal: CmsPrincipal;
}): Promise<ReportResult[]> {
  const results: ReportResult[] = [];
  for (const report of input.reports) {
    results.push(await run_report({ report, principal: input.principal }));
  }
  return results;
}
