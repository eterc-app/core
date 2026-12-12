import { Model } from "@/engine/model";
import type { Row } from "@/engine/db";
import { TRUST_PROXY } from "@/engine/config";
import { get_context } from "@/engine/request-context";
import { password_policy_error } from "@/engine/password-policy";
import { public_url } from "@/engine/Url";
import { EtHttpError } from "@/engine/signals";
import { send_email } from "@/modules/eterc_email";
import { ensure_cms_schema } from "@/modules/cms/cms-schema";
import { create_portal_user } from "@/modules/portal/portal-auth";
import { get_login_settings } from "@/modules/login/login-settings";
import {
  VERIFY_TOKEN_TTL_SECONDS,
  create_account_token,
  hash_account_token,
  token_is_well_formed,
} from "@/modules/login/login-tokens";
import { hashSync } from "bcryptjs";
import * as crypto from "node:crypto";

const PORTAL_TABLE = "cms_portal_users";
const REQUEST_TABLE = "eterc_account_requests";
const SIGNUP_WINDOW_SECONDS = 60 * 60;
const SIGNUP_MAX_PER_EMAIL = 3;
const SIGNUP_MAX_PER_IP = 5;

export type SignupVerificationState = "active" | "pending" | "invalid";
export type SignupVerificationTarget = "portal" | "request";

/**
 * Self-service registration.
 *
 * `open` creates portal Member accounts. `request` files an access request that
 * an administrator approves; it never creates an account by itself.
 */
export class Signup_model extends Model {
  constructor(moduleName: string | null = "signup") {
    super(moduleName);
  }

  private async find_member_role_id(slug: string): Promise<number | null> {
    await ensure_cms_schema();

    const rows = (await this.db.query_bind(
      `SELECT id FROM eterc_roles
        WHERE slug = :slug
          AND is_system = 0
          AND admin_access = 0
          AND user_level_id <> 1
        LIMIT 1`,
      { slug },
      "object"
    )) as Row[];

    const id = Number(rows[0]?.id ?? 0);
    return id > 0 ? id : null;
  }

  private async find_portal_user(email: string): Promise<Row | null> {
    const rows = (await this.db.query_bind(
      `SELECT id, status, email_verified_at
         FROM cms_portal_users
        WHERE email = :email
        LIMIT 1`,
      { email },
      "object"
    )) as Row[];

    return rows[0] ?? null;
  }

  private async find_open_request(
    email: string,
    username: string
  ): Promise<Row | null> {
    const rows = (await this.db.query_bind(
      `SELECT id, email, username, status
         FROM eterc_account_requests
        WHERE status IN ('pending_email', 'pending')
          AND (LOWER(email) = LOWER(:email) OR LOWER(username) = LOWER(:username))
        LIMIT 1`,
      { email, username },
      "object"
    )) as Row[];

    return rows[0] ?? null;
  }

  private async administrator_conflict(
    email: string,
    username: string
  ): Promise<boolean> {
    const rows = (await this.db.query_bind(
      `SELECT id FROM eterc_administrators
        WHERE LOWER(email) = LOWER(:email)
           OR LOWER(username) = LOWER(:username)
        LIMIT 1`,
      { email, username },
      "object"
    )) as Row[];

    return rows.length > 0;
  }

  /**
   * True only for accounts created by self-service. Administrator invitations
   * must be accepted through their own token, never resumed here (that would
   * bypass invite expiry and revocation).
   */
  private async has_signup_record(user_id: number): Promise<boolean> {
    const rows = (await this.db.query_bind(
      `SELECT id FROM eterc_email_verifications
        WHERE target_table = :target_table AND target_id = :target_id
        LIMIT 1`,
      { target_table: PORTAL_TABLE, target_id: user_id },
      "object"
    )) as Row[];

    return rows.length > 0;
  }

  private async count_attempts(
    field: "email" | "ip_address",
    value: string,
    since: number
  ): Promise<number> {
    const rows = (await this.db.query_bind(
      `SELECT COUNT(*) AS cnt FROM eterc_signup_attempts
        WHERE ${field} = :value AND attempted_at > :since`,
      { value, since },
      "object"
    )) as Array<{ cnt: number }>;

    return rows.length > 0 ? Number(rows[0].cnt) : 0;
  }

  /** Whether another sign-up attempt is allowed for this email or IP. */
  async signup_throttled(email: string): Promise<boolean> {
    await ensure_cms_schema();

    const cutoff = now_seconds() - SIGNUP_WINDOW_SECONDS;

    await this.db.query_bind(
      "DELETE FROM eterc_signup_attempts WHERE attempted_at < :cutoff",
      { cutoff }
    );

    if (
      (await this.count_attempts("email", email, cutoff)) >= SIGNUP_MAX_PER_EMAIL
    ) {
      return true;
    }

    const ip = this.ip_address();

    if (ip === "") {
      return false;
    }

    return (await this.count_attempts("ip_address", ip, cutoff)) >= SIGNUP_MAX_PER_IP;
  }

