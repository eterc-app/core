import { QueryResults } from "./views/query-results";
import { WidgetActionButton } from "./views/widget-action-button";
import { WidgetEventSurface } from "./views/widget-event-surface";
import { WidgetLoadEvent } from "./views/widget-load-event";
import { InputWidget, SelectWidget } from "./views/input-widget";
import { WidgetOverlay } from "./views/widget-overlay";
import { WidgetVisibility } from "./views/widget-visibility";
import { StateTextWidget } from "./views/state-text-widget";
import {
  CartWidget,
  CheckoutWidget,
  CollectionGridWidget,
  NumberInputWidget,
  PrintWidget,
  RefundWidget,
  RegisterWidget,
  TotalsWidget,
  type WidgetContext,
} from "./views/commerce-widgets";
import { AiChatWidget } from "./views/ai-chat-widget";
import { GenericFormWidget } from "./views/generic-form-widget";
import {
  FileStateWidget,
  SignatureWidget,
} from "./views/state-input-widgets";
import {
  ApprovalWidget,
  CommentThreadWidget,
  TaskListWidget,
} from "./views/workflow-widgets";
import { render_binding, resolve_bindings, protect_state_bindings, type BindingScope } from "./bindings";
import { BoundText } from "./views/client-bound";
import { getAppWidgetExtension } from "./extensions";
import { ReportPreview } from "@/modules/cms_admin/views/reports";
import { get_report, run_report, type ReportResult } from "@/modules/reports/report-store";
import { z } from "zod";
import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import type { AppQueryResult } from "@/modules/cms/cms-apps";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import {
  APP_WIDGET_TYPES,
  type AppWidgetType,
  type WidgetEventAction,
  type WidgetVisibilityCondition,
} from "./widget-manifest";
import type { AppRuntimeSettings } from "./app-settings";

export { APP_WIDGET_TYPES, type AppWidgetType } from "./widget-manifest";

export interface AppWidget {
  id: string;
  type: string;
  props: Record<string, unknown>;
  roles: string[];
  events: Record<string, unknown>;
  visibility: Record<string, unknown> | null;
  layout: Record<string, unknown>;
}

export const app_widget_schema = z.object({
  id: z.string().optional(),
  type: z.string().min(1),
  props: z.record(z.string(), z.unknown()).optional(),
  roles: z.array(z.string()).optional(),
  events: z.record(z.string(), z.unknown()).optional(),
  visibility: z.record(z.string(), z.unknown()).nullable().optional(),
  layout: z.record(z.string(), z.unknown()).optional(),
});

function string(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}

function number(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function normalize_widgets(value: unknown): AppWidget[] {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (entry): entry is Record<string, unknown> =>
        Boolean(entry) && typeof entry === "object" && !Array.isArray(entry)
    )
    .flatMap((entry, index) => {
      const validated = app_widget_schema.safeParse(entry);
      if (!validated.success) return [];
      const value = validated.data;
      const type = string(value.type);
      if (
        !APP_WIDGET_TYPES.includes(type as AppWidgetType) &&
        !getAppWidgetExtension(type)
      ) {
        return [];
      }
      return [
        {
          id: string(value.id) || `widget_${index + 1}`,
          type: APP_WIDGET_TYPES.includes(type as AppWidgetType)
            ? (type as AppWidgetType)
            : type,
          props:
            value.props &&
            typeof value.props === "object" &&
            !Array.isArray(value.props)
              ? (value.props as Record<string, unknown>)
              : {},
          roles: Array.isArray(value.roles)
            ? value.roles.filter((role): role is string => typeof role === "string")
            : [],
          events:
            value.events &&
            typeof value.events === "object" &&
            !Array.isArray(value.events)
              ? (value.events as Record<string, unknown>)
              : {},
          visibility:
            value.visibility &&
            typeof value.visibility === "object" &&
            !Array.isArray(value.visibility)
              ? (value.visibility as Record<string, unknown>)
              : null,
          layout:
            value.layout &&
            typeof value.layout === "object" &&
            !Array.isArray(value.layout)
              ? (value.layout as Record<string, unknown>)
              : {},
        },
      ];
    });
}

