import { write_audit_event } from "@/modules/cms/cms-audit-event";
import { run_with_write_trust } from "@/modules/cms/cms-managed";
import { run_cms_transaction } from "@/modules/cms/cms-store";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import {
  CapabilityError,
  capability_error,
  input_digest,
  request_id,
} from "./context";
import { getCapability } from "./registry";
import type {
  CapabilityAppRef,
  CapabilityPageRef,
  CapabilityRunResult,
} from "./types";

interface RateBucket {
  count: number;
  reset_at: number;
}

const rate_buckets = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 60_000;
const WRITE_LIMIT = 120;

function principal_key(principal: CmsPrincipal): string {
  return [
    principal.kind,
    principal.user_id ?? "",
    principal.portal_user_id ?? "",
    principal.api_key_id ?? "",
    principal.role.id,
  ].join(":");
}

function assert_rate_limit(
  principal: CmsPrincipal,
  app: CapabilityAppRef,
  capability: string
): void {
  const key = `${principal_key(principal)}:${app.slug}:${capability}`;
  const now = Date.now();
  const existing = rate_buckets.get(key);
  if (!existing || existing.reset_at <= now) {
    rate_buckets.set(key, { count: 1, reset_at: now + RATE_WINDOW_MS });
    return;
  }
  existing.count += 1;
  if (existing.count > WRITE_LIMIT) {
    throw new CapabilityError(
      "RATE_LIMIT",
      429,
      "Too many writes. Wait a moment and try again."
    );
  }
}

function role_allowed(principal: CmsPrincipal, roles?: string[]): boolean {
  if (!roles || roles.length === 0) return true;
  if (principal.role.admin_access) return true;
  const values = new Set(
    [principal.role.slug, principal.role.name, String(principal.role.id)].filter(
      (value): value is string => typeof value === "string" && value !== ""
    )
  );
  return roles.some((role) => values.has(role));
}

function validation_message(error: {
  issues: Array<{ path: Array<string | number | symbol>; message: string }>;
}): string {
  const first = error.issues[0];
  if (!first) return "The capability input is invalid.";
  const path = first.path
    .map((segment) => String(segment))
    .filter(Boolean)
    .join(".");
  return path ? `${path}: ${first.message}` : first.message;
}

async function audit(input: {
  principal: CmsPrincipal;
  app: CapabilityAppRef;
  page: CapabilityPageRef;
  capability: string;
  requestId: string;
  digest: string;
  duration: number;
  ok: boolean;
  code?: string;
}): Promise<void> {
  try {
    await write_audit_event({
      actorKind: input.principal.kind,
      actorId: input.principal.user_id,
      action: "capability.run",
      subject: input.capability,
      detail: JSON.stringify({
        app: input.app.slug,
        page: input.page.slug,
        request_id: input.requestId,
        input_digest: input.digest,
        duration_ms: input.duration,
        ok: input.ok,
        code: input.code,
      }),
    });
  } catch {
    /* Audit failures must not fail a completed capability. */
  }
}

/**
 * Validate, authorize, execute (optionally in one transaction), audit and
 * return one capability call. Every write runs inside a trusted write scope so
 * the managed-collection guard accepts it.
 */
export async function run_capability(input: {
  id: string;
  input: unknown;
  principal: CmsPrincipal;
  app: CapabilityAppRef;
  page: CapabilityPageRef;
  profile?: unknown;
}): Promise<CapabilityRunResult> {
  const started = Date.now();
  const definition = getCapability(input.id);
  const reqId = request_id();
  const digest = input_digest(input.input);

  if (!role_allowed(input.principal, definition.roles)) {
    throw new CapabilityError(
      "POLICY",
      403,
      "You do not have access to this capability."
    );
  }

  const parsed = definition.input.safeParse(input.input);
  if (!parsed.success) {
    throw new CapabilityError(
      "VALIDATION",
      400,
      validation_message(
        parsed.error as unknown as {
          issues: Array<{ path: Array<string | number | symbol>; message: string }>;
        }
      ),
      parsed.error.issues
    );
  }

  if (definition.writes) {
    assert_rate_limit(input.principal, input.app, definition.id);
  }

  const ctx = {
    principal: input.principal,
    app: input.app,
    page: input.page,
    profile: input.profile,
    requestId: reqId,
    trustedWrite: true,
    inputDigest: digest,
    client: undefined as IDatabaseAdapter | undefined,
  };

  const trust = { kind: "capability" as const, capability: definition.id };

  try {
    if (definition.authorize) {
      await definition.authorize(ctx, parsed.data);
    }
    if (definition.validateProfile) {
      await definition.validateProfile(ctx.profile);
    }
    const data = await run_with_write_trust(trust, () => {
      if (!definition.transaction) {
        return definition.run(ctx, parsed.data);
      }
      return run_cms_transaction(async (client) => {
        ctx.client = client;
        return definition.run(ctx, parsed.data);
      });
    });

    if (definition.output) {
      const output = definition.output.safeParse(data);
      if (!output.success) {
        throw new CapabilityError(
          "INTERNAL",
          500,
          "The capability returned data that does not match its output schema.",
          output.error.issues
        );
      }
      if (definition.audit !== false && definition.writes) {
        await audit({
          ...input,
          capability: definition.id,
          requestId: reqId,
          digest,
          duration: Date.now() - started,
          ok: true,
        });
      }
      return {
        capability: definition.id,
        data: output.data,
        request_id: reqId,
        duration_ms: Date.now() - started,
      };
    }

    if (definition.audit !== false && definition.writes) {
      await audit({
        ...input,
        capability: definition.id,
        requestId: reqId,
        digest,
        duration: Date.now() - started,
        ok: true,
      });
    }
    return {
      capability: definition.id,
      data,
      request_id: reqId,
      duration_ms: Date.now() - started,
    };
  } catch (error) {
    const mapped = capability_error(error);
    if (definition.audit !== false && definition.writes) {
      await audit({
        ...input,
        capability: definition.id,
        requestId: reqId,
        digest,
        duration: Date.now() - started,
        ok: false,
        code: mapped.code,
      });
    }
    throw mapped;
  }
}