  async record_signup_attempt(email: string): Promise<void> {
    await ensure_cms_schema();

    await this.db.insert(
      {
        email,
        ip_address: this.ip_address(),
        attempted_at: now_seconds(),
      },
      "eterc_signup_attempts"
    );
  }

  /**
   * Create or resume a portal account. The caller always shows the same
   * confirmation page, so the return value is for audit only.
   */
  async register(input: {
    email: string;
    name: string;
  }): Promise<"created" | "existing" | "resumed"> {
    await ensure_cms_schema();

    const settings = get_login_settings();
    const role_id = await this.find_member_role_id(
      settings.access.sign_up.default_role
    );

    if (role_id === null) {
      throw new Error(
        "Self-service sign-up needs a non-system Member role. Enable one in Access."
      );
    }

    const existing = await this.find_portal_user(input.email);

    if (existing !== null) {
      const verified =
        existing.email_verified_at !== null &&
        Number(existing.email_verified_at) > 0;

      // A pending self-service account may resume by requesting the link again.
      if (
        !verified &&
        String(existing.status) === "invited" &&
        (await this.has_signup_record(Number(existing.id)))
      ) {
        await this.issue_verification(Number(existing.id), input.email, "portal");
        await this.audit("account.signup_resumed", input.email);
        return "resumed";
      }

      await this.send_existing_account_email(input.email);
      await this.audit("account.signup_existing", input.email);
      return "existing";
    }

    let user_id = 0;

    try {
      const user = await create_portal_user({
        email: input.email,
        name: input.name,
        roleId: role_id,
        status: "invited",
        emailVerified: false,
      });
      user_id = user.id;
    } catch (error) {
      if (error instanceof EtHttpError && error.status === 409) {
        await this.send_existing_account_email(input.email);
        await this.audit("account.signup_existing", input.email);
        return "existing";
      }

      // A concurrent insert can surface as a unique-constraint error.
      if (/unique/i.test(String(error))) {
        await this.send_existing_account_email(input.email);
        await this.audit("account.signup_existing", input.email);
        return "existing";
      }

      throw error;
    }

    await this.issue_verification(user_id, input.email, "portal");
    await this.audit("account.signup_requested", input.email);
    return "created";
  }

  /**
   * File a CMS access request. No account exists until an administrator
   * approves the verified request.
   */
  async register_request(input: {
    username: string;
    email: string;
    name: string;
    message: string;
  }): Promise<"created" | "existing" | "resumed"> {
    await ensure_cms_schema();

    if (await this.administrator_conflict(input.email, input.username)) {
      await this.send_existing_account_email(input.email);
      await this.audit("account.request_existing", input.email);
      return "existing";
    }

    const existing = await this.find_open_request(input.email, input.username);

    if (existing !== null) {
      const same_email =
        String(existing.email ?? "").toLowerCase() === input.email.toLowerCase();

      if (same_email && String(existing.status) === "pending_email") {
        await this.issue_verification(
          Number(existing.id),
          input.email,
          "request"
        );
        await this.audit("account.request_resumed", input.email);
        return "resumed";
      }

      await this.audit("account.request_existing", input.email);
      return "existing";
    }

    const request_id = await this.db.insert(
      {
        username: input.username,
        email: input.email,
        name: input.name,
        message: input.message,
        status: "pending_email",
        ip_address: this.ip_address(),
        created_at: now_seconds(),
      },
      REQUEST_TABLE
    );

    await this.issue_verification(request_id, input.email, "request");
    await this.audit("account.request_submitted", input.email);
    return "created";
  }

  /** Issue (or rotate) the verification link for a portal user or request. */
  private async issue_verification(
    target_id: number,
    email: string,
    target: SignupVerificationTarget
  ): Promise<void> {
    const now = now_seconds();
    const token = create_account_token();
    const target_table = target === "portal" ? PORTAL_TABLE : REQUEST_TABLE;

    await this.db.query_bind(
      `UPDATE eterc_email_verifications SET used = 1
        WHERE target_table = :target_table
          AND target_id = :target_id
          AND used = 0`,
      { target_table, target_id }
    );

    await this.db.insert(
      {
        target_table,
        target_id,
        email,
        token: hash_account_token(token),
        expiry_date: now + VERIFY_TOKEN_TTL_SECONDS,
        used: 0,
        created_at: now,
      },
      "eterc_email_verifications"
    );

    const link = public_url(`signup/verify/${token}`);

    if (link === null) {
      return;
    }

    await this.send_verification_email(email, link, target);
  }

  /** Which flow a pending verification token belongs to. */
  async pending_verification(
    token: string
  ): Promise<SignupVerificationTarget | null> {
    await ensure_cms_schema();

    if (!token_is_well_formed(token)) {
      return null;
    }

    const rows = (await this.db.query_bind(
      `SELECT target_table FROM eterc_email_verifications
        WHERE token = :token
          AND used = 0
          AND expiry_date > :now
        LIMIT 1`,
      { token: hash_account_token(token), now: now_seconds() },
      "object"
    )) as Row[];

    const target = String(rows[0]?.target_table ?? "");

    if (target === PORTAL_TABLE) return "portal";
    if (target === REQUEST_TABLE) return "request";
    return null;
  }

