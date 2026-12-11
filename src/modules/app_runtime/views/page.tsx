import type { EtViewProps } from "@/engine/views-registry";
import Link from "next/link";
import type {
  CmsApp,
  CmsAppMenuItem,
  CmsAppPage,
} from "@/modules/cms/cms-apps";
import type { CmsCollectionWithFields, CmsField } from "@/modules/cms/cms-types";
import { AppRecordForm } from "./record-form";
import { RecordComments } from "./record-comments";
import { QueryResults } from "./query-results";
import { AppActions } from "./app-actions";
import { WidgetStateProvider } from "./widget-state";
import {
  render_binding,
  resolve_bindings,
  type BindingScope,
} from "../bindings";
import { normalize_actions } from "../actions";
import {
  column_align_class,
  normalize_table_columns,
} from "../table-columns";
import { normalize_widgets, render_widgets } from "../widgets";
import { resolve_app_settings } from "../app-settings";
import { getAppPageExtension } from "../extensions";
import { ReportPreview } from "@/modules/cms_admin/views/reports";
import { AppNav } from "./app-nav";

function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") {
    try {
      const encoded = JSON.stringify(value);
      return encoded.length > 120 ? `${encoded.slice(0, 120)}…` : encoded;
    } catch {
      return String(value);
    }
  }
  return String(value);
}

