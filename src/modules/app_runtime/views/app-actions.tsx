import Link from "next/link";
import { ExternalLink, Link2, Plus } from "lucide-react";
import { FlowActionButton } from "./action-button";
import type { AppAction } from "../actions";
import type { CmsPrincipal } from "@/modules/cms/cms-types";

export function AppActions({
  actions,
  principal,
  appSlug,
  pageSlug,
  csrfToken,
  collection,
  recordKey,
  apiBase,
  preview = false,
}: {
  actions: AppAction[];
  principal: CmsPrincipal;
  appSlug: string;
  pageSlug: string;
  csrfToken: string;
  collection?: string | null;
  recordKey?: string | null;
  apiBase?: string;
  preview?: boolean;
}) {
  const visible = actions.filter((action) => {
    if (principal.role.admin_access) return true;
    const roles = action.roles ?? [];
    return (
      roles.length === 0 ||
      roles.includes(principal.role.slug) ||
      roles.includes(String(principal.role.id))
    );
  });
  if (visible.length === 0) return null;
  const basePath = principal.kind === "portal" ? "/portal" : "/app";
  return (
    <div className="flex flex-wrap gap-2">
      {visible.map((action) => {
        if (action.type === "flow" && action.flow_id) {
          return (
            <FlowActionButton
              key={action.id}
              label={action.label}
              actionId={action.id}
              flowId={action.flow_id}
              appSlug={appSlug}
              pageSlug={pageSlug}
              collection={action.collection ?? collection ?? undefined}
              recordKey={recordKey ?? undefined}
              confirmText={action.confirm}
              apiBase={apiBase}
              csrfToken={csrfToken}
            />
          );
        }
        if (action.type === "url") {
          const href = action.url ?? "#";
          return (
            <a
              key={action.id}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm"
            >
              <ExternalLink className="size-3.5" />
              {action.label}
            </a>
          );
        }
        const href = `${basePath}/${appSlug}/${action.page ?? ""}`;
        return (
          <Link
            key={action.id}
            href={preview ? `${href}${href.includes("?") ? "&" : "?"}preview=1` : href}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm"
          >
            {action.type === "create" ? (
              <Plus className="size-3.5" />
            ) : (
              <Link2 className="size-3.5" />
            )}
            {action.label}
          </Link>
        );
      })}
    </div>
  );
}
