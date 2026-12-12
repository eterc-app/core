import { Model } from "@/engine/model";
import type { Row } from "@/engine/db";
import { get_context } from "@/engine/request-context";
import { Eterc_tokens } from "@/engine/Eterc_tokens";
import { password_policy_error } from "@/engine/password-policy";
import { public_url } from "@/engine/Url";
import {
  LOGIN_CONFIG,
  TRUST_PROXY,
  type LoginConfig,
  type LoginUserLevel,
} from "@/engine/config";
import { compareSync, hashSync } from "bcryptjs";
import * as crypto from "node:crypto";
import { send_email } from "@/modules/eterc_email";
import { ensure_cms_schema } from "@/modules/cms/cms-schema";
import {
  send_login_notice,
  send_password_changed_notice,
} from "@/modules/account-notices";
import { get_login_access_state, get_login_settings } from "./login-settings";
import {
  RESET_TOKEN_TTL_SECONDS,
  create_account_token,
  hash_account_token,
  token_is_well_formed,
} from "./login-tokens";

export interface PasswordResetRow extends Row {
  id: number;
  target_table: string;
  identifier: string;
  token: string;
  expiry_date: number;
  used: number;
  created_at: number;
}

export class Login_model extends Model {
  // -----------------------------------------------------------------
  // Configuration
  // -----------------------------------------------------------------
  load_config(): LoginConfig {
    return LOGIN_CONFIG;
  }

  /** Get the resolved configuration for a specific user level. */
  get_level_config(user_level_id: number): LoginUserLevel {
    const level_specific = LOGIN_CONFIG.user_levels[user_level_id];

    if (!level_specific) {
      throw new Error(`No login configuration found for user level: ${user_level_id}`);
    }

    return level_specific;
  }
  get_global_config<K extends keyof LoginConfig>(key: K): LoginConfig[K] {
    return LOGIN_CONFIG[key];
  }

  /** List of all configured user level IDs. */
  get_configured_levels(): number[] {
    return Object.keys(LOGIN_CONFIG.user_levels).map((level) => Number(level));
  }

  /** All configured user level configs, keyed by level ID. */
  get_configured_level_configs(): Record<number, LoginUserLevel> {
    return LOGIN_CONFIG.user_levels;
  }

  /** URL slug for a user level (the secret word when configured, else the ID). */
  get_login_url(user_level_id: number): string {
    const config = LOGIN_CONFIG.user_levels[user_level_id];

    if (config && config.secret_login_word) {
      return config.secret_login_word;
    }

    return String(user_level_id);
  }

  // -----------------------------------------------------------------
  // Authentication
  // -----------------------------------------------------------------
  async validate_credentials(
    identifier: string,
    password: string,
    user_level_id: number
  ): Promise<boolean> {
    const config = this.get_level_config(user_level_id);
    const password_field = config.fields.password.column;

    const user = await this.find_user(identifier, user_level_id);

    // Get a timing-safe hash.
    let hash_to_verify = await this.get_timing_safe_hash(user_level_id);

    const stored_password =
      user !== false ? user[password_field] : undefined;

    if (user !== false && typeof stored_password === "string" && stored_password !== "") {
      hash_to_verify = stored_password;
    }

    const password_valid = safeCompare(password, hash_to_verify);

    return (
      user !== false &&
      typeof stored_password === "string" &&
      stored_password !== "" &&
      Number((user as Row).active ?? 1) === 1 &&
      password_valid
    );
  }

  /** Get the list of identifier columns for a given user level. */
  get_identifier_columns(user_level_id: number): string[] {
    const config = this.get_level_config(user_level_id);
    return Object.values(config.fields.identifiers).map((ident) => ident.column);
  }

  /** Combined, human-readable identifier label ('Username or Email'). */
  get_identifier_label(user_level_id: number): string {
    const config = this.get_level_config(user_level_id);
    const labels = Object.values(config.fields.identifiers).map((ident) => ident.label);
    return labels.join(" or ");
  }

