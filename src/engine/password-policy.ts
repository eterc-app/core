/**
 * Shared password policy.
 *
 * Length is the only composition rule. bcrypt truncates at 72 bytes, so a
 * longer secret would silently lose entropy; reject it instead.
 */
import { createHash } from "node:crypto";
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 200;
export const PASSWORD_MAX_BYTES = 72;

export function password_policy_error(password: string): string | null {
  if (typeof password !== "string" || password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`;
  }
  if (Buffer.byteLength(password, "utf8") > PASSWORD_MAX_BYTES) {
    return "Password is too long. Use 72 bytes or fewer.";
  }
  if (!/\S/.test(password)) {
    return "Password must contain at least one non-space character.";
  }
  return null;
}

const BREACH_API = "https://api.pwnedpasswords.com/range/";
const BREACH_TIMEOUT_MS = 3000;
const BREACH_CACHE_LIMIT = 256;

const breach_cache = new Map<string, Set<string>>();

function breach_check_disabled(): boolean {
  const value = process.env.ET_PASSWORD_BREACH_CHECK;
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "0" || normalized === "false" || normalized === "off";
}

/**
 * Check a password against the Pwned Passwords range API using k-anonymity:
 * only the first five characters of the SHA-1 digest leave the server.
 *
 * Fails open. A network outage or provider error must never block sign-in or
 * password recovery; the local policy still applies.
 */
export async function password_breach_error(
  password: string
): Promise<string | null> {
  if (breach_check_disabled() || typeof password !== "string" || password === "") {
    return null;
  }

  const digest = createHash("sha1")
    .update(password, "utf8")
    .digest("hex")
    .toUpperCase();
  const prefix = digest.slice(0, 5);
  const suffix = digest.slice(5);

  let suffixes = breach_cache.get(prefix);

  if (!suffixes) {
    try {
      const response = await fetch(`${BREACH_API}${prefix}`, {
        headers: {
          "Add-Padding": "true",
          "User-Agent": "Eterc-Password-Screening",
        },
        signal: AbortSignal.timeout(BREACH_TIMEOUT_MS),
      });

      if (!response.ok) {
        return null;
      }

      const text = await response.text();
      suffixes = new Set(
        text
          .split(/\r?\n/)
          .map((line) => line.split(":")[0]?.trim().toUpperCase() ?? "")
          .filter(Boolean)
      );

      if (breach_cache.size >= BREACH_CACHE_LIMIT) {
        breach_cache.clear();
      }
      breach_cache.set(prefix, suffixes);
    } catch {
      return null;
    }
  }

  return suffixes.has(suffix)
    ? "This password has appeared in a data breach. Choose a different one."
    : null;
}