function sanitize_html(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "")
    .replace(/javascript:/gi, "");
}

function widget_event_action(value: unknown): WidgetEventAction | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const action = value as Record<string, unknown>;
  const type = action.type;
  if (
    type !== "page" &&
    type !== "url" &&
    type !== "toast" &&
    type !== "query" &&
    type !== "set_state" &&
    type !== "overlay" &&
    type !== "close_overlay" &&
    type !== "capability" &&
    type !== "action"
  ) {
    return null;
  }
  return {
    type,
    page: typeof action.page === "string" ? action.page : undefined,
    url: typeof action.url === "string" ? action.url : undefined,
    message: typeof action.message === "string" ? action.message : undefined,
    query: typeof action.query === "string" ? action.query : undefined,
    key: typeof action.key === "string" ? action.key : undefined,
    value: typeof action.value === "string" ? action.value : undefined,
    target: typeof action.target === "string" ? action.target : undefined,
    capability:
      typeof action.capability === "string" ? action.capability : undefined,
    input:
      action.input && typeof action.input === "object" && !Array.isArray(action.input)
        ? (action.input as Record<string, unknown>)
        : undefined,
    action_id:
      typeof action.action_id === "string" ? action.action_id : undefined,
    flow_id: typeof action.flow_id === "string" ? action.flow_id : undefined,
    collection:
      typeof action.collection === "string" ? action.collection : undefined,
    record_key:
      typeof action.record_key === "string" ? action.record_key : undefined,
  };
}

function widget_visibility(value: unknown): WidgetVisibilityCondition | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const condition = value as Record<string, unknown>;
  const key = typeof condition.key === "string" ? condition.key : "";
  const operator = condition.operator;
  if (
    !key ||
    (operator !== "eq" &&
      operator !== "neq" &&
      operator !== "contains" &&
      operator !== "empty" &&
      operator !== "not_empty")
  ) {
    return null;
  }
  return {
    key,
    operator,
    value:
      typeof condition.value === "string" ? condition.value : undefined,
  };
}

function widget_width_class(layout: Record<string, unknown>): string {
  switch (layout.width) {
    case "half":
      return "col-span-12 md:col-span-6";
    case "third":
      return "col-span-12 md:col-span-6 lg:col-span-4";
    case "two_thirds":
      return "col-span-12 lg:col-span-8";
    default:
      return "col-span-12";
  }
}

