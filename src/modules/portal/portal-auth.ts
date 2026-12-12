import crypto from "node:crypto";
import { compareSync, hashSync } from "bcryptjs";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import type { IDatabaseAdapter } from "@/engine/contracts/database";
import { db, type Db, type Row } from "@/engine/db";
import { prepareQuery } from "@/engine/db/sql";
import { get_context, has_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import type { CmsApp } from "@/modules/cms/cms-apps";
import { ensure_cms_schema } from "@/modules/cms/cms-schema";
import type { CmsPrincipal, CmsRole } from "@/modules/cms/cms-types";

type SqlClient = IDatabaseAdapter | Db;

export const PORTAL_COOKIE = "et_portal_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;
const INVITE_TTL_SECONDS = 60 * 60 * 24 * 7;
const RESET_TTL_SECONDS = 60 * 60;
const LOGIN_WINDOW_SECONDS = 60 * 15;
const LOGIN_MAX_ATTEMPTS = 10;
const LOGIN_MAX_EMAIL_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 60 * 15;
const BCRYPT_COST = 11;

export interface PortalUser {
  id: number;
  email: string;
  name: string;
  status: string;
  role_id: number;
  email_verified_at: number | null;
  last_login_at: number | null;
  failed_login_count: number;
  locked_until: number | null;
  created_at: number;
  updated_at: number;
}

export interface PortalSession {
  id: string;
  user: PortalUser;
  role: CmsRole;
  app_id: string | null;
  expires_at: number;
}

export interface PortalInvite {
  id: string;
  user_id: number;
  email: string;
  role_id: number;
  app_ids: string[];
  expires_at: number;
  accepted_at: number | null;
  revoked_at: number | null;
  created_by: number | null;
  created_at: number;
}

export interface PortalAppAccess {
  id: number;
  user_id: number;
  app_id: string;
  role_id: number;
  access: string;
}

export interface PortalPrincipalLink {
  id: number;
  principal_kind: string;
  principal_id: number;
  collection: string;
  record_key: string;
  label: string;
}

function isFacade(client: SqlClient): client is Db {
  return typeof (client as Db).query_bind === "function";
}

async function query_rows<T = Row>(
  sql: string,
  params: unknown[] = [],
  client: SqlClient = activeDbAdapter
): Promise<T[]> {
  if (isFacade(client)) {
    return (await client.query_bind(sql, params)) as T[];
  }
  const prepared = prepareQuery(sql, params, client.dialect);
  return client.query<T>(prepared.sql, prepared.params as unknown[]);
}

async function execute_statement(
  sql: string,
  params: unknown[] = [],
  client: SqlClient = activeDbAdapter
): Promise<{ changes: number; lastInsertRowid: number }> {
  if (isFacade(client)) {
    const result = (await client.query_bind(sql, params)) as {
      affectedRows?: number;
      lastInsertId?: number;
    };
    return {
      changes: Number(result.affectedRows ?? 0),
      lastInsertRowid: Number(result.lastInsertId ?? 0),
    };
  }
  const prepared = prepareQuery(sql, params, client.dialect);
  const result = await client.execute(prepared.sql, prepared.params as unknown[]);
  return {
    changes: Number(result.changes ?? 0),
    lastInsertRowid: Number(result.lastInsertRowid ?? 0),
  };
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function hash_token(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function new_token(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function parse_array(value: unknown): string[] {
  if (typeof value !== "string" || value.trim() === "") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    return [];
  }
}

function normalize_email(value: string): string {
  return value.trim().toLowerCase();
}

function validate_password(password: string): void {
  if (password.length < 8) {
    throw new EtHttpError(400, "The password must be at least 8 characters.");
  }
  if (password.length > 200) {
    throw new EtHttpError(400, "The password is too long.");
  }
}

function user_from_row(row: Row): PortalUser {
  return {
    id: Number(row.id),
    email: String(row.email),
    name: String(row.name ?? ""),
    status: String(row.status ?? "active"),
    role_id: Number(row.role_id),
    email_verified_at:
      row.email_verified_at === null || row.email_verified_at === undefined
        ? null
        : Number(row.email_verified_at),
    last_login_at:
      row.last_login_at === null || row.last_login_at === undefined
        ? null
        : Number(row.last_login_at),
    failed_login_count: Number(row.failed_login_count ?? 0),
    locked_until:
      row.locked_until === null || row.locked_until === undefined
        ? null
        : Number(row.locked_until),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

function invite_from_row(row: Row): PortalInvite {
  return {
    id: String(row.id),
    user_id: Number(row.user_id),
    email: String(row.email),
    role_id: Number(row.role_id),
    app_ids: parse_array(row.app_ids),
    expires_at: Number(row.expires_at),
    accepted_at:
      row.accepted_at === null || row.accepted_at === undefined
        ? null
        : Number(row.accepted_at),
    revoked_at:
      row.revoked_at === null || row.revoked_at === undefined
        ? null
        : Number(row.revoked_at),
    created_by:
      row.created_by === null || row.created_by === undefined
        ? null
        : Number(row.created_by),
    created_at: Number(row.created_at ?? 0),
  };
}

async function role_from_id(roleId: number): Promise<CmsRole> {
  const rows = await query_rows<Row>(
    `SELECT * FROM eterc_roles WHERE id = ? LIMIT 1`,
    [roleId]
  );
  if (!rows[0]) throw new EtHttpError(404, "Portal role not found.");
  const row = rows[0];
  const role: CmsRole = {
    id: Number(row.id),
    user_level_id: Number(row.user_level_id ?? 0),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description ?? ""),
    app_access: Number(row.app_access ?? 0) === 1,
    api_access: Number(row.api_access ?? 0) === 1,
    admin_access: Number(row.admin_access ?? 0) === 1,
    is_system: Number(row.is_system ?? 0) === 1,
    parent_role_id:
      row.parent_role_id === null || row.parent_role_id === undefined
        ? null
        : Number(row.parent_role_id),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
  if (role.admin_access) {
    throw new EtHttpError(400, "Portal users cannot use an admin role.");
  }
  return role;
}

async function audit(input: {
  actorKind: string;
  actorId: number | null;
  action: string;
  subject?: string;
  detail?: string;
  ip?: string;
}): Promise<void> {
  await execute_statement(
    `INSERT INTO cms_audit_log
       (id, actor_kind, actor_id, action, subject, detail, ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      input.actorKind,
      input.actorId,
      input.action,
      input.subject ?? null,
      input.detail ?? null,
      input.ip ?? null,
      nowSeconds(),
    ]
  );
}

export async function list_portal_users(): Promise<PortalUser[]> {
  await ensure_cms_schema();
  const rows = await query_rows(
    `SELECT * FROM cms_portal_users ORDER BY lower(email) ASC`
  );
  return rows.map(user_from_row);
}

export async function get_portal_user(id: number): Promise<PortalUser> {
  await ensure_cms_schema();
  const rows = await query_rows(
    `SELECT * FROM cms_portal_users WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!rows[0]) throw new EtHttpError(404, "Portal user not found.");
  return user_from_row(rows[0]);
}

export async function create_portal_user(input: {
  email: string;
  password?: string;
  name?: string;
  roleId: number;
  status?: string;
  emailVerified?: boolean;
}): Promise<PortalUser> {
  await ensure_cms_schema();
  const email = normalize_email(input.email);
  if (!email || !email.includes("@")) {
    throw new EtHttpError(400, "A valid email is required.");
  }
  await role_from_id(input.roleId);
  const exists = await query_rows(
    `SELECT id FROM cms_portal_users WHERE email = ? LIMIT 1`,
    [email]
  );
  if (exists[0]) throw new EtHttpError(409, "That email is already registered.");
  const password = input.password ?? new_token();
  if (input.password) validate_password(password);
  const now = nowSeconds();
  const result = await execute_statement(
    `INSERT INTO cms_portal_users
       (email, password_hash, name, status, role_id, email_verified_at,
        failed_login_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      email,
      hashSync(password, BCRYPT_COST),
      input.name?.trim() ?? "",
      input.status ?? (input.password ? "active" : "invited"),
      input.roleId,
      input.emailVerified ? now : null,
      now,
      now,
    ]
  );
  return await get_portal_user(result.lastInsertRowid);
}

export async function update_portal_user(
  id: number,
  patch: { name?: string; roleId?: number; status?: string }
): Promise<PortalUser> {
  await ensure_cms_schema();
  const user = await get_portal_user(id);
  if (patch.roleId !== undefined) await role_from_id(patch.roleId);
  await execute_statement(
    `UPDATE cms_portal_users
        SET name = ?, role_id = ?, status = ?, updated_at = ?
      WHERE id = ?`,
    [
      patch.name?.trim() ?? user.name,
      patch.roleId ?? user.role_id,
      patch.status ?? user.status,
      nowSeconds(),
      id,
    ]
  );
  return await get_portal_user(id);
}

export async function delete_portal_user(id: number): Promise<void> {
  await ensure_cms_schema();
  await execute_statement(`DELETE FROM cms_portal_sessions WHERE user_id = ?`, [id]);
  await execute_statement(`DELETE FROM cms_portal_app_access WHERE user_id = ?`, [id]);
  await execute_statement(`DELETE FROM cms_portal_invites WHERE user_id = ?`, [id]);
  await execute_statement(
    `DELETE FROM cms_portal_password_resets WHERE user_id = ?`,
    [id]
  );
  await execute_statement(
    `DELETE FROM cms_principal_links
      WHERE principal_kind = 'portal' AND principal_id = ?`,
    [id]
  );
  await execute_statement(`DELETE FROM cms_portal_users WHERE id = ?`, [id]);
}

export async function set_portal_user_status(
  id: number,
  status: "active" | "disabled"
): Promise<PortalUser> {
  const user = await update_portal_user(id, { status });
  if (status === "disabled") {
    await revoke_all_portal_sessions(id);
  }
  return user;
}

async function login_attempts(email: string, ip: string): Promise<number> {
  const since = nowSeconds() - LOGIN_WINDOW_SECONDS;
  const rows = await query_rows<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM cms_portal_login_attempts
      WHERE successful = 0 AND created_at > ?
        AND (email = ? OR (ip <> '' AND ip = ?))`,
    [since, email, ip]
  );
  return Number(rows[0]?.count ?? 0);
}

async function email_attempts(email: string): Promise<number> {
  const since = nowSeconds() - LOGIN_WINDOW_SECONDS;
  const rows = await query_rows<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM cms_portal_login_attempts
      WHERE successful = 0 AND created_at > ? AND email = ?`,
    [since, email]
  );
  return Number(rows[0]?.count ?? 0);
}

async function record_login_attempt(
  email: string,
  ip: string,
  successful: boolean
): Promise<void> {
  await execute_statement(
    `INSERT INTO cms_portal_login_attempts (email, ip, successful, created_at)
     VALUES (?, ?, ?, ?)`,
    [email, ip, successful ? 1 : 0, nowSeconds()]
  );
}

export async function verify_portal_login(
  emailInput: string,
  password: string,
  options: { ip?: string } = {}
): Promise<PortalUser> {
  await ensure_cms_schema();
  const email = normalize_email(emailInput);
  const ip = options.ip ?? "";
  if ((await login_attempts(email, ip)) >= LOGIN_MAX_ATTEMPTS) {
    throw new EtHttpError(
      429,
      "Too many sign-in attempts. Wait a few minutes and try again."
    );
  }
  if ((await email_attempts(email)) >= LOGIN_MAX_EMAIL_ATTEMPTS) {
    throw new EtHttpError(
      429,
      "Too many sign-in attempts for this account. Try again later."
    );
  }
  const rows = await query_rows(
    `SELECT * FROM cms_portal_users WHERE email = ? LIMIT 1`,
    [email]
  );
  const row = rows[0];
  const invalid = new EtHttpError(401, "Invalid email or password.");
  if (!row) {
    await record_login_attempt(email, ip, false);
    throw invalid;
  }
  const user = user_from_row(row);
  if (user.locked_until !== null && user.locked_until > nowSeconds()) {
    await record_login_attempt(email, ip, false);
    throw new EtHttpError(
      423,
      "This account is temporarily locked. Try again later."
    );
  }
  if (user.status !== "active") {
    await record_login_attempt(email, ip, false);
    throw new EtHttpError(
      403,
      user.status === "invited"
        ? user.email_verified_at !== null
          ? "Your account is awaiting administrator approval."
          : "Accept your invitation before signing in."
        : "This account is disabled."
    );
  }
  if (!compareSync(password, String(row.password_hash ?? ""))) {
    const failures = user.failed_login_count + 1;
    await execute_statement(
      `UPDATE cms_portal_users
          SET failed_login_count = ?, locked_until = ?, updated_at = ?
        WHERE id = ?`,
      [
        failures,
        failures >= LOGIN_MAX_EMAIL_ATTEMPTS ? nowSeconds() + LOCKOUT_SECONDS : null,
        nowSeconds(),
        user.id,
      ]
    );
    await record_login_attempt(email, ip, false);
    await audit({
      actorKind: "portal",
      actorId: user.id,
      action: "portal.login_failed",
      subject: email,
      ip,
    });
    throw invalid;
  }
  await execute_statement(
    `UPDATE cms_portal_users
        SET failed_login_count = 0, locked_until = NULL, last_login_at = ?,
            updated_at = ?
      WHERE id = ?`,
    [nowSeconds(), nowSeconds(), user.id]
  );
  await record_login_attempt(email, ip, true);
  await audit({
    actorKind: "portal",
    actorId: user.id,
    action: "portal.login",
    subject: email,
    ip,
  });
  return await get_portal_user(user.id);
}

function set_cookie(token: string, maxAge: number): void {
  if (!has_context()) return;
  const context = get_context();
  context.cookies[PORTAL_COOKIE] = token;
  if (!context.canSetCookies) return;
  context.responseCookies.push({
    name: PORTAL_COOKIE,
    value: token,
    options: {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge,
    },
  });
}

export async function create_portal_session(
  userId: number,
  options: { appId?: string | null; ip?: string; userAgent?: string } = {}
): Promise<string> {
  await ensure_cms_schema();
  const token = new_token();
  const expires = nowSeconds() + SESSION_TTL_SECONDS;
  await execute_statement(
    `INSERT INTO cms_portal_sessions
       (id, user_id, app_id, ip, user_agent, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      hash_token(token),
      userId,
      options.appId ?? null,
      options.ip ?? "",
      options.userAgent ?? "",
      expires,
      nowSeconds(),
    ]
  );
  set_cookie(token, SESSION_TTL_SECONDS);
  return token;
}

export async function portal_session_from_token(
  token: string
): Promise<PortalSession | null> {
  if (!token) return null;
  await ensure_cms_schema();
  const rows = await query_rows<Row>(
    `SELECT s.id AS session_id, s.expires_at AS session_expires_at,
            s.revoked_at AS session_revoked_at, s.app_id AS session_app_id, u.*
       FROM cms_portal_sessions s
       JOIN cms_portal_users u ON u.id = s.user_id
      WHERE s.id = ? LIMIT 1`,
    [hash_token(token)]
  );
  const row = rows[0];
  if (!row) return null;
  if (Number(row.session_expires_at) <= nowSeconds()) {
    await execute_statement(`DELETE FROM cms_portal_sessions WHERE id = ?`, [
      hash_token(token),
    ]);
    return null;
  }
  if (row.session_revoked_at !== null && row.session_revoked_at !== undefined) {
    return null;
  }
  if (String(row.status) !== "active") return null;
  const user = user_from_row(row);
  return {
    id: String(row.session_id),
    user,
    role: await role_from_id(user.role_id),
    app_id:
      row.session_app_id === null || row.session_app_id === undefined
        ? null
        : String(row.session_app_id),
    expires_at: Number(row.session_expires_at),
  };
}

export async function get_portal_session(): Promise<PortalSession | null> {
  if (!has_context()) return null;
  const token = get_context().cookies[PORTAL_COOKIE];
  if (!token) return null;
  return await portal_session_from_token(token);
}

export async function resolve_portal_app_session(
  appId: string
): Promise<PortalSession | null> {
  const session = await get_portal_session();
  if (!session) return null;
  const access = await query_rows<Row>(
    `SELECT * FROM cms_portal_app_access
      WHERE user_id = ? AND app_id = ? LIMIT 1`,
    [session.user.id, appId]
  );
  if (access[0]) {
    const accessValue = String(access[0].access ?? "view");
    if (accessValue === "none") return null;
    return {
      ...session,
      app_id: appId,
      role: await role_from_id(Number(access[0].role_id)),
    };
  }
  return { ...session, app_id: appId };
}

export async function portal_can_access_app(
  app: CmsApp,
  session: PortalSession
): Promise<boolean> {
  if (app.status !== "active") return false;
  const appSession = await resolve_portal_app_session(app.id);
  if (!appSession) return false;
  if (!appSession.role.app_access) return false;
  const explicit = await query_rows<Row>(
    `SELECT access FROM cms_portal_app_access
      WHERE user_id = ? AND app_id = ? LIMIT 1`,
    [session.user.id, app.id]
  );
  if (explicit[0]) return String(explicit[0].access) !== "none";
  const roleAccess = await query_rows<Row>(
    `SELECT access FROM cms_app_role_access
      WHERE app_id = ? AND role_id = ? LIMIT 1`,
    [app.id, session.user.role_id]
  );
  return Boolean(roleAccess[0]) && String(roleAccess[0].access) !== "none";
}

export function portal_principal(
  session: PortalSession,
  appId: string | null = null
): CmsPrincipal {
  return {
    kind: "portal",
    role: session.role,
    user_id: null,
    portal_user_id: session.user.id,
    app_id: appId ?? session.app_id,
    user_email: session.user.email,
    user_username: session.user.email,
    api_key_id: null,
    label: session.user.name || session.user.email,
    link: null,
  };
}

export async function destroy_portal_session(): Promise<void> {
  if (!has_context()) return;
  const context = get_context();
  const token = context.cookies[PORTAL_COOKIE];
  if (token) {
    await execute_statement(`DELETE FROM cms_portal_sessions WHERE id = ?`, [
      hash_token(token),
    ]);
  }
  delete context.cookies[PORTAL_COOKIE];
  if (context.canSetCookies) {
    context.responseCookies.push({
      name: PORTAL_COOKIE,
      value: "",
      options: { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 },
    });
  }
}

export async function revoke_portal_session(sessionId: string): Promise<void> {
  await ensure_cms_schema();
  await execute_statement(
    `UPDATE cms_portal_sessions SET revoked_at = ? WHERE id = ?`,
    [nowSeconds(), sessionId]
  );
}

export async function revoke_all_portal_sessions(userId: number): Promise<void> {
  await ensure_cms_schema();
  await execute_statement(
    `UPDATE cms_portal_sessions
        SET revoked_at = ?
      WHERE user_id = ? AND revoked_at IS NULL`,
    [nowSeconds(), userId]
  );
}

export async function list_portal_sessions(userId?: number): Promise<
  Array<{
    id: string;
    user_id: number;
    email: string;
    app_id: string | null;
    ip: string;
    user_agent: string;
    expires_at: number;
    revoked_at: number | null;
    created_at: number;
  }>
> {
  await ensure_cms_schema();
  const rows = userId
    ? await query_rows(
        `SELECT s.*, u.email AS email
           FROM cms_portal_sessions s
           JOIN cms_portal_users u ON u.id = s.user_id
          WHERE s.user_id = ?
          ORDER BY s.created_at DESC`,
        [userId]
      )
    : await query_rows(
        `SELECT s.*, u.email AS email
           FROM cms_portal_sessions s
           JOIN cms_portal_users u ON u.id = s.user_id
          ORDER BY s.created_at DESC LIMIT 200`
      );
  return rows.map((row) => ({
    id: String(row.id),
    user_id: Number(row.user_id),
    email: String(row.email ?? ""),
    app_id:
      row.app_id === null || row.app_id === undefined ? null : String(row.app_id),
    ip: String(row.ip ?? ""),
    user_agent: String(row.user_agent ?? ""),
    expires_at: Number(row.expires_at ?? 0),
    revoked_at:
      row.revoked_at === null || row.revoked_at === undefined
        ? null
        : Number(row.revoked_at),
    created_at: Number(row.created_at ?? 0),
  }));
}

export async function list_portal_app_access(
  userId: number
): Promise<PortalAppAccess[]> {
  await ensure_cms_schema();
  const rows = await query_rows(
    `SELECT * FROM cms_portal_app_access WHERE user_id = ? ORDER BY app_id ASC`,
    [userId]
  );
  return rows.map((row) => ({
    id: Number(row.id),
    user_id: Number(row.user_id),
    app_id: String(row.app_id),
    role_id: Number(row.role_id),
    access: String(row.access ?? "view"),
  }));
}

export async function save_portal_app_access(input: {
  userId: number;
  appId: string;
  roleId: number;
  access?: string;
}): Promise<void> {
  await ensure_cms_schema();
  await role_from_id(input.roleId);
  const access = input.access === "none" ? "none" : "view";
  const existing = await query_rows<Row>(
    `SELECT id FROM cms_portal_app_access WHERE user_id = ? AND app_id = ? LIMIT 1`,
    [input.userId, input.appId]
  );
  if (existing[0]) {
    await execute_statement(
      `UPDATE cms_portal_app_access
          SET role_id = ?, access = ?, updated_at = ?
        WHERE id = ?`,
      [input.roleId, access, nowSeconds(), Number(existing[0].id)]
    );
    return;
  }
  await execute_statement(
    `INSERT INTO cms_portal_app_access
       (user_id, app_id, role_id, access, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.userId, input.appId, input.roleId, access, nowSeconds(), nowSeconds()]
  );
}

export async function delete_portal_app_access(
  userId: number,
  appId: string
): Promise<void> {
  await ensure_cms_schema();
  await execute_statement(
    `DELETE FROM cms_portal_app_access WHERE user_id = ? AND app_id = ?`,
    [userId, appId]
  );
}

export async function create_portal_invite(input: {
  email: string;
  name?: string;
  roleId: number;
  appIds?: string[];
  createdBy: number | null;
  expiresInHours?: number;
}): Promise<{ invite: PortalInvite; token: string; user: PortalUser }> {
  await ensure_cms_schema();
  const email = normalize_email(input.email);
  if (!email || !email.includes("@")) {
    throw new EtHttpError(400, "A valid email is required.");
  }
  await role_from_id(input.roleId);
  let user = (
    await query_rows(`SELECT * FROM cms_portal_users WHERE email = ? LIMIT 1`, [
      email,
    ])
  )[0];
  if (!user) {
    const created = await create_portal_user({
      email,
      name: input.name,
      roleId: input.roleId,
      status: "invited",
    });
    user = (await query_rows(`SELECT * FROM cms_portal_users WHERE id = ?`, [
      created.id,
    ]))[0];
  }
  const token = new_token();
  const expiresIn = Math.max(
    1,
    Math.min(24 * 30, input.expiresInHours ?? INVITE_TTL_SECONDS / 3600)
  );
  await execute_statement(
    `UPDATE cms_portal_invites
        SET revoked_at = ?
      WHERE user_id = ? AND accepted_at IS NULL AND revoked_at IS NULL`,
    [nowSeconds(), Number(user.id)]
  );
  await execute_statement(
    `INSERT INTO cms_portal_invites
       (id, user_id, email, role_id, app_ids, expires_at, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      hash_token(token),
      Number(user.id),
      email,
      input.roleId,
      JSON.stringify(input.appIds ?? []),
      nowSeconds() + Math.round(expiresIn * 3600),
      input.createdBy,
      nowSeconds(),
    ]
  );
  await audit({
    actorKind: "user",
    actorId: input.createdBy,
    action: "portal.invite_created",
    subject: email,
  });
  const inviteRows = await query_rows(
    `SELECT * FROM cms_portal_invites WHERE id = ? LIMIT 1`,
    [hash_token(token)]
  );
  return {
    invite: invite_from_row(inviteRows[0]),
    token,
    user: user_from_row(user),
  };
}

export async function load_portal_invite(
  token: string
): Promise<{ invite: PortalInvite; user: PortalUser }> {
  await ensure_cms_schema();
  if (!token) throw new EtHttpError(404, "Invitation not found.");
  const rows = await query_rows(
    `SELECT * FROM cms_portal_invites WHERE id = ? LIMIT 1`,
    [hash_token(token)]
  );
  if (!rows[0]) throw new EtHttpError(404, "Invitation not found.");
  const invite = invite_from_row(rows[0]);
  if (invite.revoked_at !== null || invite.accepted_at !== null) {
    throw new EtHttpError(410, "This invitation is no longer valid.");
  }
  if (invite.expires_at <= nowSeconds()) {
    throw new EtHttpError(410, "This invitation has expired.");
  }
  const userRows = await query_rows(
    `SELECT * FROM cms_portal_users WHERE id = ? LIMIT 1`,
    [invite.user_id]
  );
  if (!userRows[0]) throw new EtHttpError(404, "Invitation not found.");
  return { invite, user: user_from_row(userRows[0]) };
}

export async function accept_portal_invite(
  token: string,
  input: { name?: string; password: string }
): Promise<PortalUser> {
  const { invite, user } = await load_portal_invite(token);
  validate_password(input.password);
  const now = nowSeconds();
  await execute_statement(
    `UPDATE cms_portal_users
        SET password_hash = ?, name = ?, status = 'active',
            email_verified_at = ?, failed_login_count = 0, locked_until = NULL,
            updated_at = ?
      WHERE id = ?`,
    [
      hashSync(input.password, BCRYPT_COST),
      input.name?.trim() || user.name,
      now,
      now,
      user.id,
    ]
  );
  await execute_statement(
    `UPDATE cms_portal_invites SET accepted_at = ? WHERE id = ?`,
    [now, invite.id]
  );
  for (const appId of invite.app_ids) {
    await save_portal_app_access({
      userId: user.id,
      appId,
      roleId: invite.role_id,
      access: "view",
    });
  }
  await execute_statement(
    `UPDATE cms_portal_users SET role_id = ? WHERE id = ?`,
    [invite.role_id, user.id]
  );
  await audit({
    actorKind: "portal",
    actorId: user.id,
    action: "portal.invite_accepted",
    subject: user.email,
  });
  return await get_portal_user(user.id);
}

export async function list_portal_invites(): Promise<PortalInvite[]> {
  await ensure_cms_schema();
  const rows = await query_rows(
    `SELECT * FROM cms_portal_invites ORDER BY created_at DESC LIMIT 200`
  );
  return rows.map(invite_from_row);
}

export async function revoke_portal_invite(inviteId: string): Promise<void> {
  await ensure_cms_schema();
  await execute_statement(
    `UPDATE cms_portal_invites SET revoked_at = ? WHERE id = ? AND accepted_at IS NULL`,
    [nowSeconds(), inviteId]
  );
}

export async function create_portal_password_reset(
  emailInput: string
): Promise<{ token: string | null; user: PortalUser | null }> {
  await ensure_cms_schema();
  const email = normalize_email(emailInput);
  const rows = await query_rows(
    `SELECT * FROM cms_portal_users WHERE email = ? AND status = 'active' LIMIT 1`,
    [email]
  );
  if (!rows[0]) return { token: null, user: null };
  const user = user_from_row(rows[0]);
  const token = new_token();
  await execute_statement(
    `UPDATE cms_portal_password_resets
        SET used_at = ?
      WHERE user_id = ? AND used_at IS NULL`,
    [nowSeconds(), user.id]
  );
  await execute_statement(
    `INSERT INTO cms_portal_password_resets
       (id, user_id, expires_at, created_at)
     VALUES (?, ?, ?, ?)`,
    [hash_token(token), user.id, nowSeconds() + RESET_TTL_SECONDS, nowSeconds()]
  );
  await audit({
    actorKind: "portal",
    actorId: user.id,
    action: "portal.password_reset_requested",
    subject: email,
  });
  return { token, user };
}

export async function load_portal_password_reset(token: string): Promise<{
  userId: number;
  email: string;
}> {
  await ensure_cms_schema();
  if (!token) throw new EtHttpError(404, "Reset link not found.");
  const rows = await query_rows(
    `SELECT r.*, u.email AS email
       FROM cms_portal_password_resets r
       JOIN cms_portal_users u ON u.id = r.user_id
      WHERE r.id = ? LIMIT 1`,
    [hash_token(token)]
  );
  if (!rows[0]) throw new EtHttpError(404, "Reset link not found.");
  const row = rows[0];
  if (row.used_at !== null && row.used_at !== undefined) {
    throw new EtHttpError(410, "This reset link has already been used.");
  }
  if (Number(row.expires_at) <= nowSeconds()) {
    throw new EtHttpError(410, "This reset link has expired.");
  }
  return { userId: Number(row.user_id), email: String(row.email ?? "") };
}

export async function reset_portal_password(
  token: string,
  password: string
): Promise<void> {
  const reset = await load_portal_password_reset(token);
  validate_password(password);
  const now = nowSeconds();
  await execute_statement(
    `UPDATE cms_portal_users
        SET password_hash = ?, failed_login_count = 0, locked_until = NULL,
            updated_at = ?
      WHERE id = ?`,
    [hashSync(password, BCRYPT_COST), now, reset.userId]
  );
  await execute_statement(
    `UPDATE cms_portal_password_resets SET used_at = ? WHERE id = ?`,
    [now, hash_token(token)]
  );
  await revoke_all_portal_sessions(reset.userId);
  await audit({
    actorKind: "portal",
    actorId: reset.userId,
    action: "portal.password_reset",
    subject: reset.email,
  });
}

export async function change_portal_password(
  userId: number,
  currentPassword: string,
  nextPassword: string
): Promise<void> {
  await ensure_cms_schema();
  const rows = await query_rows(
    `SELECT password_hash FROM cms_portal_users WHERE id = ? LIMIT 1`,
    [userId]
  );
  if (!rows[0] || !compareSync(currentPassword, String(rows[0].password_hash))) {
    throw new EtHttpError(403, "The current password is not correct.");
  }
  validate_password(nextPassword);
  await execute_statement(
    `UPDATE cms_portal_users SET password_hash = ?, updated_at = ? WHERE id = ?`,
    [hashSync(nextPassword, BCRYPT_COST), nowSeconds(), userId]
  );
  await revoke_all_portal_sessions(userId);
}

export async function list_portal_principal_links(
  principalKind: string,
  principalId: number
): Promise<PortalPrincipalLink[]> {
  await ensure_cms_schema();
  const rows = await query_rows(
    `SELECT * FROM cms_principal_links
      WHERE principal_kind = ? AND principal_id = ?
      ORDER BY created_at ASC`,
    [principalKind, principalId]
  );
  return rows.map((row) => ({
    id: Number(row.id),
    principal_kind: String(row.principal_kind),
    principal_id: Number(row.principal_id),
    collection: String(row.collection),
    record_key: String(row.record_key),
    label: "",
  }));
}

export async function save_portal_principal_link(input: {
  principalKind: "user" | "portal";
  principalId: number;
  collection: string;
  recordKey: string;
}): Promise<void> {
  await ensure_cms_schema();
  const collection = input.collection.trim();
  const recordKey = input.recordKey.trim();
  if (!collection || !recordKey) {
    throw new EtHttpError(400, "Choose a collection and record.");
  }
  const exists = await query_rows<Row>(
    `SELECT id FROM cms_principal_links
      WHERE principal_kind = ? AND principal_id = ? AND collection = ? AND record_key = ?
      LIMIT 1`,
    [input.principalKind, input.principalId, collection, recordKey]
  );
  if (exists[0]) return;
  await execute_statement(
    `INSERT INTO cms_principal_links
       (principal_kind, principal_id, collection, record_key, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [
      input.principalKind,
      input.principalId,
      collection,
      recordKey,
      nowSeconds(),
    ]
  );
}

export async function delete_portal_principal_link(linkId: number): Promise<void> {
  await ensure_cms_schema();
  await execute_statement(`DELETE FROM cms_principal_links WHERE id = ?`, [
    linkId,
  ]);
}

export async function portal_principal_link_values(
  principalKind: string,
  principalId: number
): Promise<Array<{ collection: string; record_key: string }>> {
  await ensure_cms_schema();
  const rows = await query_rows(
    `SELECT collection, record_key FROM cms_principal_links
      WHERE principal_kind = ? AND principal_id = ?
      ORDER BY created_at ASC`,
    [principalKind, principalId]
  );
  return rows.map((row) => ({
    collection: String(row.collection),
    record_key: String(row.record_key),
  }));
}
