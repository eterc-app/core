import { AsyncLocalStorage } from "node:async_hooks";
import { EtHttpError } from "@/engine/signals";
import { write_audit_event } from "./cms-audit-event";
import type { CmsCollection, CmsCollectionSettings } from "./cms-types";

/**
 * Trusted write contexts for managed collections.
 *
 * A managed collection is data that must be written by a capability (or by an
 * administrator doing a correction). The guard lives in the data store, so the
 * app runtime, the CMS forms, the REST API, imports and restores all pass
 * through it. Only an explicit trusted context can open the door.
 */
export type CmsWriteTrust =
  | { kind: "capability"; capability: string }
  | { kind: "installer"; template?: string }
  | { kind: "admin"; userId?: number | null }
  | { kind: "system"; reason: string };

const writeTrust = new AsyncLocalStorage<CmsWriteTrust>();

/** Run a function with an explicit trusted-write context. */
export function run_with_write_trust<T>(
  trust: CmsWriteTrust,
  fn: () => Promise<T> | T
): Promise<T> | T {
  return writeTrust.run(trust, fn);
}

export function current_write_trust(): CmsWriteTrust | undefined {
  return writeTrust.getStore();
}

/** The trust an administrator's CMS/API write receives. */
export function admin_write_trust(
  userId: number | null | undefined
): CmsWriteTrust {
  return { kind: "admin", userId: userId ?? null };
}

export function normalize_collection_settings(
  value: unknown
): CmsCollectionSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const parsed = value as Record<string, unknown>;
  const settings: CmsCollectionSettings = { ...parsed };
  if (parsed.managed !== undefined) {
    settings.managed = parsed.managed === true;
  }
  if (Array.isArray(parsed.managed_by)) {
    settings.managed_by = parsed.managed_by
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter(Boolean);
  } else if (parsed.managed_by === undefined) {
    settings.managed_by = [];
  } else {
    settings.managed_by = [];
  }
  settings.allow_admin_write =
    parsed.allow_admin_write === undefined
      ? true
      : parsed.allow_admin_write === true;
  return settings;
}

/**
 * The guard lives beside the store instead of importing it, so callers can
 * pass their own collection metadata without creating an import cycle.
 */

function managed_label(collection: CmsCollection): string {
  return collection.label || collection.name;
}

function allowed_capabilities(settings: CmsCollectionSettings): string {
  return (settings.managed_by ?? []).join(", ");
}

export async function assert_managed_write(
  collection: CmsCollection,
  action: "create" | "update" | "delete" | "reorder",
  actorUserId: number | null = null
): Promise<void> {
  const settings = normalize_collection_settings(collection.settings);
  if (settings.managed !== true) return;

  const trust = current_write_trust();
  let allowed = false;
  let reason = "";
  if (trust?.kind === "installer" || trust?.kind === "system") {
    allowed = true;
  } else if (trust?.kind === "admin") {
    allowed = settings.allow_admin_write !== false;
    reason = allowed ? "" : "Administrators are not allowed to write this collection.";
  } else if (trust?.kind === "capability") {
    const declared = settings.managed_by ?? [];
    allowed =
      declared.length === 0 || declared.includes(trust.capability);
    reason = allowed
      ? ""
      : `'${trust.capability}' is not a declared writer for this collection.`;
  } else {
    reason = "Generic forms and API writes are not allowed on a managed collection.";
  }

  if (allowed) return;

  try {
    await write_audit_event({
      actorKind: trust?.kind ?? "generic",
      actorId: actorUserId,
      action: "managed.write_rejected",
      subject: collection.name,
      detail: `${action}: ${reason} Managed by: ${
        allowed_capabilities(settings) || "installer/admin only"
      }.`,
    });
  } catch {
    /* Auditing must never turn a rejection into a 500. */
  }

  throw new EtHttpError(
    403,
    `'${managed_label(collection)}' is managed. ${
      allowed_capabilities(settings)
        ? `Write it through ${allowed_capabilities(settings)}.`
        : "Only the installer or an administrator can write it."
    }`,
    "POLICY"
  );
}
