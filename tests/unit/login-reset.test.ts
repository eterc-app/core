import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { create_test_database } from "../helpers/test-db";

const testDb = create_test_database("login-reset");

let model: import("@/modules/login/Login_model").Login_model;
let db: import("@/engine/db").Db;
let hashToken: (token: string) => string;

const initialPassword = "initial password 123";

beforeAll(async () => {
  db = (await import("@/engine/db")).db;
  const { Login_model } = await import("@/modules/login/Login_model");
  const { hash_account_token } = await import("@/modules/login/login-tokens");
  const { hashSync } = await import("bcryptjs");

  hashToken = hash_account_token;

  const userId = await db.insert(
    { code: "test-user-code", user_level_id: 1 },
    "eterc_users"
  );
  await db.insert(
    {
      username: "admin",
      email: "admin@example.com",
      first_name: "",
      last_name: "",
      title: "",
      password: hashSync(initialPassword, 4),
      eterc_user_id: userId,
      active: 1,
    },
    "eterc_administrators"
  );

  model = new Login_model("login");
});

afterAll(() => {
  testDb.cleanup();
});

describe("password reset tokens", () => {
  test("store only a hash and rotate on a new request", async () => {
    const first = await model.generate_reset_token("admin", 1);
    expect(typeof first).toBe("string");

    const stored = (await db.query_bind(
      "SELECT token FROM password_resets WHERE used = 0",
      {},
      "object"
    )) as Array<{ token: string }>;

    expect(stored).toHaveLength(1);
    expect(stored[0].token).toBe(hashToken(first as string));
    expect(stored[0].token).not.toBe(first);

    // A fresh request invalidates the previous link.
    const second = await model.generate_reset_token("admin", 1);
    expect(await model.validate_reset_token(first as string)).toBe(false);
    expect(await model.validate_reset_token(second as string)).not.toBe(false);
  });

  test("are strictly single use", async () => {
    const token = (await model.generate_reset_token("admin", 1)) as string;

    const tooShort = await model.reset_password(token, "short");
    expect(tooShort).toBe(false);

    const newPassword = "a much better password";
    expect(await model.reset_password(token, newPassword)).toBe(true);

    // Replaying the same link must fail.
    expect(await model.reset_password(token, "another password 1")).toBe(false);

    expect(await model.validate_credentials("admin", newPassword, 1)).toBe(true);
    expect(await model.validate_credentials("admin", initialPassword, 1)).toBe(false);
  });
});