  /**
   * Find a user record, trying each configured identifier column in order.
   * The submitted value can match any configured identifier (username OR email).
   */
  async find_user(identifier: string, user_level_id: number): Promise<Row | false> {
    const config = this.get_level_config(user_level_id);
    const table = config.target_table;

    const normalized = identifier.trim();
    if (!normalized) return false;

    for (const column of this.get_identifier_columns(user_level_id)) {
      const rows = (await this.db.query_bind(
        `SELECT * FROM ${quote_id(table)}
          WHERE LOWER(${quote_id(column)}) = LOWER(:identifier)
          LIMIT 1`,
        { identifier: normalized },
        "object"
      )) as Row[];
      if (rows.length > 0) {
        return rows[0];
      }
    }

    return false;
  }

  /** Find a user by any configured identifier — used by the forgot-password flow. */
  async find_user_lax(submitted: string, user_level_id: number): Promise<Row | false> {
    return await this.find_user(submitted, user_level_id);
  }

  /**
   * Find an account by a verified email address.
   *
   * Only an unambiguous match is accepted. OAuth account linking uses this
   * instead of the broader login identifier lookup so a provider email can
   * never match a username by accident.
   */
  async find_user_by_email(email: string, user_level_id: number): Promise<Row | false> {
    const normalized = email.trim();

    if (!normalized) return false;

    const config = this.get_level_config(user_level_id);
    const email_column = Object.values(config.fields.identifiers).find(
      (identifier) => identifier.column.toLowerCase() === "email"
    )?.column;

    if (!email_column) return false;

    const rows = (await this.db.query_bind(
      `SELECT * FROM ${quote_id(config.target_table)}
        WHERE LOWER(${quote_id(email_column)}) = LOWER(:email)
        LIMIT 2`,
      { email: normalized },
      "object"
    )) as Row[];

    return rows.length === 1 ? rows[0] : false;
  }

  /**
   * Timing-safe bcrypt hash: the first stored password hash in the table, or a
   * freshly generated dummy hash when the table has no hashes yet.
   */
  private async get_timing_safe_hash(user_level_id: number): Promise<string> {
    const config = this.get_level_config(user_level_id);
    const table = config.target_table;
    const pw_field = config.fields.password.column;
    const cost = LOGIN_CONFIG.password_hash_cost ?? 11;

    const rows = (await this.db.query_bind(
      `SELECT ${quote_id(pw_field)} FROM ${quote_id(table)}
        WHERE ${quote_id(pw_field)} IS NOT NULL
          AND ${quote_id(pw_field)} != '' LIMIT 1`,
      [],
      "object"
    )) as Row[];

    if (rows.length > 0) {
      const candidate = rows[0][pw_field];
      if (typeof candidate === "string" && candidate !== "") {
        return candidate;
      }
    }

    return hashSync("timing_protection_dummy", cost);
  }

  // -----------------------------------------------------------------
  // Rate Limiting
  // -----------------------------------------------------------------

  /** Whether a login attempt is allowed for the identifier / IP. */
  async is_login_allowed(identifier: string, user_level_id: number): Promise<boolean> {
    await this.remove_expired_restrictions(user_level_id);

    const max_attempts = Number(LOGIN_CONFIG.max_failed_attempts ?? 3);
    const block_duration = Number(LOGIN_CONFIG.block_duration ?? 900);
    const block_time = now_seconds() - block_duration;

    // Check by identifier.
    if (
      (await this.count_recent_attempts(user_level_id, "identifier", identifier, block_time)) >=
      max_attempts
    ) {
      return false;
    }

    // Check by IP.
    if (
      (await this.count_recent_attempts(user_level_id, "ip_address", this.ip_address(), block_time)) >=
      max_attempts
    ) {
      return false;
    }

    return true;
  }

  /** Count recent failed attempts matching a field. */
  private async count_recent_attempts(
    user_level_id: number,
    field: "identifier" | "ip_address",
    value: string,
    since_time: number
  ): Promise<number> {
    const config = this.get_level_config(user_level_id);

    const rows = (await this.db.query_bind(
      `SELECT COUNT(*) as cnt FROM login_attempts
        WHERE target_table = :target_table
          AND ${quote_id(field)} = :value
          AND attempted_at > :since_time`,
      {
        target_table: config.target_table,
        value,
        since_time,
      },
      "object"
    )) as Array<{ cnt: number }>;

    return rows.length > 0 ? Number(rows[0].cnt) : 0;
  }

