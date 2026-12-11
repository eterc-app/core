import type { EtViewProps } from "@/engine/views-registry";
import Link from "next/link";
import type { ReactNode } from "react";
import type {
  CmsApp,
  CmsAppMenuItem,
  CmsAppPage,
} from "@/modules/cms/cms-apps";
import type { CmsCollectionWithFields, CmsField } from "@/modules/cms/cms-types";
import { AppRecordForm } from "@/modules/app_runtime/views/record-form";
import { RecordComments } from "@/modules/app_runtime/views/record-comments";
import { app_menu_href } from "@/modules/app_runtime/page-data";
import { QueryResults } from "@/modules/app_runtime/views/query-results";
import { ReportPreview } from "@/modules/cms_admin/views/reports";
import { AppActions } from "@/modules/app_runtime/views/app-actions";
import { normalize_actions } from "@/modules/app_runtime/actions";
import {
  normalize_widgets,
  render_widgets,
} from "@/modules/app_runtime/widgets";
import { getAppPageExtension } from "@/modules/app_runtime/extensions";
import { resolve_app_settings } from "@/modules/app_runtime/app-settings";
import { WidgetStateProvider } from "@/modules/app_runtime/views/widget-state";
import {
  render_binding,
  resolve_bindings,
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
      const encoded = JSON.stringify(value);
      return encoded.length > 120 ? `${encoded.slice(0, 120)}…` : encoded;
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function RuntimeLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const external = /^(?:https?:)?\/\//.test(href) || /^(?:mailto|tel):/.test(href);
  if (external) {
    return (
      <a href={href} className={className} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export default function PortalPage({
  app,
  pages,
  menu,
  page,
  data,
  principal,
  notifications,
}: EtViewProps) {
  const currentApp = app as CmsApp;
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
    (principal as { label?: string } | undefined)?.label ?? "Portal user"
  );
  const basePath = `/portal/${currentApp.slug}`;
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
  const formPage = appPages.find(
    (entry) =>
      entry.type === "form" &&
      entry.collection &&
      entry.collection === currentPage.collection
  );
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
  const unread = Number(
    (notifications as { unread?: number } | undefined)?.unread ?? 0
  );

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
          <Link href="/portal" className="text-sm font-semibold">
            {currentApp.name}
          </Link>
          <nav className="order-3 flex w-full gap-2 overflow-x-auto md:order-2 md:w-auto">
            {menuItems.map((item) => {
              const href = app_menu_href(item, appPages, basePath);
              const active = item.page_id === currentPage.id;
              return (
                <RuntimeLink
                  key={item.id}
                  href={href}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs ${
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.label}
                </RuntimeLink>
              );
            })}
          </nav>
          <div className="ml-auto order-2 flex items-center gap-3 text-xs text-muted-foreground md:order-3">
            <Link href="/portal/tasks" className="hover:text-foreground">
              Tasks
            </Link>
            <Link
              href="/portal/tasks?tab=notifications"
              className="hover:text-foreground"
            >
              {unread > 0 ? `Notifications (${unread})` : "Notifications"}
            </Link>
            <span className="max-w-40 truncate">{userLabel}</span>
            <a href="/portal/logout" className="hover:text-foreground">
              Sign out
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-8">
        <header>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {currentApp.name}
          </p>
          <h1 className="mt-1 text-2xl font-semibold">{currentPage.name}</h1>
        </header>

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
          apiBase="/api/xhr/portal"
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
                  href={`${basePath}/${formPage.slug}`}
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
                        Nothing here yet.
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
                                    href={`${basePath}/${detailPage.slug}?id=${encodeURIComponent(
                                      String(id)
                                    )}`}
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
                      href={`${basePath}/${currentPage.slug}?p=${
                        Number(pageData.current_page ?? 1) - 1
                      }`}
                      className="rounded-lg border border-border px-3 py-1"
                    >
                      Previous
                    </Link>
                  ) : null}
                  {Number(pageData.current_page ?? 1) <
                  Number(pageData.pages ?? 1) ? (
                    <Link
                      href={`${basePath}/${currentPage.slug}?p=${
                        Number(pageData.current_page ?? 1) + 1
                      }`}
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
                href={`${basePath}/${listPage?.slug ?? ""}`}
                className="rounded-lg border border-border px-3 py-1 text-sm"
              >
                Back
              </Link>
              {formPage ? (
                <Link
                  href={`${basePath}/${formPage.slug}?id=${encodeURIComponent(
                    String(record[primaryKey] ?? "")
                  )}`}
                  className="rounded-lg bg-foreground px-3 py-1 text-sm text-background"
                >
                  Edit
                </Link>
              ) : null}
            </div>
            <div className="divide-y divide-border overflow-hidden bg-background">
              {fields.map((field) => (
                <div key={field.name} className="grid gap-1 px-4 py-3 sm:grid-cols-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    {field.label || field.name}
                  </div>
                  <div className="break-words text-sm sm:col-span-2">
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
              apiBase="/api/xhr/portal"
              csrfToken={String(pageData.csrf_token ?? "")}
              audience="portal"
              appSlug={currentApp.slug}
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
              audience="portal"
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
                (pageData.bindings as import("@/modules/app_runtime/bindings").BindingScope) ??
                {}
              }
            />
          ) : (
            <div className="bg-background p-8 text-sm text-muted-foreground">
              No custom page extension is registered for this page.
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

        <WidgetStateProvider>
          <div className="app-canvas">
            {render_widgets({
              widgets: normalize_widgets(currentPage.settings.widgets),
              principal:
                principal as import("@/modules/cms/cms-types").CmsPrincipal,
              scope:
                (pageData.bindings as import("@/modules/app_runtime/bindings").BindingScope) ??
                {},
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
              basePath: `/portal/${currentApp.slug}`,
              apiBase: "/api/xhr/portal",
              csrfToken: String(pageData.csrf_token ?? ""),
              settings: resolve_app_settings(currentApp.settings),
              layout: true,
            })}
          </div>
        </WidgetStateProvider>
      </main>
    </div>
  );
}
