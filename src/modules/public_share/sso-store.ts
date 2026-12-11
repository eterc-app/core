import { activeDbAdapter } from "@/engine/active/db-adapter";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import { write_audit_event } from "@/modules/cms/cms-audit-event";
import { ensure_cms_schema } from "@/modules/cms/cms-schema";
import {
  decrypt_headers_with_status,
  encrypt_headers,
} from "@/modules/cms/cms-datasources";

const SETTINGS_ID = "default";

export interface ShareSsoProvider {
  issuer: string;
  clientId: string;
  clientSecret: string;
  scopes: string;
  groupClaim: string;
  source: "database" | "environment";
}

export interface PublicShareSsoSettings {
  configured: boolean;
  source: "database" | "environment" | "none";
  enabled: boolean;
  issuer: string;
  client_id: string;
  group_claim: string;
  scopes: string;
  client_secret_set: boolean;
  callback_path: string;
}

interface SsoSettingsRow {
  issuer: string;
  client_id: string;
  client_secret: string;
  scopes: string;
  group_claim: string;
  enabled: number;
  updated_by: number | null;
  updated_at: number;
}

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const prepared = prepareQuery(sql, params, activeDbAdapter.dialect);
  return activeDbAdapter.query<T>(prepared.sql, prepared.params as unknown[]);
}

async function execute(sql: string, params: unknown[] = []): Promise<void> {
  const prepared = prepareQuery(sql, params, activeDbAdapter.dialect);
  await activeDbAdapter.execute(prepared.sql, prepared.params as unknown[]);
}

async function settings_row(): Promise<SsoSettingsRow | null> {
  await ensure_cms_schema();
  const result = await rows<SsoSettingsRow>(
    `SELECT issuer, client_id, client_secret, scopes, group_claim, enabled,
            updated_by, updated_at
       FROM cms_sso_settings WHERE id = ? LIMIT 1`,
    [SETTINGS_ID]
  );
  return result[0] ?? null;
}

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function environment_provider(): ShareSsoProvider | null {
  const issuer = env("SSO_ISSUER");
  const clientId = env("SSO_CLIENT_ID");
  const clientSecret = env("SSO_CLIENT_SECRET");
  if (!issuer || !clientId || !clientSecret) return null;
  return {
    issuer,
    clientId,
    clientSecret,
    scopes: env("SSO_SCOPES") || "openid email profile groups",
    groupClaim: env("SSO_GROUP_CLAIM") || "groups",
    source: "environment",
  };
}

export async function get_share_sso_provider(): Promise<ShareSsoProvider | null> {
  const row = await settings_row();
  if (row && Number(row.enabled) !== 0) {
    const secret = decrypt_headers_with_status(row.client_secret).headers
      .client_secret;
    if (row.issuer && row.client_id && secret) {
      return {
        issuer: row.issuer,
        clientId: row.client_id,
        clientSecret: secret,
        scopes: row.scopes || "openid email profile groups",
        groupClaim: row.group_claim || "groups",
        source: "database",
      };
    }
  }
  return environment_provider();
}

export async function get_public_sso_settings(): Promise<PublicShareSsoSettings> {
  const row = await settings_row();
  const dbSecret = row
    ? decrypt_headers_with_status(row.client_secret).headers.client_secret
    : "";
  if (row?.issuer && row.client_id && dbSecret) {
    return {
      configured: true,
      source: "database",
      enabled: Number(row.enabled) !== 0,
      issuer: row.issuer,
      client_id: row.client_id,
      group_claim: row.group_claim || "groups",
      scopes: row.scopes || "openid email profile groups",
      client_secret_set: true,
      callback_path: "/api/auth/sso/callback",
    };
  }
  const provider = environment_provider();
  return {
    configured: provider !== null,
    source: provider ? "environment" : "none",
    enabled: provider !== null,
    issuer: provider?.issuer ?? "",
    client_id: provider?.clientId ?? "",
    group_claim: provider?.groupClaim ?? "groups",
    scopes: provider?.scopes ?? "openid email profile groups",
    client_secret_set: provider !== null,
    callback_path: "/api/auth/sso/callback",
  };
}

export async function save_sso_settings(input: {
  issuer: string;
  clientId: string;
  clientSecret?: string;
  scopes?: string;
  groupClaim?: string;
  enabled: boolean;
  updatedBy: number | null;
}): Promise<PublicShareSsoSettings> {
  await ensure_cms_schema();
  const issuer = input.issuer.trim().replace(/\/+$/, "");
  const clientId = input.clientId.trim();
  if (issuer && !/^https?:\/\//i.test(issuer)) {
    throw new EtHttpError(400, "The issuer must be an http(s) URL.");
  }
  const current = await settings_row();
  const currentSecret = current
    ? decrypt_headers_with_status(current.client_secret).headers.client_secret
    : "";
  const nextSecret = input.clientSecret?.trim() || currentSecret;
  if (input.enabled && (!issuer || !clientId || !nextSecret)) {
    throw new EtHttpError(
      400,
      "Issuer, client id and client secret are required to enable SSO."
    );
  }
  const scopes = (input.scopes ?? "").trim() || "openid email profile groups";
  const groupClaim = (input.groupClaim ?? "").trim() || "groups";
  const now = Math.floor(Date.now() / 1000);
  if (current) {
    await execute(
      `UPDATE cms_sso_settings
          SET issuer = ?, client_id = ?, scopes = ?, group_claim = ?,
              enabled = ?, updated_by = ?, updated_at = ?
        WHERE id = ?`,
      [
        issuer,
        clientId,
        scopes,
        groupClaim,
        input.enabled ? 1 : 0,
        input.updatedBy,
        now,
        SETTINGS_ID,
      ]
    );
    if (input.clientSecret?.trim()) {
      await execute(
        `UPDATE cms_sso_settings SET client_secret = ? WHERE id = ?`,
        [
          encrypt_headers({ client_secret: input.clientSecret.trim() }),
          SETTINGS_ID,
        ]
      );
    }
  } else {
    await execute(
      `INSERT INTO cms_sso_settings
         (id, issuer, client_id, client_secret, scopes, group_claim, enabled,
          updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        SETTINGS_ID,
        issuer,
        clientId,
        nextSecret
          ? encrypt_headers({ client_secret: nextSecret })
          : encrypt_headers({}),
        scopes,
        groupClaim,
        input.enabled ? 1 : 0,
        input.updatedBy,
        now,
      ]
    );
  }
  await write_audit_event({
    actorKind: "user",
    actorId: input.updatedBy,
    action: "sso.settings_save",
    subject: SETTINGS_ID,
    detail: input.enabled ? "enabled" : "disabled",
  });
  return await get_public_sso_settings();
}