  /** Record a failed login attempt. */
  async record_failed_attempt(identifier: string, user_level_id: number): Promise<void> {
    const config = this.get_level_config(user_level_id);

    await this.db.insert(
      {
        target_table: config.target_table,
        identifier,
        ip_address: this.ip_address(),
        attempted_at: now_seconds(),
      },
      "login_attempts"
    );
  }

  /** Remove expired restriction records for the level's target table. */
  async remove_expired_restrictions(user_level_id: number): Promise<void> {
    const config = this.get_level_config(user_level_id);
    const block_duration = Number(LOGIN_CONFIG.block_duration ?? 900);
    const cutoff = now_seconds() - block_duration;

    await this.db.query_bind(
      `DELETE FROM login_attempts
        WHERE target_table = :target_table
          AND attempted_at < :cutoff`,
      {
        target_table: config.target_table,
        cutoff,
      }
    );
  }

  /** Clear all failed attempts for a given identifier. */
  async clear_failed_attempts(identifier: string, user_level_id: number): Promise<void> {
    const config = this.get_level_config(user_level_id);

    await this.db.query_bind(
      `DELETE FROM login_attempts
        WHERE target_table = :target_table
          AND identifier = :identifier`,
      {
        target_table: config.target_table,
        identifier,
      }
    );
  }

  /** Unlock all users (dev mode only). */
  async unlock_all(): Promise<void> {
    await this.db.attempt_truncate("login_attempts");
  }

  // -----------------------------------------------------------------
  // Login / Token Management
  // -----------------------------------------------------------------

  /**
   * Log a user in and create an authentication token.
   *
   * @param remember 0 for session storage, 1 for a persistent cookie.
   * @returns the token string, or false on failure.
   */
  async log_user_in(
    identifier: string,
    user_level_id: number,
    remember = 0
  ): Promise<string | false> {
    const user = await this.find_user(identifier, user_level_id);

    if (user === false) {
      return false;
    }

    return await this.login_user_row(user, user_level_id, remember);
  }

  /**
   * Create an authentication token for an already resolved account row.
   *
   * Used by password login after credential validation and by the OAuth
   * callback after its own account/linking checks. It deliberately does not
   * accept an identifier, so callers cannot skip those checks accidentally.
   */
  async login_user_row(user: Row, user_level_id: number, remember = 0): Promise<string | false> {
    const config = this.get_level_config(user_level_id);
    const eterc_user_id = this.get_user_ref_id(user, config);

    if (eterc_user_id <= 0) {
      return false;
    }

    if (Number(user.active ?? 1) !== 1) {
      return false;
    }

    const tokens = new Eterc_tokens();
    let token: string;

    if (remember === 1 && config.allow_remember === 1) {
      const expiry_date = now_seconds() + 86400 * config.remember_days;
      token = await tokens.generate_token({
        user_id: eterc_user_id,
        expiry_date,
        set_cookie: true,
      });
    } else {
      token = await tokens.generate_token({ user_id: eterc_user_id });
    }

    await this.update_login_stats(config, user);
    this.notify_login(config, user, user_level_id);
    return token;
  }

  /**
   * Email a best-effort sign-in notice. Never blocks or fails the login.
   */
  private notify_login(
    _config: LoginUserLevel,
    user: Row,
    user_level_id: number
  ): void {
    const email = typeof user.email === "string" ? user.email.trim() : "";

    if (email === "") {
      return;
    }

    const recovery = get_login_access_state(get_login_settings()).password_reset;
    const resetUrl = recovery
      ? public_url(`login/forgot_password/${this.get_login_url(user_level_id)}`)
      : null;
    let user_agent = "";

    try {
      user_agent = get_context().headers.get("user-agent") ?? "";
    } catch {
      user_agent = "";
    }

    void send_login_notice({
      email,
      ip: this.ip_address(),
      userAgent: user_agent,
      resetUrl,
    }).catch(() => {
      // A notice failure must never affect authentication.
    });
  }

