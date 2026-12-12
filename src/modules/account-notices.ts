import { escape_html } from "@/engine/String_service";
import { send_email } from "@/modules/eterc_email";

/**
 * Optional account notices.
 *
 * They are best-effort: a missing provider or a slow relay must never block a
 * sign-in or a password change. Disable with `ET_LOGIN_NOTICE=0`.
 */
function notices_disabled(): boolean {
  const value = process.env.ET_LOGIN_NOTICE;
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "0" || normalized === "false" || normalized === "off";
}

function escape(value: string): string {
  return escape_html(value);
}

export interface LoginNotice {
  email: string;
  ip: string;
  userAgent: string;
  /** Absolute password-recovery link, when recovery is available. */
  resetUrl?: string | null;
}

function link_html(url: string): string {
  const safe = escape(url);
  return `<a href="${safe}">${safe}</a>`;
}

export async function send_login_notice(input: LoginNotice): Promise<boolean> {
  if (notices_disabled() || !input.email) {
    return false;
  }

  const time = new Date().toISOString();
  const ip = escape(input.ip || "unknown");
  const device = escape(input.userAgent || "unknown");
  const reset = input.resetUrl
    ? link_html(input.resetUrl)
    : "<em>Contact an administrator if you do not recognise this sign-in.</em>";

  const html =
    `<p>A new sign-in to your account happened.</p>` +
    `<p>Time: ${time} (UTC)<br />IP: ${ip}<br />Device: ${device}</p>` +
    `<p>If this was not you, reset your password or contact an administrator:</p>` +
    `<p>${reset}</p>`;

  return await send_email(input.email, "New sign-in to your account", html);
}

export interface PasswordChangedNotice {
  email: string;
  ip: string;
  resetUrl?: string | null;
}

export async function send_password_changed_notice(
  input: PasswordChangedNotice
): Promise<boolean> {
  if (notices_disabled() || !input.email) {
    return false;
  }

  const time = new Date().toISOString();
  const ip = escape(input.ip || "unknown");
  const next = input.resetUrl
    ? `<p>If this was not you, reset the password again:</p><p>${link_html(
        input.resetUrl
      )}</p>`
    : "<p>If this was not you, contact an administrator immediately.</p>";

  const html =
    `<p>Your account password was changed.</p>` +
    `<p>Time: ${time} (UTC)<br />IP: ${ip}</p>` +
    next;

  return await send_email(input.email, "Your password was changed", html);
}
