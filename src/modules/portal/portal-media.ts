import crypto from "node:crypto";
import type { CmsPrincipal } from "@/modules/cms/cms-types";

const MEDIA_PREFIX = "/api/media/download/";
const TTL_SECONDS = 60 * 15;

function secret(): string {
  return (
    process.env.ET_PORTAL_SECRET ||
    process.env.ET_SECRET ||
    "eterc-portal-dev-secret"
  );
}

function signature(key: string, portalUserId: number, expires: number): string {
  return crypto
    .createHmac("sha256", secret())
    .update(`${key}\n${portalUserId}\n${expires}`)
    .digest("hex");
}

export function sign_portal_media_url(
  url: string,
  principal: CmsPrincipal
): string {
  if (
    principal.kind !== "portal" ||
    !principal.portal_user_id ||
    !url.startsWith(MEDIA_PREFIX)
  ) {
    return url;
  }
  const withoutQuery = url.split("?")[0] ?? url;
  const key = decodeURIComponent(withoutQuery.slice(MEDIA_PREFIX.length));
  if (!key || key.startsWith("http")) return url;
  const expires = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  const token = signature(key, principal.portal_user_id, expires);
  const params = new URLSearchParams({
    pt: token,
    pu: String(principal.portal_user_id),
    pe: String(expires),
  });
  return `${withoutQuery}?${params.toString()}`;
}

export function verify_portal_media_token(input: {
  key: string;
  token: string;
  portalUserId: number;
  expires: number;
}): boolean {
  if (!input.token || !Number.isFinite(input.expires)) return false;
  if (input.expires < Math.floor(Date.now() / 1000)) return false;
  if (!input.portalUserId) return false;
  const expected = signature(input.key, input.portalUserId, input.expires);
  const left = Buffer.from(input.token, "hex");
  const right = Buffer.from(expected, "hex");
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function sign_value(value: unknown, principal: CmsPrincipal): unknown {
  if (typeof value === "string") {
    return sign_portal_media_url(value, principal);
  }
  if (Array.isArray(value)) {
    return value.map((entry) => sign_value(entry, principal));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
        key,
        sign_value(entry, principal),
      ])
    );
  }
  return value;
}

export function sign_portal_media_record(
  record: Record<string, unknown>,
  principal: CmsPrincipal
): Record<string, unknown> {
  if (principal.kind !== "portal") return record;
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [
      key,
      sign_value(value, principal),
    ])
  );
}
