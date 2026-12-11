import ExcelJS from "exceljs";
import type { ReportResult } from "./report-store";

function safe_cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text =
    typeof value === "object" ? JSON.stringify(value) : String(value);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function csv_cell(value: unknown): string {
  const text = safe_cell(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function table_rows(result: ReportResult): unknown[][] {
  if (result.report.type === "table") {
    return [
      result.columns,
      ...result.rows.map((row) => result.columns.map((column) => row[column])),
    ];
  }
  if (result.report.type === "number") {
    return [
      [result.report.name],
      [result.values[0] ?? 0],
      ["Matching records", result.total],
    ];
  }
  return [
    ["Label", "Value"],
    ...result.labels.map((label, index) => [label, result.values[index] ?? 0]),
  ];
}

export function report_to_csv(result: ReportResult): string {
  return table_rows(result)
    .map((row) => row.map(csv_cell).join(","))
    .join("\r\n");
}

export async function report_to_xlsx(result: ReportResult): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Eterc";
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(
    result.report.name.replace(/[\\/*?:[\]]/g, "-").slice(0, 30) || "Report"
  );
  const rows = table_rows(result);
  for (const row of rows) sheet.addRow(row.map(safe_cell));
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF1F5F9" },
  };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.columns.forEach((column) => {
    column.width = 20;
  });
  const output = await workbook.xlsx.writeBuffer();
  return Buffer.from(output);
}

export function report_export_filename(
  result: ReportResult,
  extension: "csv" | "xlsx"
): string {
  const slug = result.report.slug || "report";
  return `${slug}.${extension}`;
}