  /**
   * Update login statistics on the user's record.
   *
   * After a successful login, checks whether the target table has columns
   * named 'num_logins' and/or 'last_login'. If present, num_logins is
   * incremented and last_login is set to the current date/time. This is
   * purely opt-in: if the columns do not exist, nothing happens.
   */
  private async update_login_stats(config: LoginUserLevel, user: Row): Promise<void> {
    const table = config.target_table;
    const user_ref_field = config.user_ref_field;
    const user_id = this.get_user_ref_id(user, config);

    if (user_id <= 0 || user_ref_field === "") {
      return;
    }

    const columns = await this.db.describe_table(table);

    if (columns === false || !Array.isArray(columns)) {
      return; // Table not found or error.
    }

    const set_clauses: string[] = [];
    const params: Row = { user_id };
    let has_last_login = false;

    for (const col of columns) {
      const col_name = String(col.name ?? "");

      if (col_name === "num_logins") {
        set_clauses.push("num_logins = num_logins + 1");
      }

      if (col_name === "last_login") {
        has_last_login = true;
        const type = String(col.type ?? "").toLowerCase();

        if (type.includes("int")) {
          // Integer column — store Unix timestamp.
          params.last_login = now_seconds();
        } else if (type.startsWith("date")) {
          // DATE column — store Y-m-d.
          params.last_login = date_ymd();
        } else if (type.startsWith("datetime") || type.startsWith("timestamp")) {
          // DATETIME or TIMESTAMP column.
          params.last_login = date_ymd_his();
        } else {
          // Unknown type — skip last_login update.
          has_last_login = false;
        }

        if (has_last_login) {
          set_clauses.push("last_login = :last_login");
        }
      }
    }

    if (set_clauses.length === 0) {
      return; // Neither column exists (or unknown type).
    }

    await this.db.query_bind(
      `UPDATE ${quote_id(table)}
          SET ${set_clauses.join(", ")}
        WHERE ${quote_id(user_ref_field)} = :user_id`,
      params
    );
  }

  // -----------------------------------------------------------------
  // Password Reset
  // -----------------------------------------------------------------

  /** Generate a password reset token, or false when the user is not found. */
  async generate_reset_token(
    identifier: string,
    user_level_id: number
  ): Promise<string | false> {
    const user = await this.find_user(identifier, user_level_id);

    if (user === false) {
      return false;
    }

    const config = this.get_level_config(user_level_id);
    const now = now_seconds();
    const token = create_account_token();

    // A new request invalidates every earlier link for this account.
    await this.db.query_bind(
      `UPDATE password_resets SET used = 1
        WHERE target_table = :target_table
          AND identifier = :identifier
          AND used = 0`,
      {
        target_table: config.target_table,
        identifier,
      }
    );

    await this.db.insert(
      {
        target_table: config.target_table,
        identifier,
        // Only the hash is stored; the raw token exists in the email alone.
        token: hash_account_token(token),
        expiry_date: now + RESET_TOKEN_TTL_SECONDS,
        used: 0,
        created_at: now,
      },
      "password_resets"
    );

    return token;
  }

  /** Validate a password reset token — returns the reset record or false. */
  async validate_reset_token(token: string): Promise<PasswordResetRow | false> {
    if (!token_is_well_formed(token)) {
      return false;
    }

    const rows = (await this.db.query_bind(
      `SELECT * FROM password_resets
        WHERE token = :token
          AND used = 0
          AND expiry_date > :now
        LIMIT 1`,
      {
        token: hash_account_token(token),
        now: now_seconds(),
      },
      "object"
    )) as PasswordResetRow[];

    return rows.length > 0 ? rows[0] : false;
  }

