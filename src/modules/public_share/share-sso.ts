import crypto from "node:crypto";
import { EtHttpError } from "@/engine/signals";
import {
  consume_app_share_state,
  create_app_share_session,
  create_app_share_state,
  get_app_share,
  resolve_app_share,
  share_allows_identity,
} from "@/modules/cms/cms-apps";
import { write_audit_event } from "@/modules/cms/cms-audit-event";
import { get_share_sso_provider } from "./sso-store";

export const APP_SHARE_SSO_COOKIE = "eterc_share_sso";
const PROVIDER_TIMEOUT_MS = 15_000;
const CLOCK_SKEW_SECONDS = 120;

interface OidcDiscovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  jwks_uri: string;
  end_session_endpoint?: string;
}

const discoveryCache = new Map<
  string,
  { expires: number; document: OidcDiscovery }
>();
const jwksCache = new Map<
  string,
  { expires: number; keys: Map<string, crypto.JsonWebKey> }
>();

async function discover(issuer: string): Promise<OidcDiscovery> {
  const base = issuer.trim().replace(/\/+$/, "");
  const cached = discoveryCache.get(base);
  if (cached && cached.expires > Date.now()) return cached.document;
  const response = await fetch(`${base}/.well-known/openid-configuration`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new EtHttpError(503, "The SSO provider is unavailable.");
  }
  const payload = (await response.json()) as Record<string, unknown>;
  if (
    typeof payload.authorization_endpoint !== "string" ||
    typeof payload.token_endpoint !== "string" ||
    typeof payload.userinfo_endpoint !== "string" ||
    typeof payload.jwks_uri !== "string"
  ) {
    throw new EtHttpError(503, "The SSO provider returned an invalid document.");
  }
  const document: OidcDiscovery = {
    issuer: typeof payload.issuer === "string" ? payload.issuer : base,
    authorization_endpoint: payload.authorization_endpoint,
    token_endpoint: payload.token_endpoint,
    userinfo_endpoint: payload.userinfo_endpoint,
    jwks_uri: payload.jwks_uri,
    end_session_endpoint:
      typeof payload.end_session_endpoint === "string"
        ? payload.end_session_endpoint
        : undefined,
  };
  discoveryCache.set(base, {
    expires: Date.now() + 15 * 60 * 1000,
    document,
  });
  return document;
}

function pkce_challenge(verifier: string): string {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

export async function start_app_share_sso(input: {
  shareToken: string;
  redirectUri: string;
  returnTo?: string;
}): Promise<string> {
  const provider = await get_share_sso_provider();
  if (!provider) {
    throw new EtHttpError(503, "SSO is not configured for this workspace.");
  }
  const resolved = await resolve_app_share(input.shareToken);
  const discovery = await discover(provider.issuer);
  const verifier = crypto.randomBytes(48).toString("base64url");
  const nonce = crypto.randomBytes(32).toString("base64url");
  const state = await create_app_share_state({
    shareId: resolved.share.id,
    provider: "oidc",
    verifier,
    nonce,
    redirectUri: input.redirectUri,
    returnTo: input.returnTo ?? `/share/${input.shareToken}`,
  });
  const params = new URLSearchParams({
    client_id: provider.clientId,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: provider.scopes,
    state,
    nonce,
    code_challenge: pkce_challenge(verifier),
    code_challenge_method: "S256",
  });
  return `${discovery.authorization_endpoint}?${params.toString()}`;
}

function is_record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function claim_value(
  source: Record<string, unknown>,
  path: string
): unknown {
  let value: unknown = source;
  for (const part of path.split(".").filter(Boolean)) {
    if (!is_record(value)) return undefined;
    value = value[part];
  }
  return value;
}

function claim_list(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,\s]+/)
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  return [];
}

async function fetch_json(
  url: string,
  init: RequestInit
): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new EtHttpError(502, "The SSO provider rejected the request.");
  }
  const payload = (await response.json()) as unknown;
  if (!is_record(payload)) {
    throw new EtHttpError(502, "The SSO provider returned an invalid response.");
  }
  return payload;
}