export default function AppRuntimePage({
  app,
  pages,
  menu,
  page,
  data,
  principal,
  preview,
  preview_role,
  preview_roles,
}: EtViewProps) {
  const previewMode = preview === true;
  const previewHref = (href: string) => {
    if (!previewMode) return href;
    if (/^(?:https?:)?\/\//.test(href) || /^(?:mailto|tel):/.test(href)) {
      return href;
    }
    const separator = href.includes("?") ? "&" : "?";
    return `${href}${separator}preview=1`;
  };
  const currentApp = app as CmsApp;
  const roleOptions = (Array.isArray(preview_roles) ? preview_roles : []) as Array<{
    id: number;
    name: string;
    admin_access: boolean;
  }>;
  const previewRole = preview_role as { id: number; name: string } | null;
  const appPages = (Array.isArray(pages) ? pages : []) as CmsAppPage[];
  const menuItems = (Array.isArray(menu) ? menu : []) as CmsAppMenuItem[];
  const currentPage = page as CmsAppPage;
  const pageData = (data ?? {}) as Record<string, unknown>;
  const fields = (Array.isArray(pageData.fields) ? pageData.fields : []) as CmsField[];
  const rows = (Array.isArray(pageData.rows) ? pageData.rows : []) as Array<
    Record<string, unknown>
  >;
  const primaryKey = String(pageData.primary_key ?? "id");
  const record = (pageData.record ?? {}) as Record<string, unknown>;
  const pageScope = (pageData.bindings ?? {}) as BindingScope;
  const listColumns = normalize_table_columns(
    pageData.columns,
    fields.map((field) => ({ name: field.name, label: field.label || field.name }))
  ).filter((column) => column.visible);
  const userLabel = String(
    (principal as { label?: string } | undefined)?.label ?? ""
  );
  const detailPage = appPages.find(
    (entry) =>
      entry.type === "detail" &&
      entry.collection &&
      entry.collection === currentPage.collection
  );
  const listPage =
    appPages.find(
      (entry) =>
        entry.type === "list" &&
        entry.collection &&
        entry.collection === currentPage.collection
    ) ?? appPages[0];
  const customPage =
    currentPage.type === "custom"
      ? getAppPageExtension(
          String(
            currentPage.settings.extension ??
              currentPage.settings.key ??
              currentPage.slug
          )
        )
      : undefined;
  const canvasPage = currentPage.type === "canvas";
  const formPage = appPages.find(
    (entry) =>
      entry.type === "form" &&
      entry.collection &&
      entry.collection === currentPage.collection
  );
  const menuForDisplay =
    menuItems.length > 0
      ? menuItems
      : appPages.map((entry) => ({
          id: entry.id,
          app_id: entry.app_id,
          parent_id: null,
          label: entry.name,
          icon: null,
          page_id: entry.id,
          url: null,
          sort: entry.sort,
          roles: [],
          visible: true,
        }));

  const navItems = menuForDisplay.flatMap((item) => {
    const target = appPages.find((entry) => entry.id === item.page_id);
    if (!target && !item.url) return [];
    return [
      {
        id: String(item.id),
        label: item.label,
        href: previewHref(
          item.url || `/app/${currentApp.slug}/${target?.slug ?? ""}`
        ),
        active: target?.slug === currentPage.slug,
      },
    ];
  });

  const fitViewport =
    canvasPage && currentPage.settings.fit_viewport === true;
  const pageWidgets = normalize_widgets(currentPage.settings.widgets);
  const navbarOverlays = pageWidgets.flatMap((widget) => {
    if (
      widget.type !== "overlay" ||
      String(widget.props?.placement ?? "") !== "navbar"
    ) {
      return [];
    }
    return [
      {
        id: widget.id,
        title: String(widget.props?.title ?? "Overlay"),
        icon: String(widget.props?.icon ?? "panel-right"),
      },
    ];
  });

  return (
    <WidgetStateProvider>
      <div
        className={
          fitViewport
            ? "flex min-h-screen flex-col bg-background lg:h-dvh lg:overflow-hidden"
            : "min-h-screen bg-background"
        }
      >
        <AppNav
        appName={currentApp.name}
        pageName={currentPage.name}
        items={navItems}
        overlays={navbarOverlays}
        userLabel={userLabel}
        roleOptions={roleOptions.filter((role) => !role.admin_access)}
        previewRoleId={previewRole?.id ?? null}
      />

      <main
        className={
          fitViewport
            ? "min-w-0 lg:min-h-0 lg:flex-1 lg:overflow-hidden"
            : "min-w-0"
        }
      >
        <div
          className={`mx-auto w-full ${
            fitViewport
              ? "flex flex-col gap-6 max-w-none px-2 py-3 sm:px-4 lg:h-full lg:min-h-0"
              : canvasPage
                ? "space-y-6 max-w-none px-2 py-3 sm:px-4"
                : "space-y-6 max-w-6xl px-4 py-6 sm:px-8"
          }`}
        >
          <AppActions
            actions={normalize_actions(
              resolve_bindings(currentPage.settings.actions, pageScope)
            )}
            principal={principal as import("@/modules/cms/cms-types").CmsPrincipal}
            appSlug={currentApp.slug}
            pageSlug={currentPage.slug}
            csrfToken={String(pageData.csrf_token ?? "")}
            collection={currentPage.collection}
            recordKey={record[primaryKey] ? String(record[primaryKey]) : null}
            preview={previewMode}
          />

          {currentPage.type === "list" ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                  {Number(pageData.total ?? rows.length)} record
                  {Number(pageData.total ?? rows.length) === 1 ? "" : "s"}
                </p>
                {formPage ? (
                  <Link
                    href={previewHref(`/app/${currentApp.slug}/${formPage.slug}`)}
                    className="inline-flex h-9 items-center rounded-lg bg-foreground px-3 text-sm font-medium text-background"
                  >
                    New
                  </Link>
                ) : null}
              </div>
              <div className="overflow-x-auto bg-background">
                <table className="w-full text-sm">
                  <thead className="border-b border-border bg-surface-subtle text-left">
                    <tr>
                      {listColumns.map((column) => (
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
                          colSpan={Math.max(1, listColumns.length)}
                          className="px-3 py-10 text-center text-muted-foreground"
                        >
                          No records yet.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row, index) => {
                        const id = row[primaryKey] ?? index;
                        const rowScope = { ...pageScope, row, rows };
                        return (
                          <tr key={String(id)} className="border-b border-border last:border-b-0">
                            {listColumns.map((column) => {
                              const value = render_binding(
                                column.template || `{{ row.${column.field} }}`,
                                rowScope
                              );
                              return (
                                <td
                                  key={column.field}
                                  className={`max-w-64 truncate px-3 py-2 ${column_align_class(column)}`}
                                  style={
                                    column.width
                                      ? { width: column.width }
                                      : undefined
                                  }
                                >
                                  {detailPage ? (
                                    <Link
                                      href={previewHref(
                                        `/app/${currentApp.slug}/${detailPage.slug}?id=${encodeURIComponent(
                                          String(id)
                                        )}`
                                      )}
                                      className="block truncate underline-offset-2 hover:underline"
                                    >
                                      {value}
                                    </Link>
                                  ) : (
                                    value
                                  )}
                                </td>
                              );
                            })}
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
                      <Link
                        href={previewHref(
                          `/app/${currentApp.slug}/${currentPage.slug}?p=${
                            Number(pageData.current_page ?? 1) - 1
                          }`
                        )}
                        className="rounded-lg border border-border px-3 py-1"
                      >
                        Previous
                      </Link>
                    ) : null}
                    {Number(pageData.current_page ?? 1) <
                    Number(pageData.pages ?? 1) ? (
                      <Link
                        href={previewHref(
                          `/app/${currentApp.slug}/${currentPage.slug}?p=${
                            Number(pageData.current_page ?? 1) + 1
                          }`
                        )}
                        className="rounded-lg border border-border px-3 py-1"
                      >
                        Next
                      </Link>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {currentPage.type === "detail" ? (
            <section className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Link
                  href={previewHref(
                    `/app/${currentApp.slug}/${listPage?.slug ?? ""}`
                  )}
                  className="rounded-lg border border-border px-3 py-1 text-sm"
                >
                  Back
                </Link>
                {formPage ? (
                  <Link
                    href={previewHref(
                      `/app/${currentApp.slug}/${formPage.slug}?id=${encodeURIComponent(
                        String(record[primaryKey] ?? "")
                      )}`
                    )}
                    className="rounded-lg bg-foreground px-3 py-1 text-sm text-background"
                  >
                    Edit
                  </Link>
                ) : null}
                {(Array.isArray(pageData.print_formats)
                  ? pageData.print_formats
                  : []
                ).map((format) => {
                  const entry = format as { name: string; slug: string };
                  return (
                    <a
                      key={entry.slug}
                      href={`/print/${entry.slug}/${encodeURIComponent(
                        String(currentPage.collection ?? "")
                      )}/${encodeURIComponent(String(record[primaryKey] ?? ""))}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-border px-3 py-1 text-sm"
                    >
                      Print {entry.name}
                    </a>
                  );
                })}
              </div>
              <div className="divide-y divide-border overflow-hidden bg-background">
                {fields.map((field) => (
                  <div key={field.name} className="grid gap-1 px-4 py-3 sm:grid-cols-3">
                    <div className="text-xs font-medium text-muted-foreground">
                      {field.label || field.name}
                    </div>
                    <div className="sm:col-span-2 break-words text-sm">
                      {text(record[field.name])}
                    </div>
                  </div>
                ))}
              </div>
              <RecordComments
                collection={String(currentPage.collection ?? "")}
                recordKey={String(record[primaryKey] ?? "")}
                comments={(Array.isArray(pageData.comments)
                  ? pageData.comments
                  : []) as import("@/modules/flows/flow-tasks").FlowComment[]}
                apiBase="/api/xhr/app_runtime"
                csrfToken={String(pageData.csrf_token ?? "")}
              />
            </section>
          ) : null}

          {currentPage.type === "dashboard" ? (
            <section className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                    {String(pageData.page_count ?? appPages.length)}
                  </p>
                </div>
              </div>
              {(Array.isArray(pageData.reports) ? pageData.reports : []).map(
                (report, index) => (
                  <ReportPreview
                    key={index}
                    result={report as import("@/modules/reports/report-store").ReportResult}
                  />
                )
              )}
            </section>
          ) : null}

          {currentPage.type === "form" ? (
            pageData.message ? (
              <div className="bg-background p-8 text-sm text-muted-foreground">
                {String(pageData.message)}
              </div>
            ) : (
              <AppRecordForm
                appSlug={currentApp.slug}
                collection={String(currentPage.collection ?? "")}
                primaryKey={String(pageData.primary_key ?? "id")}
                fields={fields}
                record={record}
                mode={pageData.mode === "update" ? "update" : "create"}
                collections={
                  (Array.isArray(pageData.collections)
                    ? pageData.collections
                    : []) as CmsCollectionWithFields[]
                }
                listPageSlug={String(pageData.list_page_slug ?? "")}
                detailPageSlug={String(pageData.detail_page_slug ?? "")}
                pageSlug={currentPage.slug}
                csrfToken={String(pageData.csrf_token ?? "")}
                preview={previewMode}
              />
            )
          ) : null}

          {currentPage.type === "custom" ? (
            customPage ? (
              <customPage.component
                principal={
                  principal as import("@/modules/cms/cms-types").CmsPrincipal
                }
                app={currentApp}
                page={currentPage}
                data={pageData}
                queries={
                  (pageData.queries ?? {}) as Record<
                    string,
                    import("@/modules/cms/cms-apps").AppQueryResult
                  >
                }
                scope={
                  (pageData.bindings as import("../bindings").BindingScope) ?? {}
                }
              />
            ) : (
              <div className="bg-background p-8 text-sm text-muted-foreground">
                No custom page extension is registered for this page. Add one in{" "}
                <code>src/extensions</code>.
              </div>
            )
          ) : null}

          <QueryResults
            queries={
              (pageData.queries ?? {}) as Record<
                string,
                import("@/modules/cms/cms-apps").AppQueryResult
              >
            }
          />

          <div
            className={`app-canvas${fitViewport ? " fit-canvas min-h-0 lg:flex-1" : ""}`}
          >
            {render_widgets({
              widgets: pageWidgets,
              principal:
                principal as import("@/modules/cms/cms-types").CmsPrincipal,
              scope:
                (pageData.bindings as import("../bindings").BindingScope) ?? {},
              queries:
                (pageData.queries ?? {}) as Record<
                  string,
                  import("@/modules/cms/cms-apps").AppQueryResult
                >,
              reports:
                (pageData.widget_reports ?? {}) as Record<
                  string,
                  import("@/modules/reports/report-store").ReportResult
                >,
              appSlug: currentApp.slug,
              pageSlug: currentPage.slug,
              basePath: `/app/${currentApp.slug}`,
              apiBase: "/api/xhr/app_runtime",
              csrfToken: String(pageData.csrf_token ?? ""),
              settings: resolve_app_settings(currentApp.settings),
              layout: true,
            })}
          </div>
        </div>
      </main>
    </div>
    </WidgetStateProvider>
  );
}
