"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useConfirm } from "@/components/app/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { CmsAppPage, CmsAppQuery } from "@/modules/cms/cms-apps";
import type { CmsRole } from "@/modules/cms/cms-types";
import {
  APP_WIDGET_DEFINITIONS,
  app_widget_definition,
  new_app_widget,
  WIDGET_WIDTH_OPTIONS,
  type WidgetEventAction,
  type WidgetPropDefinition,
  type WidgetVisibilityCondition,
} from "@/modules/app_runtime/widget-manifest";

type ObjectRecord = Record<string, unknown>;

interface ActionRecord {
  id: string;
  label: string;
  type: "page" | "url" | "flow" | "create";
  page?: string;
  url?: string;
  flow_id?: string;
  collection?: string;
  confirm?: string;
  roles: string[];
  [key: string]: unknown;
}

function is_object(value: unknown): value is ObjectRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function as_text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function as_number(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function string_list(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

function widget_id(widget: ObjectRecord, index: number): string {
  return as_text(widget.id) || `widget_${index + 1}`;
}

function action_id(action: ObjectRecord, index: number): string {
  return as_text(action.id) || `action_${index + 1}`;
}

function widget_summary(widget: ObjectRecord): string {
  const type = as_text(widget.type, "widget");
  const props = is_object(widget.props) ? widget.props : {};
  if (type === "heading" || type === "text" || type === "button") {
    return as_text(props.text ?? props.label, type);
  }
  if (type === "metric") return as_text(props.label, "Metric");
  if (type === "query_metric" || type === "query_table" || type === "query_record") {
    return as_text(props.query, "No query");
  }
  if (type === "report") return as_text(props.report_id, "No report");
  if (type === "overlay") return as_text(props.title, "Overlay");
  if (type === "container") {
    const nested = Array.isArray(props.widgets) ? props.widgets.length : 0;
    return `${nested} widget${nested === 1 ? "" : "s"}`;
  }
  if (type === "input" || type === "select" || type === "number_input") {
    return as_text(props.label, type);
  }
  if (type === "collection_grid") {
    return as_text(props.collection, "No collection");
  }
  if (type === "cart" || type === "register") {
    return as_text(props.title, type);
  }
  if (type === "totals") return "Cart totals";
  if (type === "checkout") return as_text(props.button_label, "Checkout");
  if (type === "refund") return as_text(props.sale_id, "Refund");
  if (type === "print") return as_text(props.format, "Print");
  return type;
}

function action_summary(action: ActionRecord): string {
  if (action.type === "page") return `Page ${action.page ?? ""}`;
  if (action.type === "url") return action.url ?? "URL";
  if (action.type === "create") return action.collection ?? "Create record";
  return action.flow_id ?? "Flow";
}

function as_actions(value: unknown): ActionRecord[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(is_object)
    .map((entry, index) => {
      const type =
        entry.type === "url" ||
        entry.type === "flow" ||
        entry.type === "create"
          ? entry.type
          : "page";
      return {
        ...entry,
        id: action_id(entry, index),
        label: as_text(entry.label, "Action"),
        type,
        page: as_text(entry.page),
        url: as_text(entry.url),
        flow_id: as_text(entry.flow_id),
        collection: as_text(entry.collection),
        confirm: as_text(entry.confirm),
        roles: string_list(entry.roles),
      };
    });
}

function ActionFields({
  action,
  pages,
  roles,
  disabled,
  onChange,
}: {
  action: ActionRecord;
  pages: CmsAppPage[];
  roles: CmsRole[];
  disabled: boolean;
  onChange: (patch: Partial<ActionRecord>) => void;
}) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-3">
        <Label htmlFor={`action-label-${action.id}`}>Label</Label>
        <Input
          id={`action-label-${action.id}`}
          value={action.label}
          onChange={(event) => onChange({ label: event.target.value })}
          disabled={disabled}
        />
      </div>
      <div className="grid gap-3">
        <Label htmlFor={`action-type-${action.id}`}>Type</Label>
        <Select
          value={action.type}
          onValueChange={(value) =>
            onChange({ type: value as ActionRecord["type"] })
          }
          disabled={disabled}
        >
          <SelectTrigger className="w-full" id={`action-type-${action.id}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="page">Page</SelectItem>
            <SelectItem value="url">URL</SelectItem>
            <SelectItem value="flow">Flow</SelectItem>
            <SelectItem value="create" disabled>
              Create
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      {action.type === "page" ? (
        <div className="grid gap-3">
          <Label htmlFor={`action-page-${action.id}`}>Page</Label>
          <Select
            value={action.page || pages[0]?.slug || ""}
            onValueChange={(value) => onChange({ page: value })}
            disabled={disabled}
          >
            <SelectTrigger className="w-full" id={`action-page-${action.id}`}>
              <SelectValue placeholder="Choose a page" />
            </SelectTrigger>
            <SelectContent>
              {pages.map((page) => (
                <SelectItem key={page.id} value={page.slug}>
                  {page.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {action.type === "url" ? (
        <div className="grid gap-3">
          <Label htmlFor={`action-url-${action.id}`}>URL</Label>
          <Input
            id={`action-url-${action.id}`}
            value={action.url ?? ""}
            onChange={(event) => onChange({ url: event.target.value })}
            disabled={disabled}
          />
        </div>
      ) : null}
      {action.type === "flow" ? (
        <>
          <div className="grid gap-3">
            <Label htmlFor={`action-flow-${action.id}`}>Flow ID</Label>
            <Input
              id={`action-flow-${action.id}`}
              value={action.flow_id ?? ""}
              onChange={(event) => onChange({ flow_id: event.target.value })}
              disabled={disabled}
            />
            {action.flow_id ? (
              <a
                href={`/admin/flows/builder?id=${encodeURIComponent(action.flow_id)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 w-fit items-center rounded-lg border border-border px-3 text-xs"
              >
                Edit graph
              </a>
            ) : null}
          </div>
          <div className="grid gap-3">
            <Label htmlFor={`action-collection-${action.id}`}>Collection</Label>
            <Input
              id={`action-collection-${action.id}`}
              value={action.collection ?? ""}
              onChange={(event) => onChange({ collection: event.target.value })}
              disabled={disabled}
            />
          </div>
        </>
      ) : null}
      {action.type === "create" ? (
        <div className="grid gap-3">
          <Label htmlFor={`action-collection-${action.id}`}>Collection</Label>
          <Input
            id={`action-collection-${action.id}`}
            value={action.collection ?? ""}
            onChange={(event) => onChange({ collection: event.target.value })}
            disabled
          />
        </div>
      ) : null}
      <div className="grid gap-3">
        <Label htmlFor={`action-confirm-${action.id}`}>Confirm</Label>
        <Input
          id={`action-confirm-${action.id}`}
          value={action.confirm ?? ""}
          onChange={(event) => onChange({ confirm: event.target.value })}
          disabled={disabled}
        />
      </div>
      <div className="grid gap-3">
        <Label>Roles</Label>
        <div className="grid gap-2">
          {roles
            .filter((role) => !role.admin_access)
            .map((role) => (
              <label key={role.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={action.roles.includes(role.slug)}
                  onCheckedChange={() =>
                    onChange({
                      roles: action.roles.includes(role.slug)
                        ? action.roles.filter((slug) => slug !== role.slug)
                        : [...action.roles, role.slug],
                    })
                  }
                  disabled={disabled}
                />
                {role.name}
              </label>
            ))}
        </div>
      </div>
    </div>
  );
}

