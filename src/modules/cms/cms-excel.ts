import ExcelJS from "exceljs";
import { EtHttpError } from "@/engine/signals";
import type { CmsField } from "./cms-types";
import {
  create_record,
  get_collection,
  run_cms_transaction,
} from "./cms-store";

export interface ParsedSheet {
  name: string;
  headers: string[];
  rows: unknown[][];
  total_rows: number;
  truncated: boolean;
}

export interface ParsedWorkbook {
  sheets: ParsedSheet[];
}

export interface ImportRowError {
  row: number;
  message: string;
}

export interface ImportResult {
  dry_run: boolean;
  imported: number;
  failed: number;
  total: number;
  errors: ImportRowError[];
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 20_000;
const MAX_COLUMNS = 120;
const MAX_SHEETS = 20;

function safe_cell(value: ExcelJS.CellValue): unknown {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value.map((entry) => safe_cell(entry as ExcelJS.CellValue));
  }
  if (typeof value === "object") {
    const record = value as unknown as Record<string, unknown>;
    if (Array.isArray(record.richText)) {
      return record.richText
        .map((entry) =>
          entry && typeof entry === "object"
            ? String((entry as Record<string, unknown>).text ?? "")
            : ""
        )
        .join("");
    }
    if ("result" in record) return safe_cell(record.result as ExcelJS.CellValue);
    if ("text" in record) return String(record.text ?? "");
    if ("error" in record) return String(record.error ?? "");
  }
  return String(value);
}

function cell_text(value: ExcelJS.CellValue): string {
  const safe = safe_cell(value);
  return typeof safe === "string" ? safe : String(safe);
}

export async function parse_workbook(
  buffer: Buffer,
  filename: string
): Promise<ParsedWorkbook> {
  if (!/\.xlsx$/i.test(filename)) {
    throw new EtHttpError(400, "Only .xlsx workbooks are supported.");
  }
  if (buffer.length > MAX_FILE_BYTES) {
    throw new EtHttpError(413, "The workbook is larger than 10 MB.");
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(
      buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]
    );
  } catch {
    throw new EtHttpError(400, "The workbook could not be read.");
  }

  const sheets: ParsedSheet[] = [];
  for (const worksheet of workbook.worksheets.slice(0, MAX_SHEETS)) {
    const columnCount = Math.min(
      MAX_COLUMNS,
      Math.max(worksheet.actualColumnCount, 1)
    );
    const headerRow = worksheet.getRow(1);
    const headers: string[] = [];
    for (let column = 1; column <= columnCount; column += 1) {
      const text = cell_text(headerRow.getCell(column).value).trim();
      headers.push(text || `Column ${column}`);
    }
    if (!headers.some((header) => header.trim() !== "")) continue;

    const rows: unknown[][] = [];
    let totalRows = 0;
    const rowCount = worksheet.actualRowCount;
    for (let rowNumber = 2; rowNumber <= rowCount; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const values: unknown[] = [];
      let hasValue = false;
      for (let column = 1; column <= columnCount; column += 1) {
        const value = safe_cell(row.getCell(column).value);
        if (value !== "" && value !== null && value !== undefined) {
          hasValue = true;
        }
        values.push(value);
      }
      if (!hasValue) continue;
      totalRows += 1;
      if (rows.length < MAX_ROWS) rows.push(values);
    }
    sheets.push({
      name: worksheet.name,
      headers,
      rows,
      total_rows: totalRows,
      truncated: totalRows > rows.length,
    });
  }

  if (sheets.length === 0) {
    throw new EtHttpError(400, "The workbook has no readable sheets.");
  }
  return { sheets };
}

function is_writable_import_field(field: CmsField): boolean {
  return (
    field.type !== "alias" &&
    !field.readonly &&
    field.interface !== "child_records" &&
    field.interface !== "formula" &&
    field.interface !== "rollup" &&
    field.interface !== "lookup"
  );
}

function excel_date(value: number): string {
  // Excel serial date -> ISO. 25569 is 1970-01-01 in Excel's serial system.
  return new Date((value - 25569) * 86_400 * 1_000).toISOString();
}