  private async consume_verification(
    token: string,
    target: SignupVerificationTarget
  ): Promise<Row | null> {
    if (!token_is_well_formed(token)) {
      return null;
    }

    const target_table = target === "portal" ? PORTAL_TABLE : REQUEST_TABLE;
    const now = now_seconds();

    const rows = (await this.db.query_bind(
      `SELECT * FROM eterc_email_verifications
        WHERE token = :token
          AND target_table = :target_table
          AND used = 0
          AND expiry_date > :now
        LIMIT 1`,
      { token: hash_account_token(token), target_table, now },
      "object"
    )) as Row[];

    const record = rows[0];

    if (!record) {
      return null;
    }

    const consumed = (await this.db.query_bind(
      `UPDATE eterc_email_verifications SET used = 1
        WHERE id = :id AND used = 0`,
      { id: Number(record.id) }
    )) as { affectedRows?: number };

    return Number(consumed.affectedRows ?? 0) === 1 ? record : null;
  }

  /**
   * Consume a portal verification token, set the password, and activate.
   *
   * The token is single-use and hashed at rest. When approval is required the
   * account becomes eligible for an administrator to activate.
   */
  async verify(
    token: string,
    password: string
  ): Promise<SignupVerificationState> {
    await ensure_cms_schema();

    if (password_policy_error(password) !== null) {
      return "invalid";
    }

    const record = await this.consume_verification(token, "portal");

    if (!record) {
      return "invalid";
    }

    const now = now_seconds();
    const require_approval =
      get_login_settings().access.sign_up.require_approval;
    const status = require_approval ? "invited" : "active";
    const password_hash = hashSync(password, 11);

    await this.db.query_bind(
      `UPDATE cms_portal_users
          SET email_verified_at = :now,
              status = :status,
              password_hash = :password_hash,
              updated_at = :now
        WHERE id = :id`,
      {
        now,
        status,
        password_hash,
        id: Number(record.target_id),
      }
    );

    const email = String(record.email ?? "");
    await this.audit(
      require_approval ? "account.signup_verified_pending" : "account.signup_verified",
      email
    );

    return require_approval ? "pending" : "active";
  }

  /** Consume a request verification token so the request reaches the queue. */
  async verify_request(token: string): Promise<boolean> {
    await ensure_cms_schema();

    const record = await this.consume_verification(token, "request");

    if (!record) {
      return false;
    }

    const updated = (await this.db.query_bind(
      `UPDATE eterc_account_requests
          SET status = 'pending', verified_at = :now
        WHERE id = :id AND status = 'pending_email'`,
      { now: now_seconds(), id: Number(record.target_id) }
    )) as { affectedRows?: number };

    if (Number(updated.affectedRows ?? 0) !== 1) {
      return false;
    }

    await this.audit("account.request_verified", String(record.email ?? ""));
    return true;
  }

  private async send_verification_email(
    to_email: string,
    link: string,
    target: SignupVerificationTarget
  ): Promise<boolean> {
    let body = "Hello,\n\n";
    body +=
      target === "portal"
        ? "Confirm your email address to finish creating your account.\n\n"
        : "Confirm your email address to submit your CMS access request.\n\n";
    body += "Open this link to verify your email:\n";
    body += link + "\n\n";
    body += "This link can be used once and expires in 24 hours.\n\n";
    body += "If you did not request this, you can safely ignore this email.\n";

    return await send_email(
      to_email,
      target === "portal" ? "Confirm your email" : "Confirm your access request",
      `<p>${body.replace(/\n/g, "<br />\n")}</p>`
    );
  }

  private async send_existing_account_email(to_email: string): Promise<boolean> {
    const login_link = public_url("portal") ?? "/portal";
    let body = "Hello,\n\n";
    body += "Someone tried to create an account with this email address, but one already exists.\n\n";
    body += "If this was you, sign in or reset your password:\n";
    body += login_link + "\n\n";
    body += "No action is needed if you did not request this.\n";

    return await send_email(
      to_email,
      "Account already exists",
      `<p>${body.replace(/\n/g, "<br />\n")}</p>`
    );
  }

  /** Best-effort audit record. Never lets a logging failure break sign-up. */
  private async audit(action: string, subject: string): Promise<void> {
    try {
      await this.db.insert(
        {
          id: crypto.randomUUID(),
          actor_kind: "system",
          actor_id: null,
          action,
          subject,
          detail: null,
          ip: this.ip_address(),
          created_at: now_seconds(),
        },
        "cms_audit_log"
      );
    } catch {
      // Ignore audit failures.
    }
  }

  private ip_address(): string {
    if (!TRUST_PROXY) return "";

    try {
      const headers = get_context().headers;
      const forwarded = headers.get("x-forwarded-for") ?? "";
      if (forwarded) return forwarded.split(",")[0]?.trim() ?? "";
      return headers.get("x-real-ip") ?? "";
    } catch {
      return "";
    }
  }
}

function now_seconds(): number {
  return Math.floor(Date.now() / 1000);
}

export default Signup_model;
