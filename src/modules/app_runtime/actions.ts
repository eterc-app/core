import type { CmsPrincipal } from "@/modules/cms/cms-types";

export const APP_ACTION_TYPES = ["page", "url", "flow", "create"] as const;
export type AppActionType = (typeof APP_ACTION_TYPES)[number];

export interface AppAction {
  id: string;
  label: string;
  type: AppActionType;
  icon?: string;
  page?: string;
  url?: string;
  flow_id?: string;
  collection?: string;
  confirm?: string;
  roles?: string[];
}

function as_string(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function normalize_actions(value: unknown): AppAction[] {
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
    .map((entry, index) => {
      const type = APP_ACTION_TYPES.includes(String(entry.type) as AppActionType)
        ? (String(entry.type) as AppActionType)
        : "page";
      return {
        id: as_string(entry.id) || `action_${index + 1}`,
        label: as_string(entry.label) || "Action",
        type,
        icon: as_string(entry.icon) || undefined,
        page: as_string(entry.page) || undefined,
        url: as_string(entry.url) || undefined,
        flow_id: as_string(entry.flow_id) || undefined,
        collection: as_string(entry.collection) || undefined,
        confirm: as_string(entry.confirm) || undefined,
        roles: Array.isArray(entry.roles)
          ? entry.roles.filter((role): role is string => typeof role === "string")
          : [],
      };
    });
}

export function action_visible(
  action: AppAction,
  principal: CmsPrincipal
): boolean {
  if (principal.role.admin_access) return true;
  if (!action.roles || action.roles.length === 0) return true;
  return (
    action.roles.includes(principal.role.slug) ||
    action.roles.includes(String(principal.role.id))
  );
}

export function find_action(
  actions: AppAction[],
  actionId: string
): AppAction | null {
  return actions.find((action) => action.id === actionId) ?? null;
}
