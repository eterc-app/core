import { describe, expect, test } from "vitest";
import {
  create_account_token,
  hash_account_token,
  token_is_well_formed,
} from "@/modules/login/login-tokens";
import {
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  password_policy_error,
} from "@/engine/password-policy";

describe("account tokens", () => {
  test("are 43-character base64url secrets", () => {
    const token = create_account_token();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(token_is_well_formed(token)).toBe(true);
    expect(create_account_token()).not.toBe(token);
  });

  test("are hashed to a stable 64-character digest", () => {
    const token = create_account_token();
    const hash = hash_account_token(token);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash_account_token(token)).toBe(hash);
    expect(hash).not.toContain(token);
  });

  test("reject malformed values before hashing", () => {
    expect(token_is_well_formed("")).toBe(false);
    expect(token_is_well_formed("a".repeat(64))).toBe(false);
    expect(token_is_well_formed("a".repeat(43))).toBe(true);
    expect(token_is_well_formed("../etc/passwd")).toBe(false);
  });
});

describe("password policy", () => {
  test("accepts a long-enough password", () => {
    expect(password_policy_error("correct horse battery")).toBeNull();
  });

  test("enforces the minimum length", () => {
    expect(password_policy_error("a".repeat(PASSWORD_MIN_LENGTH - 1))).toContain(
      "at least"
    );
  });

  test("rejects secrets that bcrypt would truncate", () => {
    expect(password_policy_error("a".repeat(PASSWORD_MAX_BYTES + 1))).toContain(
      "too long"
    );
  });

  test("rejects whitespace-only values", () => {
    expect(password_policy_error("            ")).toContain("non-space");
  });
});