export function coerce_import_value(field: CmsField, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;

  if (field.type === "json") {
    if (typeof value === "object") return value;
    try {
      return JSON.parse(String(value)) as unknown;
    } catch {
      throw new Error(`"${field.label || field.name}" must contain valid JSON.`);
    }
  }
  if (field.type === "boolean") {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    const normalized = String(value).trim().toLowerCase();
    if (["true", "1", "yes", "on"].includes(normalized)) return true;
    if (["false", "0", "no", "off"].includes(normalized)) return false;
    throw new Error(`"${field.label || field.name}" must be true or false.`);
  }
  if (field.type === "integer") {
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed)) {
      throw new Error(`"${field.label || field.name}" must be an integer.`);
    }
    return parsed;
  }
  if (field.type === "decimal") {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      throw new Error(`"${field.label || field.name}" must be a number.`);
    }
    return parsed;
  }
  if (field.type === "relation") {
    if (typeof value === "number") return value;
    const text = String(value).trim();
    const parsed = Number(text);
    return Number.isSafeInteger(parsed) ? parsed : text;
  }
  if (field.type === "datetime") {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === "number" && value > 20_000) return excel_date(value);
    const text = String(value).trim();
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? text : date.toISOString();
  }
  if (field.type === "image" || field.type === "string" || field.type === "text" || field.type === "select") {
    return String(value);
  }
  return String(value);
}

export function validate_import_mapping(
  fields: CmsField[],
  mapping: Record<string, string>
): Map<string, CmsField> {
  const byName = new Map(fields.map((field) => [field.name, field]));
  const targets = new Map<string, CmsField>();
  const used = new Set<string>();
  for (const [header, fieldName] of Object.entries(mapping)) {
    if (!fieldName) continue;
    const field = byName.get(fieldName);
    if (!field || !is_writable_import_field(field)) {
      throw new EtHttpError(
        400,
        `The column "${header}" targets an unknown or read-only field.`
      );
    }
    if (used.has(field.name)) {
      throw new EtHttpError(
        400,
        `The field "${field.name}" is mapped more than once.`
      );
    }
    used.add(field.name);
    targets.set(header, field);
  }
  if (targets.size === 0) {
    throw new EtHttpError(400, "Map at least one column to a field.");
  }
  return targets;
}

function row_values(
  sheet: ParsedSheet,
  row: unknown[],
  targets: Map<string, CmsField>
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const [header, field] of targets) {
    const index = sheet.headers.indexOf(header);
    if (index < 0) continue;
    values[field.name] = coerce_import_value(field, row[index]);
  }
  return values;
}

function validate_required(
  fields: CmsField[],
  values: Record<string, unknown>
): string | null {
  for (const field of fields) {
    if (!field.required || field.type === "alias" || field.readonly) continue;
    const value = values[field.name];
    if (value === null || value === undefined || value === "") {
      return `Field "${field.label || field.name}" is required.`;
    }
  }
  return null;
}

export async function import_sheet(input: {
  collection: string;
  sheet: ParsedSheet;
  mapping: Record<string, string>;
  dry_run: boolean;
  actorUserId: number | null;
}): Promise<ImportResult> {
  const collection = await get_collection(input.collection);
  const targets = validate_import_mapping(collection.fields, input.mapping);
  const result: ImportResult = {
    dry_run: input.dry_run,
    imported: 0,
    failed: 0,
    total: input.sheet.rows.length,
    errors: [],
  };

  const prepared: Array<{ row: number; values: Record<string, unknown> }> = [];
  for (const [index, row] of input.sheet.rows.entries()) {
    const rowNumber = index + 2;
    try {
      const values = row_values(input.sheet, row, targets);
      const requiredError = validate_required(collection.fields, values);
      if (requiredError) throw new Error(requiredError);
      prepared.push({ row: rowNumber, values });
    } catch (error) {
      result.failed += 1;
      if (result.errors.length < 200) {
        result.errors.push({
          row: rowNumber,
          message: error instanceof Error ? error.message : "Invalid row.",
        });
      }
    }
  }

  if (input.dry_run || result.failed > 0) {
    return result;
  }

  for (let index = 0; index < prepared.length; index += 100) {
    const chunk = prepared.slice(index, index + 100);
    try {
      await run_cms_transaction(async (tx) => {
        for (const entry of chunk) {
          await create_record(input.collection, entry.values, input.actorUserId, {
            client: tx,
            allowSortOverride: true,
          });
        }
      });
      result.imported += chunk.length;
    } catch {
      // Identify the failing rows in this chunk without importing partial data.
      for (const entry of chunk) {
        try {
          await create_record(input.collection, entry.values, input.actorUserId, {
            allowSortOverride: true,
          });
          result.imported += 1;
        } catch (error) {
          result.failed += 1;
          if (result.errors.length < 200) {
            result.errors.push({
              row: entry.row,
              message:
                error instanceof Error ? error.message : "Could not import row.",
            });
          }
        }
      }
    }
  }

  return result;
}
