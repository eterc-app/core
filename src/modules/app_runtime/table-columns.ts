export type TableColumnAlign = "left" | "center" | "right";

export interface RuntimeTableColumn {
  field: string;
  label: string;
  template: string;
  width?: string;
  align?: TableColumnAlign;
  visible: boolean;
}

export interface TableColumnFallback {
  name: string;
  label?: string;
}

function valid_width(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const width = value.trim();
  if (!width) return undefined;
  return /^\d{1,3}(px|rem|em|%)?$/.test(width) ? width : undefined;
}

function valid_align(value: unknown): TableColumnAlign | undefined {
  return value === "left" || value === "center" || value === "right"
    ? value
    : undefined;
}

export function normalize_table_columns(
  value: unknown,
  fallback: TableColumnFallback[] = []
): RuntimeTableColumn[] {
  const columns: RuntimeTableColumn[] = [];
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string") {
        columns.push({
          field: entry,
          label: fallback.find((field) => field.name === entry)?.label || entry,
          template: `{{ row.${entry} }}`,
          visible: true,
        });
        continue;
      }
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        continue;
      }
      const record = entry as Record<string, unknown>;
      const field = String(record.field ?? record.key ?? "").trim();
      if (!field) continue;
      columns.push({
        field,
        label:
          typeof record.label === "string" && record.label.trim()
            ? record.label.trim()
            : fallback.find((entry) => entry.name === field)?.label || field,
        template:
          typeof record.template === "string" && record.template.trim()
            ? record.template
            : `{{ row.${field} }}`,
        width: valid_width(record.width),
        align: valid_align(record.align),
        visible: record.visible !== false,
      });
    }
  }
  if (columns.length > 0) return columns;
  return fallback.map((field) => ({
    field: field.name,
    label: field.label || field.name,
    template: `{{ row.${field.name} }}`,
    visible: true,
  }));
}

export function column_align_class(column: RuntimeTableColumn): string {
  if (column.align === "center") return "text-center";
  if (column.align === "right") return "text-right";
  return "";
}