  /**
   * Update a user's password using a validated reset token.
   *
   * The token is consumed with a conditional UPDATE, so two concurrent
   * submissions cannot both succeed. The password is written by primary key,
   * never by a fuzzy identifier match.
   */
  async reset_password(token: string, new_password: string): Promise<boolean> {
    if (password_policy_error(new_password) !== null) {
      return false;
    }

    const reset = await this.validate_reset_token(token);
    if (reset === false) {
      return false;
    }

    const level_id = this.get_level_id_for_table(reset.target_table);
    if (level_id <= 0) {
      return false;
    }

    const config = this.get_level_config(level_id);
    const ident_field = Object.values(config.fields.identifiers)[0]?.column;
    if (!ident_field) {
      return false;
    }

    const pw_field = config.fields.password.column;
    const cost = Number(LOGIN_CONFIG.password_hash_cost ?? 11);
    const hash = hashSync(new_password, cost);
    const token_hash = hash_account_token(token);

    const updated = await this.db.transaction(async (trx) => {
      const consumed = (await trx.query_bind(
        `UPDATE password_resets SET used = 1
          WHERE token = :token
            AND used = 0
            AND expiry_date > :now`,
        { token: token_hash, now: now_seconds() }
      )) as { affectedRows?: number };

      if (Number(consumed.affectedRows ?? 0) !== 1) {
        return false;
      }

      const rows = (await trx.query_bind(
        `SELECT id FROM ${quote_id(reset.target_table)}
          WHERE LOWER(${quote_id(ident_field)}) = LOWER(:identifier)
          LIMIT 1`,
        { identifier: reset.identifier },
        "object"
      )) as Row[];
      const target = rows[0];
      const target_id = Number(target?.id ?? 0);

      if (!target || target_id <= 0) {
        return false;
      }

      await trx.update_where(
        reset.target_table,
        { [pw_field]: hash },
        "id",
        target_id
      );
      return true;
    });

    if (!updated) {
      return false;
    }

    // Revoke every existing session for the account.
    const user = await this.find_user(reset.identifier, level_id);

    if (user !== false) {
      const eterc_user_id = this.get_user_ref_id(user, config);

      if (eterc_user_id > 0) {
        await new Eterc_tokens().delete_old_tokens(eterc_user_id);
      }

      const email = typeof user.email === "string" ? user.email.trim() : "";

      if (email !== "") {
        const recovery = get_login_access_state(get_login_settings()).password_reset;
        const resetUrl = recovery
          ? public_url(`login/forgot_password/${this.get_login_url(level_id)}`)
          : null;

        await send_password_changed_notice({
          email,
          ip: this.ip_address(),
          resetUrl,
        }).catch(() => false);
      }
    }

    return true;
  }

  // -----------------------------------------------------------------
  // Password reset abuse controls
  // -----------------------------------------------------------------

  private async count_reset_attempts(
    target_table: string,
    field: "identifier" | "ip_address",
    value: string,
    since: number
  ): Promise<number> {
    const rows = (await this.db.query_bind(
      `SELECT COUNT(*) as cnt FROM password_reset_attempts
        WHERE target_table = :target_table
          AND ${quote_id(field)} = :value
          AND attempted_at > :since`,
      { target_table, value, since },
      "object"
    )) as Array<{ cnt: number }>;

    return rows.length > 0 ? Number(rows[0].cnt) : 0;
  }

  /** Whether another reset request is allowed for this identifier or IP. */
  async password_reset_throttled(
    identifier: string,
    user_level_id: number
  ): Promise<boolean> {
    await ensure_cms_schema();

    const config = this.get_level_config(user_level_id);
    const window_seconds = 60 * 60;
    const max_per_identifier = 3;
    const max_per_ip = 10;
    const cutoff = now_seconds() - window_seconds;

    await this.db.query_bind(
      "DELETE FROM password_reset_attempts WHERE attempted_at < :cutoff",
      { cutoff }
    );

    const normalized = identifier.trim().toLowerCase();

    if (
      (await this.count_reset_attempts(
        config.target_table,
        "identifier",
        normalized,
        cutoff
      )) >= max_per_identifier
    ) {
      return true;
    }

    const ip = this.ip_address();

    if (ip === "") {
      return false;
    }

    return (
      (await this.count_reset_attempts(
        config.target_table,
        "ip_address",
        ip,
        cutoff
      )) >= max_per_ip
    );
  }