function as_event_action(value: unknown): WidgetEventAction | null {
  if (!is_object(value)) return null;
  const type = value.type;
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
    page: as_text(value.page),
    url: as_text(value.url),
    message: as_text(value.message),
    query: as_text(value.query),
    key: as_text(value.key),
    value: as_text(value.value),
    target: as_text(value.target),
    capability: as_text(value.capability),
    input: is_object(value.input) ? value.input : undefined,
    action_id: as_text(value.action_id),
    flow_id: as_text(value.flow_id),
    collection: as_text(value.collection),
    record_key: as_text(value.record_key),
  };
}

interface CapabilityCatalogItem {
  id: string;
  title: string;
  pack: string;
  input_fields: Array<{
    key: string;
    label: string;
    type?: string;
    required?: boolean;
    help?: string;
  }>;
}

function WidgetEventFields({
  id,
  action,
  label,
  pages,
  queries,
  overlays,
  disabled,
  onChange,
}: {
  id: string;
  action: WidgetEventAction | null;
  label: string;
  pages: CmsAppPage[];
  queries: CmsAppQuery[];
  overlays: Array<{ id: string; label: string }>;
  disabled: boolean;
  onChange: (action: WidgetEventAction | null) => void;
}) {
  const type = action?.type ?? "none";
  const [capabilities, setCapabilities] = useState<CapabilityCatalogItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/xhr/cms_admin/app_capability_catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })
      .then((response) => response.json())
      .then((envelope: { data?: { capabilities?: CapabilityCatalogItem[] } }) => {
        if (!cancelled) {
          setCapabilities(
            Array.isArray(envelope?.data?.capabilities)
              ? envelope.data.capabilities
              : []
          );
        }
      })
      .catch(() => {
        if (!cancelled) setCapabilities([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedCapability = capabilities.find(
    (entry) => entry.id === action?.capability
  );

  return (
    <div className="grid gap-3">
      <div className="grid gap-3">
        <Label htmlFor={`widget-event-${id}`}>{label}</Label>
        <Select
          value={type}
          onValueChange={(value) => {
            if (value === "none") {
              onChange(null);
              return;
            }
            onChange({
              type: value as WidgetEventAction["type"],
              page: pages[0]?.slug ?? "",
              url: "",
              message: "",
              query: "",
              key: "",
              value: "",
              target: overlays[0]?.id ?? "",
              capability: "",
              input: {},
              action_id: "",
              flow_id: "",
            });
          }}
          disabled={disabled}
        >
          <SelectTrigger className="w-full" id={`widget-event-${id}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">None</SelectItem>
            <SelectItem value="page">Page</SelectItem>
            <SelectItem value="url">URL</SelectItem>
            <SelectItem value="toast">Toast</SelectItem>
            <SelectItem value="query">Query</SelectItem>
            <SelectItem value="set_state">Set state</SelectItem>
            <SelectItem value="overlay">Overlay</SelectItem>
            <SelectItem value="close_overlay">Close overlay</SelectItem>
            <SelectItem value="capability">Capability</SelectItem>
            <SelectItem value="action">Action</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {action?.type === "page" ? (
        <div className="grid gap-3">
          <Label htmlFor={`widget-event-page-${id}`}>Page</Label>
          <Select
            value={action.page || pages[0]?.slug || ""}
            onValueChange={(value) => onChange({ ...action, page: value })}
            disabled={disabled}
          >
            <SelectTrigger className="w-full" id={`widget-event-page-${id}`}>
              <SelectValue placeholder="Choose a page" />
            </SelectTrigger>
            <SelectContent>
              {pages.map((page) => (
                <SelectItem key={page.id} value={page.slug}>
                  {page.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {action?.type === "url" ? (
        <div className="grid gap-3">
          <Label htmlFor={`widget-event-url-${id}`}>URL</Label>
          <Input
            id={`widget-event-url-${id}`}
            value={action.url ?? ""}
            onChange={(event) => onChange({ ...action, url: event.target.value })}
            disabled={disabled}
          />
        </div>
      ) : null}
      {action?.type === "toast" ? (
        <div className="grid gap-3">
          <Label htmlFor={`widget-event-message-${id}`}>Message</Label>
          <Input
            id={`widget-event-message-${id}`}
            value={action.message ?? ""}
            onChange={(event) =>
              onChange({ ...action, message: event.target.value })
            }
            disabled={disabled}
          />
        </div>
      ) : null}
      {action?.type === "query" ? (
        <div className="grid gap-3">
          <Label htmlFor={`widget-event-query-${id}`}>Query</Label>
          <Select
            value={action.query || queries[0]?.name || ""}
            onValueChange={(value) => onChange({ ...action, query: value })}
            disabled={disabled}
          >
            <SelectTrigger className="w-full" id={`widget-event-query-${id}`}>
              <SelectValue placeholder="Choose a query" />
            </SelectTrigger>
            <SelectContent>
              {queries.map((query) => (
                <SelectItem key={query.id} value={query.name}>
                  {query.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {action?.type === "set_state" ? (
        <>
          <div className="grid gap-3">
            <Label htmlFor={`widget-event-key-${id}`}>Key</Label>
            <Input
              id={`widget-event-key-${id}`}
              value={action.key ?? ""}
              onChange={(event) => onChange({ ...action, key: event.target.value })}
              disabled={disabled}
            />
          </div>
          <div className="grid gap-3">
            <Label htmlFor={`widget-event-value-${id}`}>Value</Label>
            <Input
              id={`widget-event-value-${id}`}
              value={action.value ?? ""}
              onChange={(event) =>
                onChange({ ...action, value: event.target.value })
              }
              disabled={disabled}
            />
          </div>
        </>
      ) : null}
      {action?.type === "overlay" ? (
        <div className="grid gap-3">
          <Label htmlFor={`widget-event-target-${id}`}>Overlay</Label>
          <Select
            value={action.target || overlays[0]?.id || ""}
            onValueChange={(value) => onChange({ ...action, target: value })}
            disabled={disabled}
          >
            <SelectTrigger className="w-full" id={`widget-event-target-${id}`}>
              <SelectValue placeholder="Choose an overlay" />
            </SelectTrigger>
            <SelectContent>
              {overlays.map((overlay) => (
                <SelectItem key={overlay.id} value={overlay.id}>
                  {overlay.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {action?.type === "capability" ? (
        <>
          <div className="grid gap-3">
            <Label htmlFor={`widget-event-capability-${id}`}>Capability</Label>
            <Select
              value={action.capability ?? ""}
              onValueChange={(value) =>
                onChange({ ...action, capability: value, input: {} })
              }
              disabled={disabled}
            >
              <SelectTrigger
                className="w-full"
                id={`widget-event-capability-${id}`}
              >
                <SelectValue placeholder="Choose a capability" />
              </SelectTrigger>
              <SelectContent>
                {capabilities.map((entry) => (
                  <SelectItem key={entry.id} value={entry.id}>
                    {entry.pack} · {entry.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {selectedCapability?.input_fields.map((field) => (
            <div key={field.key} className="grid gap-3">
              <Label htmlFor={`widget-event-input-${id}-${field.key}`}>
                {field.label}
                {field.required ? " *" : ""}
              </Label>
              <Input
                id={`widget-event-input-${id}-${field.key}`}
                value={
                  typeof action.input?.[field.key] === "string"
                    ? String(action.input[field.key])
                    : action.input?.[field.key] === undefined
                      ? ""
                      : JSON.stringify(action.input[field.key])
                }
                placeholder={field.help ?? `{{ state.${field.key} }}`}
                onChange={(event) => {
                  let value: unknown = event.target.value;
                  if (field.type === "json") {
                    try {
                      value = JSON.parse(event.target.value);
                    } catch {
                      value = event.target.value;
                    }
                  }
                  onChange({
                    ...action,
                    input: { ...(action.input ?? {}), [field.key]: value },
                  });
                }}
                disabled={disabled}
              />
            </div>
          ))}
        </>
      ) : null}
      {action?.type === "action" ? (
        <>
          <div className="grid gap-3">
            <Label htmlFor={`widget-event-action-${id}`}>Action ID</Label>
            <Input
              id={`widget-event-action-${id}`}
              value={action.action_id ?? ""}
              onChange={(event) =>
                onChange({ ...action, action_id: event.target.value })
              }
              disabled={disabled}
            />
          </div>
          <div className="grid gap-3">
            <Label htmlFor={`widget-event-flow-${id}`}>Flow ID</Label>
            <Input
              id={`widget-event-flow-${id}`}
              value={action.flow_id ?? ""}
              onChange={(event) =>
                onChange({ ...action, flow_id: event.target.value })
              }
              disabled={disabled}
            />
          </div>
          <div className="grid gap-3">
            <Label htmlFor={`widget-event-collection-${id}`}>Collection</Label>
            <Input
              id={`widget-event-collection-${id}`}
              value={action.collection ?? ""}
              onChange={(event) =>
                onChange({ ...action, collection: event.target.value })
              }
              disabled={disabled}
            />
          </div>
          <div className="grid gap-3">
            <Label htmlFor={`widget-event-record-${id}`}>Record key</Label>
            <Input
              id={`widget-event-record-${id}`}
              value={action.record_key ?? ""}
              onChange={(event) =>
                onChange({ ...action, record_key: event.target.value })
              }
              disabled={disabled}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}

function as_visibility(value: unknown): WidgetVisibilityCondition | null {
  if (!is_object(value)) return null;
  const operator = value.operator;
  if (
    operator !== "eq" &&
    operator !== "neq" &&
    operator !== "contains" &&
    operator !== "empty" &&
    operator !== "not_empty"
  ) {
    return null;
  }
  return {
    key: as_text(value.key),
    operator,
    value: as_text(value.value),
  };
}

function WidgetVisibilityFields({
  id,
  condition,
  disabled,
  onChange,
}: {
  id: string;
  condition: WidgetVisibilityCondition | null;
  disabled: boolean;
  onChange: (condition: WidgetVisibilityCondition | null) => void;
}) {
  const operator = condition?.operator ?? "none";
  return (
    <div className="grid gap-3">
      <div className="grid gap-3">
        <Label htmlFor={`widget-visibility-${id}`}>Visible</Label>
        <Select
          value={operator}
          onValueChange={(value) => {
            if (value === "none") {
              onChange(null);
              return;
            }
            onChange({
              key: condition?.key ?? "",
              operator: value as WidgetVisibilityCondition["operator"],
              value: condition?.value ?? "",
            });
          }}
          disabled={disabled}
        >
          <SelectTrigger className="w-full" id={`widget-visibility-${id}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Always</SelectItem>
            <SelectItem value="eq">Equals</SelectItem>
            <SelectItem value="neq">Not equals</SelectItem>
            <SelectItem value="contains">Contains</SelectItem>
            <SelectItem value="empty">Empty</SelectItem>
            <SelectItem value="not_empty">Not empty</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {condition ? (
        <>
          <div className="grid gap-3">
            <Label htmlFor={`widget-visibility-key-${id}`}>State key</Label>
            <Input
              id={`widget-visibility-key-${id}`}
              value={condition.key}
              onChange={(event) =>
                onChange({ ...condition, key: event.target.value })
              }
              disabled={disabled}
            />
          </div>
          {condition.operator === "eq" ||
          condition.operator === "neq" ||
          condition.operator === "contains" ? (
            <div className="grid gap-3">
              <Label htmlFor={`widget-visibility-value-${id}`}>Value</Label>
              <Input
                id={`widget-visibility-value-${id}`}
                value={condition.value ?? ""}
                onChange={(event) =>
                  onChange({ ...condition, value: event.target.value })
                }
                disabled={disabled}
              />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function JsonPropField({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: unknown;
  disabled: boolean;
  onChange: (value: unknown) => void;
}) {
  const [text, setText] = useState(() =>
    JSON.stringify(value ?? null, null, 2)
  );
  const invalid = (() => {
    try {
      JSON.parse(text);
      return false;
    } catch {
      return true;
    }
  })();
  return (
    <div className="grid gap-3">
      <Label htmlFor={id}>JSON</Label>
      <Textarea
        id={id}
        rows={7}
        value={text}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          try {
            onChange(JSON.parse(next));
          } catch {
            /* keep local text until it becomes valid */
          }
        }}
        className="font-mono text-xs"
        aria-invalid={invalid || undefined}
        disabled={disabled}
      />
      {invalid ? <p className="text-xs text-destructive">Invalid JSON</p> : null}
    </div>
  );
}

function WidgetPropField({
  definition,
  value,
  disabled,
  queries,
  reports,
  collections,
  onChange,
}: {
  definition: WidgetPropDefinition;
  value: unknown;
  disabled: boolean;
  queries: CmsAppQuery[];
  reports: Array<{ id: string; name: string }>;
  collections: Array<{ name: string; label: string }>;
  onChange: (value: unknown) => void;
}) {
  const id = `widget-prop-${definition.key}`;
  if (definition.kind === "json") {
    return (
      <JsonPropField
        id={id}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
    );
  }
  if (definition.kind === "boolean") {
    return (
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={Boolean(value)}
          onCheckedChange={(checked) => onChange(Boolean(checked))}
          disabled={disabled}
        />
        {definition.label}
      </label>
    );
  }
  if (definition.kind === "number") {
    return (
      <div className="grid gap-3">
        <Label htmlFor={id}>{definition.label}</Label>
        <Input
          id={id}
          type="number"
          value={value === undefined || value === null ? "" : String(value)}
          onChange={(event) => onChange(as_number(event.target.value, 0))}
          disabled={disabled}
        />
      </div>
    );
  }
  if (definition.kind === "textarea") {
    return (
      <div className="grid gap-3">
        <Label htmlFor={id}>{definition.label}</Label>
        <Textarea
          id={id}
          rows={4}
          value={as_text(value)}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        />
      </div>
    );
  }
  if (definition.kind === "select") {
    const options =
      definition.source === "queries"
        ? queries.map((query) => ({
            value: query.name,
            label: query.name,
          }))
        : definition.source === "reports"
          ? reports.map((report) => ({
              value: report.id,
              label: report.name,
            }))
          : definition.options ?? [];
    if (options.length === 0) {
      return (
        <div className="grid gap-3">
          <Label htmlFor={id}>{definition.label}</Label>
          <Input
            id={id}
            value={as_text(value)}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
          />
        </div>
      );
    }
    return (
      <div className="grid gap-3">
        <Label htmlFor={id}>{definition.label}</Label>
        <Select
          value={as_text(value) || undefined}
          onValueChange={onChange}
          disabled={disabled}
        >
          <SelectTrigger className="w-full" id={id}>
            <SelectValue placeholder="Choose" />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      <Label htmlFor={id}>{definition.label}</Label>
      {definition.source === "collections" ? (
        <Select
          value={as_text(value) || "__none"}
          onValueChange={(next) =>
            onChange(next === "__none" ? "" : next)
          }
          disabled={disabled}
        >
          <SelectTrigger className="w-full" id={id}>
            <SelectValue placeholder="Choose a collection" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none">None</SelectItem>
            {collections.map((collection) => (
              <SelectItem key={collection.name} value={collection.name}>
                {collection.label || collection.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          id={id}
          value={as_text(value)}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        />
      )}
    </div>
  );
}

export function PageDesigner({
  settings,
  onChange,
  pages,
  queries,
  reports,
  roles,
  collections = [],
  disabled = false,
  mode = "page",
}: {
  settings: ObjectRecord;
  onChange: (settings: ObjectRecord) => void;
  pages: CmsAppPage[];
  queries: CmsAppQuery[];
  reports: Array<{ id: string; name: string }>;
  roles: CmsRole[];
  collections?: Array<{ name: string; label: string }>;
  disabled?: boolean;
  mode?: "page" | "container";
}) {
  const { confirm, dialog } = useConfirm();
  const is_container = mode === "container";
  const [editingWidget, setEditingWidget] = useState<string | null>(null);
  const [editingAction, setEditingAction] = useState<string | null>(null);
  const [newType, setNewType] = useState("heading");
  const [widgetQuery, setWidgetQuery] = useState("");
  const [draggingWidget, setDraggingWidget] = useState<number | null>(null);

  const widgets = useMemo(
    () =>
      (Array.isArray(settings.widgets) ? settings.widgets : []).filter(
        is_object
      ),
    [settings.widgets]
  );
  const actions = useMemo(
    () => as_actions(settings.actions),
    [settings.actions]
  );
  const overlays = useMemo(
    () =>
      widgets
        .map((widget, index) => {
          if (as_text(widget.type) !== "overlay") return null;
          const props = is_object(widget.props) ? widget.props : {};
          return {
            id: widget_id(widget, index),
            label: as_text(props.title, "Overlay"),
          };
        })
        .filter(
          (entry): entry is { id: string; label: string } => entry !== null
        ),
    [widgets]
  );

  const setWidgets = (next: ObjectRecord[]) => {
    onChange({ ...settings, widgets: next });
  };
  const setActions = (next: ActionRecord[]) => {
    onChange({ ...settings, actions: next });
  };

  const addWidget = () => {
    const widget = new_app_widget(newType);
    setWidgets([...widgets, widget]);
    setEditingWidget(widget.id);
  };

  const moveWidget = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= widgets.length) return;
    const next = [...widgets];
    [next[index], next[target]] = [next[target], next[index]];
    setWidgets(next);
  };

  const reorderWidget = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= widgets.length) return;
    const next = [...widgets];
    const [moved] = next.splice(from, 1);
    if (!moved) return;
    next.splice(to, 0, moved);
    setWidgets(next);
  };

  const removeWidget = async (index: number) => {
    const widget = widgets[index];
    const type = app_widget_definition(as_text(widget.type))?.label ?? "widget";
    const approved = await confirm({
      title: "Delete widget?",
      description: `The ${type} widget will be removed from this page.`,
      confirmLabel: "Delete",
      tone: "destructive",
    });
    if (!approved) return;
    setWidgets(widgets.filter((_, entry) => entry !== index));
    if (editingWidget === widget_id(widget, index)) setEditingWidget(null);
  };

  const updateWidget = (
    index: number,
    patch: (widget: ObjectRecord) => ObjectRecord
  ) => {
    setWidgets(widgets.map((widget, entry) => (entry === index ? patch(widget) : widget)));
  };

  const addAction = () => {
    const action: ActionRecord = {
      id: `action_${Math.random().toString(36).slice(2, 10)}`,
      label: "Action",
      type: "page",
      page: pages[0]?.slug ?? "",
      roles: [],
    };
    setActions([...actions, action]);
    setEditingAction(action.id);
  };

  const moveAction = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= actions.length) return;
    const next = [...actions];
    [next[index], next[target]] = [next[target], next[index]];
    setActions(next);
  };

  const removeAction = async (index: number) => {
    const action = actions[index];
    const approved = await confirm({
      title: "Delete action?",
      description: `The ${action.label} action will be removed from this page.`,
      confirmLabel: "Delete",
      tone: "destructive",
    });
    if (!approved) return;
    setActions(actions.filter((_, entry) => entry !== index));
    if (editingAction === action.id) setEditingAction(null);
  };

  return (
    <div className="grid gap-4">
      {dialog}
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Canvas</h3>
          <p className="text-xs text-muted-foreground">
            Drag blocks to move. Use − and + to resize.
          </p>
        </div>
        {widgets.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Add a widget to start positioning it.
          </p>
        ) : (
          <div
            className="grid grid-cols-12 auto-rows-[32px] gap-1 border border-border bg-background p-2"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              if (draggingWidget === null) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const x = Math.max(
                0,
                Math.min(11, Math.floor(((event.clientX - rect.left) / rect.width) * 12))
              );
              const y = Math.max(
                0,
                Math.floor((event.clientY - rect.top) / 33)
              );
              updateWidget(draggingWidget, (current) => {
                const layout = is_object(current.layout)
                  ? { ...current.layout }
                  : {};
                const width = Math.max(1, as_number(layout.w, 4));
                layout.x = x;
                layout.y = y;
                layout.w = Math.min(width, 12 - x);
                return { ...current, layout };
              });
              setDraggingWidget(null);
            }}
          >
            {widgets.map((widget, index) => {
              const layout = is_object(widget.layout) ? widget.layout : {};
              const x = Math.max(0, Math.min(11, as_number(layout.x, 0)));
              const y = Math.max(0, as_number(layout.y, 0));
              const w = Math.max(1, Math.min(12 - x, as_number(layout.w, 4)));
              const h = Math.max(1, Math.min(8, as_number(layout.h, 2)));
              const cellStyle = {
                gridColumn: `${x + 1} / span ${w}`,
                gridRow: `${y + 1} / span ${h}`,
              };
              return (
                <div
                  key={`canvas-${widget_id(widget, index)}`}
                  draggable={!disabled}
                  onDragStart={() => setDraggingWidget(index)}
                  onDragEnd={() => setDraggingWidget(null)}
                  className={`relative cursor-grab overflow-hidden border border-border bg-surface-subtle px-2 py-1 text-xs ${
                    draggingWidget === index ? "opacity-60" : ""
                  }`}
                  style={cellStyle}
                >
                  <div className="truncate font-medium">
                    {app_widget_definition(as_text(widget.type))?.label ??
                      as_text(widget.type, "Widget")}
                  </div>
                  <div className="truncate text-muted-foreground">
                    {widget_summary(widget)}
                  </div>
                  <div
                    role="button"
                    tabIndex={-1}
                    aria-label="Resize widget"
                    title="Resize widget"
                    className="absolute bottom-0 right-0 size-3 cursor-nwse-resize border border-border bg-control"
                    onPointerDown={(event) => {
                      if (disabled) return;
                      event.preventDefault();
                      event.stopPropagation();
                      const rect =
                        event.currentTarget.parentElement?.getBoundingClientRect();
                      if (!rect) return;
                      const startX = event.clientX;
                      const startY = event.clientY;
                      const startW = w;
                      const startH = h;
                      const cellW = rect.width / Math.max(1, w);
                      const cellH = rect.height / Math.max(1, h);
                      const onMove = (move: PointerEvent) => {
                        const nextW = Math.max(
                          1,
                          Math.min(12 - x, startW + Math.round((move.clientX - startX) / cellW))
                        );
                        const nextH = Math.max(
                          1,
                          Math.min(8, startH + Math.round((move.clientY - startY) / cellH))
                        );
                        updateWidget(index, (current) => {
                          const layout = is_object(current.layout)
                            ? { ...current.layout }
                            : {};
                          layout.w = nextW;
                          layout.h = nextH;
                          return { ...current, layout };
                        });
                      };
                      const onUp = () => {
                        window.removeEventListener("pointermove", onMove);
                      };
                      window.addEventListener("pointermove", onMove);
                      window.addEventListener("pointerup", onUp, { once: true });
                      window.addEventListener("pointercancel", onUp, {
                        once: true,
                      });
                    }}
                  />
                  <div className="absolute bottom-1 right-5 flex gap-1">
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="outline"
                      aria-label="Narrower"
                      onClick={() =>
                        updateWidget(index, (current) => {
                          const next = is_object(current.layout)
                            ? { ...current.layout }
                            : {};
                          next.w = Math.max(1, as_number(next.w, 4) - 1);
                          return { ...current, layout: next };
                        })
                      }
                      disabled={disabled || w <= 1}
                    >
                      −
                    </Button>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="outline"
                      aria-label="Wider"
                      onClick={() =>
                        updateWidget(index, (current) => {
                          const next = is_object(current.layout)
                            ? { ...current.layout }
                            : {};
                          next.w = Math.min(
                            12 - as_number(next.x, 0),
                            as_number(next.w, 4) + 1
                          );
                          return { ...current, layout: next };
                        })
                      }
                      disabled={disabled || w >= 12}
                    >
                      +
                    </Button>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="outline"
                      aria-label="Shorter"
                      onClick={() =>
                        updateWidget(index, (current) => {
                          const next = is_object(current.layout)
                            ? { ...current.layout }
                            : {};
                          next.h = Math.max(1, as_number(next.h, 2) - 1);
                          return { ...current, layout: next };
                        })
                      }
                      disabled={disabled || h <= 1}
                    >
                      ↑
                    </Button>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="outline"
                      aria-label="Taller"
                      onClick={() =>
                        updateWidget(index, (current) => {
                          const next = is_object(current.layout)
                            ? { ...current.layout }
                            : {};
                          next.h = Math.min(8, as_number(next.h, 2) + 1);
                          return { ...current, layout: next };
                        })
                      }
                      disabled={disabled || h >= 8}
                    >
                      ↓
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Widgets</h3>
          <div className="flex items-center gap-2">
            <Input
              value={widgetQuery}
              onChange={(event) => setWidgetQuery(event.target.value)}
              placeholder="Search widgets"
              className="h-8 w-40"
            />
            <Select
              value={newType}
              onValueChange={setNewType}
              disabled={disabled}
            >
              <SelectTrigger size="sm" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {APP_WIDGET_DEFINITIONS.filter((definition) =>
                  `${definition.label} ${definition.type} ${definition.category ?? ""}`
                    .toLowerCase()
                    .includes(widgetQuery.trim().toLowerCase())
                ).map((definition) => (
                  <SelectItem key={definition.type} value={definition.type}>
                    {definition.category
                      ? `${definition.category} · ${definition.label}`
                      : definition.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              onClick={addWidget}
              disabled={disabled}
            >
              <Plus className="size-3.5" />
              Widget
            </Button>
          </div>
        </div>
        {widgets.length === 0 ? (
          <p className="text-sm text-muted-foreground">No widgets.</p>
        ) : (
          <div className="grid gap-2">
            {widgets.map((widget, index) => {
              const id = widget_id(widget, index);
              const type = as_text(widget.type, "text");
              const definition = app_widget_definition(type);
              const props = is_object(widget.props) ? widget.props : {};
              const selected = editingWidget === id;
              return (
                <div
                  key={id}
                  draggable={!disabled}
                  onDragStart={() => setDraggingWidget(index)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    if (event.dataTransfer) {
                      event.dataTransfer.dropEffect = "move";
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (draggingWidget !== null) {
                      reorderWidget(draggingWidget, index);
                    }
                    setDraggingWidget(null);
                  }}
                  onDragEnd={() => setDraggingWidget(null)}
                  className={`border border-border bg-background p-3 ${
                    draggingWidget === index ? "opacity-60" : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <GripVertical
                      className="size-3.5 shrink-0 cursor-grab text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="text-sm font-medium">
                      {definition?.label ?? type}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      {widget_summary(widget)}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Move up"
                        title="Move up"
                        onClick={() => moveWidget(index, -1)}
                        disabled={disabled || index === 0}
                      >
                        <ArrowUp className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Move down"
                        title="Move down"
                        onClick={() => moveWidget(index, 1)}
                        disabled={disabled || index === widgets.length - 1}
                      >
                        <ArrowDown className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Edit widget"
                        title="Edit widget"
                        onClick={() => setEditingWidget(selected ? null : id)}
                        disabled={disabled}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Delete widget"
                        title="Delete widget"
                        onClick={() => void removeWidget(index)}
                        disabled={disabled}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                  {selected ? (
                    <div className="mt-3 grid gap-3">
                      {definition ? (
                        definition.props.map((prop) =>
                          prop.key === "widgets" && type === "container" ? (
                            <div
                              key={`${id}-${prop.key}`}
                              className="grid gap-3 border border-border bg-background p-3"
                            >
                              <Label>Nested canvas</Label>
                              <PageDesigner
                                mode="container"
                                settings={{
                                  widgets: Array.isArray(props.widgets)
                                    ? props.widgets
                                    : [],
                                }}
                                onChange={(next) =>
                                  updateWidget(index, (current) => ({
                                    ...current,
                                    props: {
                                      ...(is_object(current.props)
                                        ? current.props
                                        : {}),
                                      widgets: Array.isArray(next.widgets)
                                        ? next.widgets
                                        : [],
                                    },
                                  }))
                                }
                                pages={pages}
                                queries={queries}
                                reports={reports}
                                roles={roles}
                                collections={collections}
                                disabled={disabled}
                              />
                            </div>
                          ) : (
                            <WidgetPropField
                              key={`${id}-${prop.key}`}
                              definition={prop}
                              value={props[prop.key]}
                              disabled={disabled}
                              queries={queries}
                              reports={reports}
                              collections={collections}
                              onChange={(value) =>
                                updateWidget(index, (current) => ({
                                  ...current,
                                  props: {
                                    ...(is_object(current.props)
                                      ? current.props
                                      : {}),
                                    [prop.key]: value,
                                  },
                                }))
                              }
                            />
                          )
                        )
                      ) : (
                        <JsonPropField
                          key={`${id}-props`}
                          id={`widget-props-${id}`}
                          value={props}
                          disabled={disabled}
                          onChange={(value) =>
                            updateWidget(index, (current) => ({
                              ...current,
                              props: is_object(value) ? value : {},
                            }))
                          }
                        />
                      )}
                      <div className="grid gap-3">
                        <Label htmlFor={`widget-width-${id}`}>Width</Label>
                        <Select
                          value={
                            is_object(widget.layout)
                              ? as_text(widget.layout.width, "full")
                              : "full"
                          }
                          onValueChange={(value) =>
                            updateWidget(index, (current) => ({
                              ...current,
                              layout: {
                                ...(is_object(current.layout) ? current.layout : {}),
                                width: value,
                              },
                            }))
                          }
                          disabled={disabled}
                        >
                          <SelectTrigger className="w-full" id={`widget-width-${id}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {WIDGET_WIDTH_OPTIONS.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-3">
                        <Label>Canvas</Label>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {[
                            ["x", "Start"],
                            ["w", "Span"],
                            ["y", "Row"],
                            ["h", "Height"],
                          ].map(([key, label]) => (
                            <div key={key} className="grid gap-1">
                              <Label
                                htmlFor={`widget-${key}-${id}`}
                                className="text-xs text-muted-foreground"
                              >
                                {label}
                              </Label>
                              <Input
                                id={`widget-${key}-${id}`}
                                type="number"
                                min={key === "w" || key === "h" ? 1 : 0}
                                max={
                                  key === "x"
                                    ? 11
                                    : key === "w"
                                      ? 12
                                      : undefined
                                }
                                value={
                                  is_object(widget.layout) &&
                                  widget.layout[key] !== undefined &&
                                  widget.layout[key] !== null
                                    ? String(widget.layout[key])
                                    : ""
                                }
                                onChange={(event) => {
                                  const raw = event.target.value;
                                  updateWidget(index, (current) => {
                                    const layout = is_object(current.layout)
                                      ? { ...current.layout }
                                      : {};
                                    if (raw === "") delete layout[key];
                                    else layout[key] = Number(raw);
                                    return { ...current, layout };
                                  });
                                }}
                                disabled={disabled}
                              />
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="grid gap-1">
                            <Label
                              htmlFor={`widget-md-span-${id}`}
                              className="text-xs text-muted-foreground"
                            >
                              Tablet span
                            </Label>
                            <Input
                              id={`widget-md-span-${id}`}
                              type="number"
                              min={1}
                              max={12}
                              value={
                                is_object(widget.layout) &&
                                is_object(widget.layout.breakpoints) &&
                                is_object(widget.layout.breakpoints.md) &&
                                widget.layout.breakpoints.md.w !== undefined
                                  ? String(widget.layout.breakpoints.md.w)
                                  : ""
                              }
                              onChange={(event) => {
                                const raw = event.target.value;
                                updateWidget(index, (current) => {
                                  const layout = is_object(current.layout)
                                    ? { ...current.layout }
                                    : {};
                                  const breakpoints = is_object(
                                    layout.breakpoints
                                  )
                                    ? { ...layout.breakpoints }
                                    : {};
                                  const md = is_object(breakpoints.md)
                                    ? { ...breakpoints.md }
                                    : {};
                                  if (raw === "") delete md.w;
                                  else md.w = Number(raw);
                                  breakpoints.md = md;
                                  layout.breakpoints = breakpoints;
                                  return { ...current, layout };
                                });
                              }}
                              disabled={disabled}
                            />
                          </div>
                          <div className="grid gap-1">
                            <Label
                              htmlFor={`widget-sm-span-${id}`}
                              className="text-xs text-muted-foreground"
                            >
                              Mobile span
                            </Label>
                            <Input
                              id={`widget-sm-span-${id}`}
                              type="number"
                              min={1}
                              max={12}
                              value={
                                is_object(widget.layout) &&
                                is_object(widget.layout.breakpoints) &&
                                is_object(widget.layout.breakpoints.sm) &&
                                widget.layout.breakpoints.sm.w !== undefined
                                  ? String(widget.layout.breakpoints.sm.w)
                                  : ""
                              }
                              onChange={(event) => {
                                const raw = event.target.value;
                                updateWidget(index, (current) => {
                                  const layout = is_object(current.layout)
                                    ? { ...current.layout }
                                    : {};
                                  const breakpoints = is_object(
                                    layout.breakpoints
                                  )
                                    ? { ...layout.breakpoints }
                                    : {};
                                  const sm = is_object(breakpoints.sm)
                                    ? { ...breakpoints.sm }
                                    : {};
                                  if (raw === "") delete sm.w;
                                  else sm.w = Number(raw);
                                  breakpoints.sm = sm;
                                  layout.breakpoints = breakpoints;
                                  return { ...current, layout };
                                });
                              }}
                              disabled={disabled}
                            />
                          </div>
                        </div>
                      </div>
                      <WidgetVisibilityFields
                        id={id}
                        condition={
                          is_object(widget.visibility)
                            ? as_visibility(widget.visibility)
                            : null
                        }
                        disabled={disabled}
                        onChange={(condition) =>
                          updateWidget(index, (current) => ({
                            ...current,
                            visibility: condition ?? null,
                          }))
                        }
                      />
                      <WidgetEventFields
                        id={id}
                        action={
                          is_object(widget.events)
                            ? as_event_action(
                                widget.events[
                                  type === "input" || type === "select"
                                    ? "onChange"
                                    : "onClick"
                                ]
                              )
                            : null
                        }
                        label={
                          type === "input" || type === "select"
                            ? "On change"
                            : "On click"
                        }
                        pages={pages}
                        queries={queries}
                        overlays={overlays}
                        disabled={disabled}
                        onChange={(action) =>
                          updateWidget(index, (current) => ({
                            ...current,
                            events: {
                              ...(is_object(current.events) ? current.events : {}),
                              [type === "input" || type === "select"
                                ? "onChange"
                                : "onClick"]: action ?? undefined,
                            },
                          }))
                        }
                      />
                      <WidgetEventFields
                        id={`${id}-load`}
                        action={
                          is_object(widget.events)
                            ? as_event_action(widget.events.onLoad)
                            : null
                        }
                        label="On load"
                        pages={pages}
                        queries={queries}
                        overlays={overlays}
                        disabled={disabled}
                        onChange={(action) =>
                          updateWidget(index, (current) => ({
                            ...current,
                            events: {
                              ...(is_object(current.events) ? current.events : {}),
                              onLoad: action ?? undefined,
                            },
                          }))
                        }
                      />
                      {type === "input" ? (
                        <WidgetEventFields
                          id={`${id}-submit`}
                          action={
                            is_object(widget.events)
                              ? as_event_action(widget.events.onSubmit)
                              : null
                          }
                          label="On submit"
                          pages={pages}
                          queries={queries}
                          overlays={overlays}
                          disabled={disabled}
                          onChange={(action) =>
                            updateWidget(index, (current) => ({
                              ...current,
                              events: {
                                ...(is_object(current.events) ? current.events : {}),
                                onSubmit: action ?? undefined,
                              },
                            }))
                          }
                        />
                      ) : null}
                      <WidgetEventFields
                        id={`${id}-error`}
                        action={
                          is_object(widget.events)
                            ? as_event_action(widget.events.onError)
                            : null
                        }
                        label="On error"
                        pages={pages}
                        queries={queries}
                        overlays={overlays}
                        disabled={disabled}
                        onChange={(action) =>
                          updateWidget(index, (current) => ({
                            ...current,
                            events: {
                              ...(is_object(current.events) ? current.events : {}),
                              onError: action ?? undefined,
                            },
                          }))
                        }
                      />
                      <div className="grid gap-3">
                        <Label>Roles</Label>
                        <div className="grid gap-2">
                          {roles
                            .filter((role) => !role.admin_access)
                            .map((role) => {
                              const widgetRoles = string_list(widget.roles);
                              return (
                                <label
                                  key={role.id}
                                  className="flex items-center gap-2 text-sm"
                                >
                                  <Checkbox
                                    checked={widgetRoles.includes(role.slug)}
                                    onCheckedChange={() =>
                                      updateWidget(index, (current) => {
                                        const currentRoles = string_list(current.roles);
                                        return {
                                          ...current,
                                          roles: currentRoles.includes(role.slug)
                                            ? currentRoles.filter((slug) => slug !== role.slug)
                                            : [...currentRoles, role.slug],
                                        };
                                      })
                                    }
                                    disabled={disabled}
                                  />
                                  {role.name}
                                </label>
                              );
                            })}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {is_container ? null : (
      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Actions</h3>
          <Button
            size="sm"
            variant="outline"
            onClick={addAction}
            disabled={disabled}
          >
            <Plus className="size-3.5" />
            Action
          </Button>
        </div>
        {actions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No actions.</p>
        ) : (
          <div className="grid gap-2">
            {actions.map((action, index) => (
              <div
                key={action.id}
                className="border border-border bg-background p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{action.label}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {action_summary(action)}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Move action up"
                      title="Move action up"
                      onClick={() => moveAction(index, -1)}
                      disabled={disabled || index === 0}
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Move action down"
                      title="Move action down"
                      onClick={() => moveAction(index, 1)}
                      disabled={disabled || index === actions.length - 1}
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Edit action"
                      title="Edit action"
                      onClick={() =>
                        setEditingAction(editingAction === action.id ? null : action.id)
                      }
                      disabled={disabled}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Delete action"
                      title="Delete action"
                      onClick={() => void removeAction(index)}
                      disabled={disabled}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
                {editingAction === action.id ? (
                  <div className="mt-3">
                    <ActionFields
                      action={action}
                      pages={pages}
                      roles={roles}
                      disabled={disabled}
                      onChange={(patch) =>
                        setActions(
                          actions.map((entry, entryIndex) =>
                            entryIndex === index
                              ? { ...entry, ...patch }
                              : entry
                          )
                        )
                      }
                    />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
