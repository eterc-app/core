import type { AppQueryResult } from "@/modules/cms/cms-apps";
import { render_binding, type BindingScope } from "../bindings";
import {
  column_align_class,
  normalize_table_columns,
} from "../table-columns";

function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "—";
    }
  }
  return String(value);
}

export function QueryResults({
  queries,
  columns,
  scope,
}: {
  queries: Record<string, AppQueryResult>;
  columns?: unknown;
  scope?: BindingScope;
}) {
  const entries = Object.entries(queries);
  if (entries.length === 0) return null;
  return (
    <section className="space-y-4">
      {entries.map(([name, result]) => {
        if (result.query.type === "count") {
          return (
            <div key={name} className="bg-background p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {result.query.config.label
                  ? String(result.query.config.label)
                  : name}
              </p>
              <p className="mt-2 text-3xl font-semibold">{result.total}</p>
            </div>
          );
        }
        if (result.query.type === "record") {
          return (
            <div key={name} className="overflow-hidden bg-background">
              <div className="border-b border-border px-4 py-3">
                <h3 className="text-sm font-semibold">{name}</h3>
              </div>
              <div className="divide-y divide-border">
                {Object.entries(result.record ?? {}).map(([key, value]) => (
                  <div key={key} className="grid gap-1 px-4 py-2 text-sm sm:grid-cols-3">
                    <span className="text-muted-foreground">{key}</span>
                    <span className="sm:col-span-2">{text(value)}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        }
        const tableColumns = normalize_table_columns(
          columns,
          result.fields.map((field) => ({ name: field, label: field }))
        ).filter((column) => column.visible);
        return (
          <div key={name} className="overflow-hidden bg-background">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <h3 className="text-sm font-semibold">{name}</h3>
              <span className="text-xs text-muted-foreground">
                {result.total} matching records
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-surface-subtle text-left">
                  <tr>
                    {tableColumns.map((column) => (
                      <th
                        key={column.field}
                        className={`px-3 py-2 font-medium ${column_align_class(column)}`}
                        style={column.width ? { width: column.width } : undefined}
                      >
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, tableColumns.length)}
                        className="px-3 py-8 text-center text-muted-foreground"
                      >
                        No data.
                      </td>
                    </tr>
                  ) : (
                    result.rows.map((row, index) => {
                      const rowScope = {
                        ...(scope ?? {}),
                        row,
                        rows: result.rows,
                      };
                      return (
                        <tr key={index} className="border-b border-border last:border-b-0">
                          {tableColumns.map((column) => (
                            <td
                              key={column.field}
                              className={`max-w-52 truncate px-3 py-2 ${column_align_class(column)}`}
                              style={
                                column.width ? { width: column.width } : undefined
                              }
                            >
                              {render_binding(column.template, rowScope)}
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </section>
  );
}
