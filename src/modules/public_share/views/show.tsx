import type { EtViewProps } from "@/engine/views-registry";
import type { CmsApp, CmsAppPage } from "@/modules/cms/cms-apps";
import type { CmsField, CmsPrincipal } from "@/modules/cms/cms-types";
import { normalize_widgets, render_widgets } from "@/modules/app_runtime/widgets";
import { resolve_app_settings } from "@/modules/app_runtime/app-settings";
import { WidgetStateProvider } from "@/modules/app_runtime/views/widget-state";
import {
  render_binding,
  type BindingScope,
} from "@/modules/app_runtime/bindings";
import {
  column_align_class,
  normalize_table_columns,
} from "@/modules/app_runtime/table-columns";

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

export default function PublicShare({
  app,
  page,
  data,
  principal,
}: EtViewProps) {
  const currentApp = app as CmsApp;
  const currentPage = page as CmsAppPage;
  const pageData = (data ?? {}) as Record<string, unknown>;
  const fields = (Array.isArray(pageData.fields) ? pageData.fields : []) as CmsField[];
  const rows = (Array.isArray(pageData.rows) ? pageData.rows : []) as Array<
    Record<string, unknown>
  >;
  const record = (pageData.record ?? {}) as Record<string, unknown>;
  const scope = (pageData.bindings ?? {}) as BindingScope;
  const columns = normalize_table_columns(
    pageData.columns,
    fields.map((field) => ({ name: field.name, label: field.label || field.name }))
  ).filter((column) => column.visible);
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
          <span className="text-sm font-semibold">{currentApp.name}</span>
          <span className="text-xs text-muted-foreground">
            Read-only share
          </span>
          {pageData.share_access_mode === "sso" ? (
            <div className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
              {pageData.share_identity ? (
                <span className="truncate">{String(pageData.share_identity)}</span>
              ) : null}
              <a
                href={`/api/auth/sso/logout?share=${encodeURIComponent(
                  String(pageData.token ?? "")
                )}`}
                className="underline-offset-4 hover:text-foreground hover:underline"
              >
                Sign out
              </a>
            </div>
          ) : null}
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-8">
        <header>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {currentApp.name}
          </p>
          <h1 className="mt-1 text-2xl font-semibold">{currentPage.name}</h1>
        </header>
        {currentPage.type === "list" ? (
          <section className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {Number(pageData.total ?? rows.length)} records
            </p>
            <div className="overflow-x-auto bg-background">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-surface-subtle text-left">
                  <tr>
                    {columns.map((column) => (
                      <th
                        key={column.field}
                        className={`px-3 py-2 font-medium ${column_align_class(column)}`}
                        style={column.width ? { width: column.width } : undefined}
                      >
                        {column.label || column.field}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, columns.length)}
                        className="px-3 py-10 text-center text-muted-foreground"
                      >
                        No records.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row, index) => {
                      const rowScope = { ...scope, row, rows };
                      return (
                        <tr
                          key={index}
                          className="border-b border-border last:border-b-0"
                        >
                          {columns.map((column) => (
                            <td
                              key={column.field}
                              className={`max-w-64 truncate px-3 py-2 ${column_align_class(column)}`}
                              style={
                                column.width ? { width: column.width } : undefined
                              }
                            >
                              {render_binding(
                                column.template || `{{ row.${column.field} }}`,
                                rowScope
                              )}
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {Number(pageData.pages ?? 1) > 1 ? (
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>
                  Page {String(pageData.current_page ?? 1)} of{" "}
                  {String(pageData.pages ?? 1)}
                </span>
                <div className="flex gap-2">
                  {Number(pageData.current_page ?? 1) > 1 ? (
                    <a
                      href={`/share/${String(pageData.token ?? "")}?p=${
                        Number(pageData.current_page ?? 1) - 1
                      }`}
                      className="rounded-lg border border-border px-3 py-1"
                    >
                      Previous
                    </a>
                  ) : null}
                  {Number(pageData.current_page ?? 1) <
                  Number(pageData.pages ?? 1) ? (
                    <a
                      href={`/share/${String(pageData.token ?? "")}?p=${
                        Number(pageData.current_page ?? 1) + 1
                      }`}
                      className="rounded-lg border border-border px-3 py-1"
                    >
                      Next
                    </a>
                  ) : null}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}
        {currentPage.type === "detail" ? (
          <section className="divide-y divide-border overflow-hidden bg-background">
            {fields.map((field) => (
              <div
                key={field.name}
                className="grid gap-1 px-4 py-3 sm:grid-cols-3"
              >
                <div className="text-xs font-medium text-muted-foreground">
                  {field.label || field.name}
                </div>
                <div className="sm:col-span-2 break-words text-sm">
                  {text(record[field.name])}
                </div>
              </div>
            ))}
          </section>
        ) : null}
        {currentPage.type === "dashboard" ? (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="bg-background p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {String(pageData.collection_label || "Records")}
              </p>
              <p className="mt-2 text-3xl font-semibold">
                {String(pageData.total ?? 0)}
              </p>
            </div>
            <div className="bg-background p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Pages
              </p>
              <p className="mt-2 text-3xl font-semibold">
                {String(pageData.page_count ?? 1)}
              </p>
            </div>
          </section>
        ) : null}
        <WidgetStateProvider>
          <div className="app-canvas">
            {render_widgets({
              widgets: normalize_widgets(currentPage.settings.widgets),
              principal: principal as CmsPrincipal,
              scope: {},
              queries: {},
              reports: {},
              appSlug: currentApp.slug,
              pageSlug: currentPage.slug,
              basePath: `/share/${String(pageData.token ?? "")}`,
              apiBase: "",
              csrfToken: "",
              settings: resolve_app_settings(currentApp.settings),
              layout: true,
            })}
          </div>
        </WidgetStateProvider>
      </main>
    </div>
  );
}
