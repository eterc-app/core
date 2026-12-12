import * as crypto from "node:crypto";

/**
 * Account tokens for password reset and email verification.
 *
 * The raw token is the only bearer secret. It is emailed once and never stored:
 * the database keeps a SHA-256 hash, so a database read cannot be replayed as a
 * login link.
 */
export const RESET_TOKEN_TTL_SECONDS = 60 * 30;
export const VERIFY_TOKEN_TTL_SECONDS = 60 * 60 * 24;

/** 32 random bytes, base64url encoded (43 characters). */
export function create_account_token(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hash_account_token(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

/** Reject anything that cannot be one of our own tokens before hashing it. */
export function token_is_well_formed(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}