async function fetch_jwks(jwksUri: string): Promise<Map<string, crypto.JsonWebKey>> {
  const cached = jwksCache.get(jwksUri);
  if (cached && cached.expires > Date.now()) return cached.keys;
  const payload = await fetch_json(jwksUri, {
    headers: { Accept: "application/json" },
  });
  const keys = Array.isArray(payload.keys) ? payload.keys : [];
  const map = new Map<string, crypto.JsonWebKey>();
  for (const entry of keys) {
    if (!is_record(entry)) continue;
    const kid = typeof entry.kid === "string" ? entry.kid : "";
    if (!kid) continue;
    map.set(kid, entry as crypto.JsonWebKey);
  }
  jwksCache.set(jwksUri, {
    expires: Date.now() + 15 * 60 * 1000,
    keys: map,
  });
  return map;
}

function verify_signature(
  algorithm: string,
  signingInput: string,
  signature: Buffer,
  key: crypto.KeyObject
): boolean {
  const data = Buffer.from(signingInput);
  try {
    switch (algorithm) {
      case "RS256":
      case "RS384":
      case "RS512": {
        return crypto.verify(
          `RSA-SHA${algorithm.slice(2)}`,
          data,
          key,
          signature
        );
      }
      case "PS256":
      case "PS384":
      case "PS512": {
        return crypto.verify(
          `sha${algorithm.slice(2)}`,
          data,
          {
            key,
            padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
            saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST,
          },
          signature
        );
      }
      case "ES256":
      case "ES384":
      case "ES512": {
        return crypto.verify(
          `sha${algorithm.slice(2)}`,
          data,
          { key, dsaEncoding: "ieee-p1363" },
          signature
        );
      }
      case "EdDSA":
        return crypto.verify(null, data, key, signature);
      default:
        return false;
    }
  } catch {
    return false;
  }
}

export async function verify_id_token(input: {
  idToken: string;
  issuer: string;
  clientId: string;
  nonce?: string;
}): Promise<Record<string, unknown>> {
  const parts = input.idToken.split(".");
  if (parts.length !== 3) {
    throw new EtHttpError(502, "The SSO identity token is malformed.");
  }
  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  try {
    header = JSON.parse(
      Buffer.from(parts[0]!, "base64url").toString("utf8")
    ) as Record<string, unknown>;
    claims = JSON.parse(
      Buffer.from(parts[1]!, "base64url").toString("utf8")
    ) as Record<string, unknown>;
  } catch {
    throw new EtHttpError(502, "The SSO identity token is malformed.");
  }
  const algorithm = String(header.alg ?? "");
  if (!algorithm || algorithm === "none") {
    throw new EtHttpError(502, "The SSO identity token has no signature.");
  }
  const discovery = await discover(input.issuer);
  const jwks = await fetch_jwks(discovery.jwks_uri);
  const kid = String(header.kid ?? "");
  const jwk = kid ? jwks.get(kid) : jwks.values().next().value;
  if (!jwk) {
    throw new EtHttpError(502, "The SSO signing key was not found.");
  }
  const key = crypto.createPublicKey({ key: jwk, format: "jwk" });
  const signature = Buffer.from(parts[2]!, "base64url");
  if (!verify_signature(algorithm, `${parts[0]}.${parts[1]}`, signature, key)) {
    throw new EtHttpError(502, "The SSO identity token signature is invalid.");
  }

  const now = Math.floor(Date.now() / 1000);
  const expectedIssuer = discovery.issuer.replace(/\/+$/, "");
  const claimIssuer = String(claims.iss ?? "").replace(/\/+$/, "");
  if (!claimIssuer || claimIssuer !== expectedIssuer) {
    throw new EtHttpError(502, "The SSO identity token issuer is invalid.");
  }
  const audience = claims.aud;
  const audiences = Array.isArray(audience)
    ? audience.map(String)
    : [String(audience ?? "")];
  if (!audiences.includes(input.clientId)) {
    throw new EtHttpError(502, "The SSO identity token audience is invalid.");
  }
  if (Number(claims.exp ?? 0) <= now - CLOCK_SKEW_SECONDS) {
    throw new EtHttpError(502, "The SSO identity token has expired.");
  }
  if (claims.nbf !== undefined && Number(claims.nbf) > now + CLOCK_SKEW_SECONDS) {
    throw new EtHttpError(502, "The SSO identity token is not valid yet.");
  }
  if (claims.iat !== undefined && Number(claims.iat) > now + CLOCK_SKEW_SECONDS) {
    throw new EtHttpError(502, "The SSO identity token was issued in the future.");
  }
  if (input.nonce && String(claims.nonce ?? "") !== input.nonce) {
    throw new EtHttpError(502, "The SSO identity token nonce is invalid.");
  }
  return claims;
}