  /** Record a reset request whether or not the account exists. */
  async record_password_reset_attempt(
    identifier: string,
    user_level_id: number
  ): Promise<void> {
    await ensure_cms_schema();

    const config = this.get_level_config(user_level_id);

    await this.db.insert(
      {
        target_table: config.target_table,
        identifier: identifier.trim().toLowerCase(),
        ip_address: this.ip_address(),
        attempted_at: now_seconds(),
      },
      "password_reset_attempts"
    );
  }

  /** Best-effort audit record. Never lets a logging failure break auth. */
  async audit_account(
    action: string,
    subject: string,
    detail: string | null = null
  ): Promise<void> {
    try {
      await this.db.insert(
        {
          id: crypto.randomUUID(),
          actor_kind: "system",
          actor_id: null,
          action,
          subject,
          detail,
          ip: this.ip_address(),
          created_at: now_seconds(),
        },
        "cms_audit_log"
      );
    } catch {
      // Audit is best effort; the authentication decision already happened.
    }
  }

  async send_reset_email(to_email: string, reset_link: string): Promise<boolean> {
    let body = "Hello,\n\n";
    body += "We received a request to reset your password.\n\n";
    body += "Click the link below to reset your password:\n";
    body += reset_link + "\n\n";
    body += "This link can be used once and expires in 30 minutes.\n\n";
    body += "If you did not request a password reset, you can safely ignore this email.\n";

    const html_body = body.replace(/\n/g, "<br />\n");

    return await send_email(to_email, "Password Reset Request", `<p>${html_body}</p>`);
  }

  // -----------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------

  /** Get the user level ID associated with a reset token (null when invalid). */
  async get_level_id_for_token(token: string): Promise<number | null> {
    const reset = await this.validate_reset_token(token);

    if (reset === false) {
      return null;
    }

    return this.get_level_id_for_table(reset.target_table);
  }

  /** Find the user level ID for a given target table name (0 when not found). */
  private get_level_id_for_table(table_name: string): number {
    const full = this.load_config();

    for (const [level_id, level_config] of Object.entries(full.user_levels)) {
      if (level_config.target_table === table_name) {
        return Number(level_id);
      }
    }

    return 0;
  }

  /** Hash a password with bcrypt using the configured cost factor. */
  hash_password(password: string): string {
    const cost = Number(LOGIN_CONFIG.password_hash_cost ?? 11);
    return hashSync(password, cost);
  }

  /** The user's eterc_users.id, honouring the configured reference column. */
  private get_user_ref_id(user: Row, config: LoginUserLevel): number {
    const configured = user[config.user_ref_field];

    if (configured !== undefined && configured !== null) {
      const parsed = Number(configured);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }

    return 0;
  }

  /** Client IP for rate-limit tracking, only when a proxy is trusted. */
  private ip_address(): string {
    if (!TRUST_PROXY) return "";

    const ctx = get_context();

    const forwarded = ctx.headers.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return first;
    }

    return ctx.headers.get("x-real-ip") ?? "";
  }
}

// ---------------------------------------------------------------------------
// Module helpers
// ---------------------------------------------------------------------------

function now_seconds(): number {
  return Math.floor(Date.now() / 1000);
}
function quote_id(identifier: string): string {
  const clean = identifier.replace(/[^a-zA-Z0-9_]/g, "");

  if (clean === "") {
    throw new Error("Invalid database identifier.");
  }

  return `"${clean}"`;
}

/** bcrypt comparison that mirrors password_verify() on malformed hashes. */
function safeCompare(password: string, hash: string): boolean {
  try {
    return compareSync(password, hash);
  } catch {
    return false;
  }
}

function pad(number: number): string {
  return String(number).padStart(2, "0");
}

function date_ymd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function date_ymd_his(): string {
  const now = new Date();
  return (
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ` +
    `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  );
}

export default Login_model;