function layout_number(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

function widget_canvas_layout(
  layout: Record<string, unknown>
): { className: string; style: Record<string, string> } | null {
  const x = layout_number(layout.x);
  const w = layout_number(layout.w);
  if (x === null || w === null) return null;
  const y = layout_number(layout.y);
  const h = layout_number(layout.h);
  const style: Record<string, string> = {
    "--wg-start": String(Math.max(0, Math.min(11, x)) + 1),
    "--wg-span": String(Math.max(1, Math.min(12, w))),
  };
  if (y !== null) style["--wg-row"] = String(Math.max(0, y) + 1);
  if (h !== null) style["--wg-rowspan"] = String(Math.max(1, h));
  const breakpoints =
    layout.breakpoints && typeof layout.breakpoints === "object"
      ? (layout.breakpoints as Record<string, unknown>)
      : {};
  for (const key of ["md", "sm"] as const) {
    const entry =
      breakpoints[key] && typeof breakpoints[key] === "object"
        ? (breakpoints[key] as Record<string, unknown>)
        : null;
    if (!entry) continue;
    const entryX = layout_number(entry.x);
    const entryW = layout_number(entry.w);
    if (entryX !== null) {
      style[`--wg-start-${key}`] = String(
        Math.max(0, Math.min(11, entryX)) + 1
      );
    }
    if (entryW !== null) {
      style[`--wg-span-${key}`] = String(Math.max(1, Math.min(12, entryW)));
    }
    const entryY = layout_number(entry.y);
    const entryH = layout_number(entry.h);
    if (entryY !== null) {
      style[`--wg-row-${key}`] = String(Math.max(0, entryY) + 1);
    }
    if (entryH !== null) {
      style[`--wg-rowspan-${key}`] = String(Math.max(1, entryH));
    }
  }
  return { className: "canvas-widget", style };
}

export function render_widgets(input: {
  widgets: AppWidget[];
  principal: CmsPrincipal;
  scope: BindingScope;
  queries: Record<string, AppQueryResult>;
  reports?: Record<string, ReportResult>;
  appSlug: string;
  pageSlug: string;
  basePath: string;
  apiBase: string;
  csrfToken: string;
  settings?: AppRuntimeSettings;
  layout?: boolean;
}) {
  const {
    principal,
    scope,
    queries,
    reports = {},
    appSlug,
    pageSlug,
    basePath,
    apiBase,
    csrfToken,
    settings,
  } = input;
  const widgetContext: WidgetContext = {
    appSlug,
    pageSlug,
    basePath,
    apiBase,
    csrfToken,
    settings,
  };
  const visible = input.widgets.filter((widget) => {
    if (principal.role.admin_access) return true;
    if (widget.roles.length === 0) return true;
    return (
      widget.roles.includes(principal.role.slug) ||
      widget.roles.includes(String(principal.role.id))
    );
  });
  return visible.map((widget) => {
    const props = (
      widget.type === "state_text"
        ? widget.props
        : resolve_bindings(protect_state_bindings(widget.props), scope)
    ) as Record<string, unknown>;
    const rawColumns = widget.props?.columns;
    const resolvedColumns = Array.isArray(rawColumns)
      ? rawColumns
      : props.columns;
    const rawNested = widget.props?.widgets;
    const nestedWidgets = Array.isArray(rawNested) ? rawNested : props.widgets;
    const events = resolve_bindings(
      protect_state_bindings(widget.events ?? {}),
      scope
    ) as Record<string, unknown>;
    const visibilityValue = widget_visibility(
      resolve_bindings(protect_state_bindings(widget.visibility ?? {}), scope)
    );
    const errorAction = widget_event_action(events.onError);
    const content = (() => {
    switch (widget.type) {
      case "heading": {
        const level = Math.max(1, Math.min(6, number(props.level, 2)));
        const Tag = `h${level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
        return (
          <Tag key={widget.id} className="text-xl font-semibold">
            <BoundText value={props.text} />
          </Tag>
        );
      }
      case "text":
        return (
          <p key={widget.id} className="whitespace-pre-wrap text-sm text-muted-foreground">
            <BoundText value={props.text} />
          </p>
        );
      case "metric":
        return (
          <div key={widget.id} className="bg-background p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <BoundText value={props.label ?? "Metric"} />
            </p>
            <p className="mt-2 text-3xl font-semibold">
              <BoundText value={props.value ?? "0"} />
            </p>
          </div>
        );
      case "query_metric": {
        const queryName = string(props.query);
        const result = queries[queryName];
        return (
          <div key={widget.id} className="bg-background p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <BoundText value={props.label ?? queryName ?? "Metric"} />
            </p>
            <p className="mt-2 text-3xl font-semibold">
              {result ? result.total : "—"}
            </p>
          </div>
        );
      }
      case "data_table":
      case "query_table":
      case "query_record": {
        const queryName = string(props.query);
        const result = queries[queryName];
        if (!result) return null;
        return (
          <div key={widget.id}>
            <QueryResults
              queries={{ [queryName]: result }}
              columns={resolvedColumns}
              scope={scope}
            />
          </div>
        );
      }
      case "card": {
        const href = string(props.href);
        const body = (
          <>
            <h3 className="text-base font-semibold">
              <BoundText value={props.title} />
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              <BoundText value={props.text} />
            </p>
          </>
        );
        return href ? (
          <a
            key={widget.id}
            href={href}
            className="bg-background p-5 transition-colors hover:border-foreground/30"
          >
            {body}
          </a>
        ) : (
          <div key={widget.id} className="bg-background p-5">
            {body}
          </div>
        );
      }
      case "columns": {
        const items = Array.isArray(props.items)
          ? (props.items as Array<Record<string, unknown>>)
          : [];
        return (
          <div key={widget.id} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, index) => (
              <div key={index} className="bg-background p-5">
                <h3 className="text-base font-semibold">
                  <BoundText value={item.title} />
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  <BoundText value={item.text} />
                </p>
              </div>
            ))}
          </div>
        );
      }
      case "container": {
        const nested = normalize_widgets(
          Array.isArray(nestedWidgets) ? nestedWidgets : []
        );
        const padding = Math.max(0, Math.min(64, number(props.padding, 0)));
        const gap = Math.max(0, Math.min(64, number(props.gap, 24)));
        return (
          <div
            key={widget.id}
            className="app-canvas"
            style={{
              padding: `${padding}px`,
              gap: `${gap}px`,
              ...(padding >= 0 ? {} : {}),
            }}
          >
            {render_widgets({
              widgets: nested,
              principal,
              scope,
              queries,
              reports,
              appSlug,
              pageSlug,
              basePath,
              apiBase,
              csrfToken,
              settings,
              layout: true,
            })}
          </div>
        );
      }
      case "grid": {
        const nested = normalize_widgets(
          Array.isArray(nestedWidgets) ? nestedWidgets : []
        );
        const columns = Math.max(1, Math.min(4, number(props.columns, 2)));
        return (
          <div
            key={widget.id}
            className={`grid gap-4 ${
              columns === 1
                ? "grid-cols-1"
                : columns === 2
                  ? "sm:grid-cols-2"
                  : columns === 3
                    ? "sm:grid-cols-2 lg:grid-cols-3"
                    : "sm:grid-cols-2 lg:grid-cols-4"
            }`}
          >
            {render_widgets({
              widgets: nested,
              principal,
              scope,
              queries,
              reports,
              appSlug,
              pageSlug,
              basePath,
              apiBase,
              csrfToken,
              settings,
            })}
          </div>
        );
      }
      case "chart":
      case "report": {
        const reportId = string(props.report_id);
        const report = reports[reportId];
        return report ? (
          <div key={widget.id}>
            <ReportPreview result={report} />
          </div>
        ) : null;
      }
      case "spacer":
        return (
          <div
            key={widget.id}
            style={{ height: `${Math.max(4, Math.min(240, number(props.height, 32)))}px` }}
          />
        );
      case "button": {
        const href = string(props.href);
        const event = widget_event_action(events.onClick);
        const label = props.label ?? "Open";
        if (event) {
          return (
            <WidgetActionButton
              key={widget.id}
              label={label}
              href={href}
              action={event}
              errorAction={errorAction}
              appSlug={appSlug}
              pageSlug={pageSlug}
              basePath={basePath}
              apiBase={apiBase}
              csrfToken={csrfToken}
            />
          );
        }
        const className =
          "inline-flex h-9 items-center justify-center rounded-lg border border-border bg-control px-3 text-sm font-medium text-foreground";
        if (!href) {
          return (
            <span key={widget.id} className={className}>
              <BoundText value={label} />
            </span>
          );
        }
        if (/^(?:https?:)?\/\//.test(href)) {
          return (
            <a
              key={widget.id}
              href={href}
              target="_blank"
              rel="noreferrer"
              className={className}
            >
              <BoundText value={label} />
            </a>
          );
        }
        return (
          <Link key={widget.id} href={href} className={className}>
            <BoundText value={label} />
          </Link>
        );
      }
      case "divider":
        return <hr key={widget.id} className="border-border" />;
      case "input":
        return (
          <InputWidget
            key={widget.id}
            id={widget.id}
            name={string(props.name, widget.id)}
            label={string(props.label, "Input")}
            value={string(props.value)}
            action={widget_event_action(events.onChange)}
            submitAction={widget_event_action(events.onSubmit)}
            errorAction={errorAction}
            context={{ appSlug, pageSlug, basePath, apiBase, csrfToken }}
          />
        );
      case "select":
        return (
          <SelectWidget
            key={widget.id}
            id={widget.id}
            name={string(props.name, widget.id)}
            label={string(props.label, "Select")}
            value={string(props.value)}
            options={props.options}
            action={widget_event_action(events.onChange)}
            errorAction={errorAction}
            context={{ appSlug, pageSlug, basePath, apiBase, csrfToken }}
          />
        );
      case "number_input":
        return <NumberInputWidget key={widget.id} props={props} />;
      case "collection_grid":
        return (
          <CollectionGridWidget
            key={widget.id}
            props={props}
            context={widgetContext}
          />
        );
      case "cart":
        return <CartWidget key={widget.id} props={props} context={widgetContext} />;
      case "totals":
        return <TotalsWidget key={widget.id} props={props} context={widgetContext} />;
      case "checkout":
        return (
          <CheckoutWidget
            key={widget.id}
            props={props}
            context={widgetContext}
          />
        );
      case "register":
        return (
          <RegisterWidget
            key={widget.id}
            props={props}
            context={widgetContext}
          />
        );
      case "refund":
        return (
          <RefundWidget
            key={widget.id}
            props={props}
            context={widgetContext}
          />
        );
      case "print":
        return <PrintWidget key={widget.id} props={props} />;
      case "overlay": {
        const nested = normalize_widgets(
          Array.isArray(nestedWidgets) ? nestedWidgets : []
        );
        return (
          <WidgetOverlay
            key={widget.id}
            id={widget.id}
            title={string(props.title, "Overlay")}
            trigger={string(props.trigger)}
            placement={string(props.placement)}
          >
            {render_widgets({
              widgets: nested,
              principal,
              scope,
              queries,
              reports,
              appSlug,
              pageSlug,
              basePath,
              apiBase,
              csrfToken,
              settings,
            })}
          </WidgetOverlay>
        );
      }
      case "state_text":
        return (
          <StateTextWidget
            key={widget.id}
            text={string(props.text, "{{ state.value }}")}
          />
        );
      case "ai_chat":
        return (
          <AiChatWidget
            key={widget.id}
            props={props}
            context={widgetContext}
          />
        );
      case "stat_group": {
        const items = Array.isArray(props.items) ? props.items : [];
        return (
          <div
            key={widget.id}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            {items.map((item, index) => {
              const entry =
                item && typeof item === "object"
                  ? (item as Record<string, unknown>)
                  : {};
              return (
                <div
                  key={`${widget.id}-${index}`}
                  className="border border-border bg-background p-3"
                >
                  <p className="text-xs text-muted-foreground">
                    {string(entry.label, "Metric")}
                  </p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">
                    {string(entry.value, "0")}
                  </p>
                </div>
              );
            })}
          </div>
        );
      }
      case "record_header": {
        return (
          <div key={widget.id} className="border border-border bg-background p-4">
            <h2 className="text-xl font-semibold">
              {string(props.title, "Record")}
            </h2>
            {string(props.subtitle) ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {string(props.subtitle)}
              </p>
            ) : null}
          </div>
        );
      }
      case "search":
      case "filter_bar": {
        return (
          <InputWidget
            key={widget.id}
            id={widget.id}
            name={string(props.state_key, "search")}
            label={string(props.placeholder, "Search")}
            value=""
            action={errorAction}
            submitAction={events.onSubmit ? widget_event_action(events.onSubmit) : null}
            errorAction={errorAction}
            context={widgetContext}
          />
        );
      }
      case "image": {
        const src = string(props.src);
        return src ? (
          <img
            key={widget.id}
            src={src}
            alt={string(props.alt)}
            className="w-full border border-border object-cover"
            style={{ height: Math.max(40, Math.min(900, number(props.height, 240))) }}
          />
        ) : null;
      }
      case "form":
        return (
          <GenericFormWidget
            key={widget.id}
            props={props}
            context={widgetContext}
          />
        );
      case "kanban": {
        const rows = queries[string(props.query)]?.rows ?? [];
        const groupBy = string(props.group_by, "status");
        const titleField = string(props.title_field, "name");
        const groups = new Map<string, Array<Record<string, unknown>>>();
        for (const row of rows) {
          const key = String(row[groupBy] ?? "—");
          groups.set(key, [...(groups.get(key) ?? []), row]);
        }
        return (
          <div key={widget.id} className="grid gap-3 sm:grid-cols-3">
            {[...groups.entries()].map(([group, entries]) => (
              <div key={group} className="border border-border bg-background p-2">
                <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                  {group}
                </p>
                <div className="grid gap-2">
                  {entries.map((row, index) => (
                    <div
                      key={String(row.id ?? index)}
                      className="border border-border bg-surface-subtle p-2 text-sm"
                    >
                      {String(row[titleField] ?? row.id ?? "Record")}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        );
      }
      case "calendar": {
        const rows = queries[string(props.query)]?.rows ?? [];
        const dateField = string(props.date_field, "date");
        const titleField = string(props.title_field, "name");
        return (
          <div key={widget.id} className="grid gap-2">
            {rows.map((row, index) => (
              <div
                key={String(row.id ?? index)}
                className="flex items-center justify-between border border-border bg-background px-3 py-2 text-sm"
              >
                <span>{String(row[titleField] ?? row.id ?? "Record")}</span>
                <span className="text-xs text-muted-foreground">
                  {String(row[dateField] ?? "")}
                </span>
              </div>
            ))}
          </div>
        );
      }
      case "timeline": {
        const rows = queries[string(props.query)]?.rows ?? [];
        const dateField = string(props.date_field, "created_at");
        const titleField = string(props.title_field, "name");
        const sorted = [...rows].sort((a, b) =>
          String(b[dateField] ?? "").localeCompare(String(a[dateField] ?? ""))
        );
        return (
          <div key={widget.id} className="grid gap-3 border-l border-border pl-4">
            {sorted.map((row, index) => (
              <div key={String(row.id ?? index)} className="relative">
                <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-foreground" />
                <p className="text-sm font-medium">
                  {String(row[titleField] ?? row.id ?? "Record")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {String(row[dateField] ?? "")}
                </p>
              </div>
            ))}
          </div>
        );
      }
      case "relation_list": {
        const rows = queries[string(props.query)]?.rows ?? [];
        const titleField = string(props.title_field, "name");
        const subtitleField = string(props.subtitle_field);
        return (
          <div key={widget.id} className="divide-y divide-border border border-border bg-background">
            {rows.map((row, index) => (
              <div key={String(row.id ?? index)} className="px-3 py-2 text-sm">
                <p className="font-medium">
                  {String(row[titleField] ?? row.id ?? "Record")}
                </p>
                {subtitleField ? (
                  <p className="text-xs text-muted-foreground">
                    {String(row[subtitleField] ?? "")}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        );
      }
      case "activity_feed": {
        const rows = queries[string(props.query)]?.rows ?? [];
        const textField = string(props.text_field, "body");
        const dateField = string(props.date_field, "created_at");
        return (
          <div key={widget.id} className="grid gap-2">
            {rows.map((row, index) => (
              <div
                key={String(row.id ?? index)}
                className="border border-border bg-background p-2 text-sm"
              >
                <p>{String(row[textField] ?? "")}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {String(row[dateField] ?? "")}
                </p>
              </div>
            ))}
          </div>
        );
      }
      case "file_upload":
        return (
          <FileStateWidget
            key={widget.id}
            label={string(props.label, "Upload")}
            stateKey={string(props.state_key, "file")}
          />
        );
      case "signature": {
        return (
          <SignatureWidget
            key={widget.id}
            label={string(props.label, "Signature")}
            stateKey={string(props.state_key, "signature")}
          />
        );
      }
      case "map": {
        const latitude = string(props.latitude);
        const longitude = string(props.longitude);
        return latitude && longitude ? (
          <a
            key={widget.id}
            href={`https://www.openstreetmap.org/?mlat=${encodeURIComponent(latitude)}&mlon=${encodeURIComponent(longitude)}#map=15/${encodeURIComponent(latitude)}/${encodeURIComponent(longitude)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center rounded-lg border border-border bg-control px-3 text-sm"
          >
            {string(props.label, "Location")}
          </a>
        ) : null;
      }
      case "qrcode": {
        const value = string(props.value);
        const size = Math.max(40, Math.min(400, number(props.size, 160)));
        return value ? (
          <img
            key={widget.id}
            src={`https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(value)}`}
            alt={value}
            width={size}
            height={size}
            className="border border-border bg-background"
          />
        ) : null;
      }
      case "approval":
        return (
          <ApprovalWidget
            key={widget.id}
            props={props}
            context={widgetContext}
          />
        );
      case "task_list":
        return (
          <TaskListWidget
            key={widget.id}
            props={props}
            context={widgetContext}
          />
        );
      case "comment_thread":
        return (
          <CommentThreadWidget
            key={widget.id}
            props={props}
            context={widgetContext}
          />
        );
      case "html_embed":
      case "html":
        return (
          <div
            key={widget.id}
            dangerouslySetInnerHTML={{
              __html: sanitize_html(render_binding(string(props.html), scope)),
            }}
          />
        );
      default:
        {
          const extension = getAppWidgetExtension(widget.type);
          if (extension) {
            return (
              <div key={widget.id}>
                {extension.render({
                  props,
                  scope,
                  principal,
                  queries,
                })}
              </div>
            );
          }
        }
        return null;
    }
    })();
    const action = widget_event_action(events.onClick);
    const loadAction = widget_event_action(events.onLoad);
    const visibility = visibilityValue;
    let node = visibility ? (
      <WidgetVisibility condition={visibility}>{content}</WidgetVisibility>
    ) : (
      content
    );
    if (loadAction) {
      node = (
        <WidgetLoadEvent
          action={loadAction}
          errorAction={errorAction}
          appSlug={appSlug}
          pageSlug={pageSlug}
          basePath={basePath}
          apiBase={apiBase}
          csrfToken={csrfToken}
        >
          {node}
        </WidgetLoadEvent>
      );
    }
    if (
      !action ||
      widget.type === "button" ||
      widget.type === "input" ||
      widget.type === "select" ||
      widget.type === "overlay"
    ) {
      const surface = node;
      if (
        input.layout &&
        widget.type === "overlay" &&
        string(props.placement) === "navbar"
      ) {
        return <Fragment key={widget.id}>{surface}</Fragment>;
      }
      if (input.layout) {
        const canvas = widget_canvas_layout(widget.layout);
        return (
          <div
            key={widget.id}
            className={`min-w-0 ${
              canvas ? canvas.className : widget_width_class(widget.layout)
            }`}
            style={canvas?.style as CSSProperties | undefined}
          >
            {surface}
          </div>
        );
      }
      return <Fragment key={widget.id}>{surface}</Fragment>;
    }
    const surface = (
      <WidgetEventSurface
        action={action}
        errorAction={errorAction}
        appSlug={appSlug}
        pageSlug={pageSlug}
        basePath={basePath}
        apiBase={apiBase}
        csrfToken={csrfToken}
      >
        {node}
      </WidgetEventSurface>
    );
    if (input.layout) {
      const canvas = widget_canvas_layout(widget.layout);
      return (
        <div
          key={widget.id}
          className={`min-w-0 ${
            canvas ? canvas.className : widget_width_class(widget.layout)
          }`}
          style={canvas?.style as CSSProperties | undefined}
        >
          {surface}
        </div>
      );
    }
    return <Fragment key={widget.id}>{surface}</Fragment>;
  });
}

export async function load_widget_reports(
  widgets: AppWidget[],
  principal: CmsPrincipal
): Promise<Record<string, ReportResult>> {
  const ids = new Set<string>();
  const visit = (list: AppWidget[]) => {
    for (const widget of list) {
      if (widget.type === "report") {
        const id = String(widget.props.report_id ?? "").trim();
        if (id) ids.add(id);
      }
      if (widget.type === "grid" && Array.isArray(widget.props.widgets)) {
        visit(normalize_widgets(widget.props.widgets));
      }
      if (widget.type === "overlay" && Array.isArray(widget.props.widgets)) {
        visit(normalize_widgets(widget.props.widgets));
      }
    }
  };
  visit(widgets);
  const results: Record<string, ReportResult> = {};
  for (const id of ids) {
    try {
      results[id] = await run_report({
        report: await get_report(id),
        principal,
      });
    } catch {
      /* report hidden or unavailable */
    }
  }
  return results;
}