export async function complete_app_share_sso(input: {
  state: string;
  code: string;
  ip?: string;
  userAgent?: string;
}): Promise<{ shareToken: string; sessionId: string; returnTo: string }> {
  const provider = await get_share_sso_provider();
  if (!provider) {
    throw new EtHttpError(503, "SSO is not configured for this workspace.");
  }
  if (!input.state || !input.code || input.code.length > 4096) {
    throw new EtHttpError(400, "The SSO response is incomplete.");
  }
  const transaction = await consume_app_share_state(input.state);
  if (!transaction) {
    throw new EtHttpError(400, "The SSO request expired. Start again.");
  }
  const share = await get_app_share(transaction.share_id);
  if (share.revoked_at !== null) {
    throw new EtHttpError(410, "This share link was revoked.");
  }
  if (share.expires_at !== null && share.expires_at <= Math.floor(Date.now() / 1000)) {
    throw new EtHttpError(410, "This share link has expired.");
  }

  const discovery = await discover(provider.issuer);
  const token = await fetch_json(discovery.token_endpoint, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: provider.clientId,
      client_secret: provider.clientSecret,
      code: input.code,
      redirect_uri: transaction.redirect_uri,
      code_verifier: transaction.verifier,
    }).toString(),
  });
  const accessToken = String(token.access_token ?? "");
  const idToken = String(token.id_token ?? "");
  if (!accessToken || !idToken) {
    throw new EtHttpError(502, "The SSO provider did not return tokens.");
  }
  const claims = await verify_id_token({
    idToken,
    issuer: provider.issuer,
    clientId: provider.clientId,
    nonce: transaction.nonce,
  });
  const userinfo = await fetch_json(discovery.userinfo_endpoint, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  const subject = String(claims.sub ?? "").trim();
  if (!subject) {
    throw new EtHttpError(502, "The SSO provider did not return a subject.");
  }
  if (userinfo.sub !== undefined && String(userinfo.sub) !== subject) {
    throw new EtHttpError(502, "The SSO identity is inconsistent.");
  }
  const email = String(claims.email ?? userinfo.email ?? "")
    .trim()
    .toLowerCase();
  const name = String(
    claims.name ??
      userinfo.name ??
      [claims.given_name ?? userinfo.given_name, claims.family_name ?? userinfo.family_name]
        .filter(Boolean)
        .join(" ")
  )
    .trim()
    .slice(0, 200);
  const groupsFromToken = claim_list(
    claim_value(claims, provider.groupClaim)
  );
  const groups =
    groupsFromToken.length > 0
      ? groupsFromToken
      : claim_list(claim_value(userinfo, provider.groupClaim));

  const emailVerified = claims.email_verified ?? userinfo.email_verified;
  if (share.sso_domains.length > 0 && emailVerified === false) {
    await write_audit_event({
      actorKind: "public",
      action: "app_share.sso_denied",
      subject: share.id,
      detail: "Email address is not verified.",
      ip: input.ip ?? null,
    });
    throw new EtHttpError(403, "This email address is not verified.");
  }

  const allowed = share_allows_identity(share, { email, groups });
  if (!allowed.ok) {
    await write_audit_event({
      actorKind: "public",
      action: "app_share.sso_denied",
      subject: share.id,
      detail: allowed.reason,
      ip: input.ip ?? null,
    });
    throw new EtHttpError(403, allowed.reason);
  }

  const resolved = await resolve_app_share(share.token);
  const sessionId = await create_app_share_session({
    shareId: share.id,
    provider: "oidc",
    subject,
    email,
    name: name || email || subject,
    groups,
    ip: input.ip,
    userAgent: input.userAgent,
  });
  await write_audit_event({
    actorKind: "public",
    action: "app_share.sso_login",
    subject: share.id,
    detail: email || subject,
    ip: input.ip ?? null,
  });
  return {
    shareToken: resolved.share.token,
    sessionId,
    returnTo: transaction.return_to || `/share/${resolved.share.token}`,
  };
}
