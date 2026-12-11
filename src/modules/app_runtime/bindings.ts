import { evaluate_formula, FormulaError } from "@/modules/cms/cms-formula";
import type {
  CmsApp,
  CmsAppPage,
  AppQueryResult,
} from "@/modules/cms/cms-apps";
import type { CmsPrincipal } from "@/modules/cms/cms-types";

export type BindingScope = Record<string, unknown>;

const BINDING_PATTERN = /\{\{\s*([^{}]+?)\s*\}\}/g;
const STATE_TOKEN_PATTERN = /\{\{\s*state\.([A-Za-z0-9_]+)\s*\}\}/g;
const STATE_SENTINEL_PATTERN = /__ETER_STATE_([A-Za-z0-9_]+)__/g;
const DOLLAR_PREFIX = /\$(user|portal|params|page|app|record|rows|data|queries|state|env|trigger|last)\b/g;

function normalize_expression(expression: string): string {
  return expression.trim().replace(DOLLAR_PREFIX, "$1");
}

function as_text(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }
  return String(value);
}

function apply_filter(value: unknown, filter: string): unknown {
  const [name, argument] = filter.split(":").map((part) => part.trim());
  switch (name) {
    case "upper":
      return as_text(value).toUpperCase();
    case "lower":
      return as_text(value).toLowerCase();
    case "number": {
      const number = Number(value);
      return Number.isFinite(number)
        ? new Intl.NumberFormat(undefined, {
            maximumFractionDigits: 2,
          }).format(number)
        : "";
    }
    case "currency": {
      const number = Number(value);
      if (!Number.isFinite(number)) return "";
      try {
        return new Intl.NumberFormat(undefined, {
          style: "currency",
          currency: (argument || "USD").replace(/^["']|["']$/g, "").toUpperCase(),
        }).format(number);
      } catch {
        return number.toFixed(2);
      }
    }
    case "date": {
      const date =
        typeof value === "number"
          ? new Date(value < 10_000_000_000 ? value * 1000 : value)
          : new Date(String(value));
      if (Number.isNaN(date.getTime())) return "";
      return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        ...(argument === "datetime" ? { timeStyle: "short" } : {}),
      }).format(date);
    }
    case "json":
      return JSON.stringify(value, null, 2);
    case "default":
      return value === null || value === undefined || value === ""
        ? (argument ?? "").replace(/^["']|["']$/g, "")
        : value;
    default:
      return value;
  }
}

function resolve_path(expression: string, scope: BindingScope): unknown {
  const parts = expression.split(".");
  if (parts.length === 0) return null;
  let value: unknown = scope;
  for (const part of parts) {
    if (!part) return null;
    if (
      value === null ||
      value === undefined ||
      (typeof value !== "object" && !Array.isArray(value))
    ) {
      return null;
    }
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

export function evaluate_expression(
  expression: string,
  scope: BindingScope
): unknown {
  const [rawExpression, ...filters] = expression.split("|");
  try {
    const normalized = normalize_expression(rawExpression ?? "");
    const pathOnly = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/.test(
      normalized.trim()
    );
    let value: unknown = pathOnly
      ? resolve_path(normalized.trim(), scope)
      : evaluate_formula(normalized, scope);
    for (const filter of filters) {
      value = apply_filter(value, filter);
    }
    return value;
  } catch (error) {
    if (error instanceof FormulaError) return null;
    return null;
  }
}

/** Resolve a string containing `{{ expression }}` bindings. */
export function render_binding(
  template: string,
  scope: BindingScope
): string {
  return template.replace(BINDING_PATTERN, (_, expression: string) => {
    const value = evaluate_expression(expression, scope);
    return as_text(value);
  });
}

/** Replace state bindings with sentinels so server-side resolution leaves them intact. */
export function protect_state_bindings(value: unknown): unknown {
  if (typeof value === "string") {
    return value.replace(
      STATE_TOKEN_PATTERN,
      (_, key: string) => `__ETER_STATE_${key}__`
    );
  }
  if (Array.isArray(value)) return value.map(protect_state_bindings);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        protect_state_bindings(entry),
      ])
    );
  }
  return value;
}

/** Resolve state sentinels on the client using current widget state. */
export function resolve_state_bindings(
  value: unknown,
  state: Record<string, unknown>
): unknown {
  if (typeof value === "string") {
    return value.replace(STATE_SENTINEL_PATTERN, (_, key: string) => {
      const entry = state[key];
      return entry === null || entry === undefined ? "" : String(entry);
    });
  }
  if (Array.isArray(value)) {
    return value.map((entry) => resolve_state_bindings(entry, state));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        resolve_state_bindings(entry, state),
      ])
    );
  }
  return value;
}
export function resolve_bindings(
  value: unknown,
  scope: BindingScope
): unknown {
  if (typeof value === "string") {
    const matches = [...value.matchAll(BINDING_PATTERN)];
    if (matches.length === 1) {
      const whole = value.trim();
      const match = matches[0]!;
      if (match[0] === whole) {
        return evaluate_expression(match[1] ?? "", scope);
      }
    }
    return render_binding(value, scope);
  }
  if (Array.isArray(value)) {
    return value.map((entry) => resolve_bindings(entry, scope));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        resolve_bindings(entry, scope),
      ])
    );
  }
  return value;
}

export function create_binding_scope(input: {
  principal: CmsPrincipal;
  app?: CmsApp | null;
  page?: CmsAppPage | null;
  params?: Record<string, string | string[]>;
  data?: Record<string, unknown>;
  queries?: Record<string, AppQueryResult>;
  logic?: Record<string, unknown>;
}): BindingScope {
  const { principal } = input;
  const user = {
    id: principal.user_id,
    email: principal.user_email,
    username: principal.user_username,
    name: principal.label,
    role: principal.role.name,
    role_slug: principal.role.slug,
    admin: principal.role.admin_access,
    link: principal.link?.values ?? null,
  };
  const portal = {
    id: principal.portal_user_id ?? null,
    email: principal.user_email,
    name: principal.label,
    link: principal.link?.values ?? null,
  };
  const params = input.params ?? {};
  const data = input.data ?? {};
  const queries = input.queries ?? {};
  const queryMap = Object.fromEntries(
    Object.entries(queries).map(([key, result]) => [
      key,
      {
        rows: result.rows,
        total: result.total,
        count: result.count,
        record: result.record,
        fields: result.fields,
      },
    ])
  );
  return {
    user,
    portal,
    params,
    page: input.page
      ? {
          id: input.page.id,
          name: input.page.name,
          slug: input.page.slug,
          type: input.page.type,
          settings: input.page.settings,
        }
      : null,
    app: input.app
      ? {
          id: input.app.id,
          name: input.app.name,
          slug: input.app.slug,
        }
      : null,
    data,
    rows: Array.isArray(data.rows) ? data.rows : [],
    record: data.record ?? null,
    queries: queryMap,
    logic: input.logic ?? {},
    state: data,
    env: {},
  };
}
