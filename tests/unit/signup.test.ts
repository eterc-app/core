import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { create_test_database } from "../helpers/test-db";

const testDb = create_test_database("signup");

let model: import("@/modules/signup/Signup_model").Signup_model;
let db: import("@/engine/db").Db;
let createToken: () => string;
let hashToken: (token: string) => string;

const password = "a long enough password";

beforeAll(async () => {
  db = (await import("@/engine/db")).db;
  await (await import("@/modules/cms/cms-schema")).ensure_cms_schema();
  const { Signup_model } = await import("@/modules/signup/Signup_model");
  const tokens = await import("@/modules/login/login-tokens");
  createToken = tokens.create_account_token;
  hashToken = tokens.hash_account_token;
  model = new Signup_model("signup");
});

afterAll(() => {
  testDb.cleanup();
});

async function portalUser(email: string) {
  const rows = (await db.query_bind(
    `SELECT u.id, u.status, u.email_verified_at, u.role_id, r.slug AS role_slug
       FROM cms_portal_users u
       JOIN eterc_roles r ON r.id = u.role_id
      WHERE u.email = :email
      LIMIT 1`,
    { email },
    "object"
  )) as Array<{
    id: number;
    status: string;
    email_verified_at: number | null;
    role_id: number;
    role_slug: string;
  }>;
  return rows[0] ?? null;
}

async function requestRow(email: string) {
  const rows = (await db.query_bind(
    `SELECT id, status FROM eterc_account_requests WHERE email = :email LIMIT 1`,
    { email },
    "object"
  )) as Array<{ id: number; status: string }>;
  return rows[0] ?? null;
}

async function insertVerification(
  targetTable: string,
  userId: number,
  email: string
): Promise<string> {
  const token = createToken();
  const now = Math.floor(Date.now() / 1000);
  await db.insert(
    {
      target_table: targetTable,
      target_id: userId,
      email,
      token: hashToken(token),
      expiry_date: now + 3600,
      used: 0,
      created_at: now,
    },
    "eterc_email_verifications"
  );
  return token;
}

describe("portal self-service sign-up", () => {
  test("creates an invited Member account, never an administrator", async () => {
    const email = `signup-${Date.now()}@example.com`;

    expect(await model.register({ email, name: "Test User" })).toBe("created");

    const user = await portalUser(email);
    expect(user).not.toBeNull();
    expect(user?.role_slug).toBe("member");
    expect(user?.status).toBe("invited");
    expect(user?.email_verified_at).toBeNull();

    const admins = (await db.query_bind(
      "SELECT COUNT(*) AS count FROM eterc_administrators",
      {},
      "object"
    )) as Array<{ count: number }>;
    expect(Number(admins[0]?.count ?? 0)).toBe(0);
  });

  test("verifies a token exactly once and activates the account", async () => {
    const email = `verify-${Date.now()}@example.com`;
    await model.register({ email, name: "" });
    const user = await portalUser(email);
    expect(user).not.toBeNull();

    const token = await insertVerification("cms_portal_users", Number(user?.id ?? 0), email);

    expect(await model.verify(token, password)).toBe("active");

    const activated = await portalUser(email);
    expect(activated?.status).toBe("active");
    expect(Number(activated?.email_verified_at ?? 0)).toBeGreaterThan(0);

    // Replay must fail.
    expect(await model.verify(token, password)).toBe("invalid");
    // A malformed token must fail before touching the database.
    expect(await model.verify("../nope", password)).toBe("invalid");
    // A password outside the policy never activates an account.
    {
      const other = `policy-${Date.now()}@example.com`;
      await model.register({ email: other, name: "" });
      const otherUser = await portalUser(other);
      const otherToken = await insertVerification(
        "cms_portal_users",
        Number(otherUser?.id ?? 0),
        other
      );
      expect(await model.verify(otherToken, "short")).toBe("invalid");
      expect((await portalUser(other))?.status).toBe("invited");
    }
  });

  test("does not reveal or duplicate an existing verified account", async () => {
    const email = `existing-${Date.now()}@example.com`;
    await model.register({ email, name: "" });
    const user = await portalUser(email);
    const token = await insertVerification("cms_portal_users", Number(user?.id ?? 0), email);
    expect(await model.verify(token, password)).toBe("active");

    expect(await model.register({ email, name: "" })).toBe("existing");

    const rows = (await db.query_bind(
      "SELECT COUNT(*) AS count FROM cms_portal_users WHERE email = :email",
      { email },
      "object"
    )) as Array<{ count: number }>;
    expect(Number(rows[0]?.count ?? 0)).toBe(1);
  });

  test("throttles repeated attempts for the same address", async () => {
    const email = `throttle-${Date.now()}@example.com`;

    expect(await model.signup_throttled(email)).toBe(false);
    await model.record_signup_attempt(email);
    await model.record_signup_attempt(email);
    await model.record_signup_attempt(email);

    expect(await model.signup_throttled(email)).toBe(true);
  });

  test("never resumes an administrator invitation", async () => {
    const email = `invite-${Date.now()}@example.com`;
    const { create_portal_user } = await import("@/modules/portal/portal-auth");
    const roles = (await db.query_bind(
      "SELECT id FROM eterc_roles WHERE slug = 'member' LIMIT 1",
      {},
      "object"
    )) as Array<{ id: number }>;

    await create_portal_user({
      email,
      roleId: Number(roles[0]?.id ?? 0),
      status: "invited",
    });

    expect(await model.register({ email, name: "" })).toBe("existing");

    const verifications = (await db.query_bind(
      "SELECT COUNT(*) AS count FROM eterc_email_verifications WHERE email = :email",
      { email },
      "object"
    )) as Array<{ count: number }>;
    expect(Number(verifications[0]?.count ?? 0)).toBe(0);
  });

  test("request mode verifies, then produces a working set-password link", async () => {
    const stamp = Date.now();
    const email = `request-${stamp}@example.com`;
    const username = `req_${stamp}`;

    expect(
      await model.register_request({
        username,
        email,
        name: "Rita",
        message: "Need CMS access",
      })
    ).toBe("created");

    const request = await requestRow(email);
    expect(request?.status).toBe("pending_email");

    const token = await insertVerification(
      "eterc_account_requests",
      Number(request?.id ?? 0),
      email
    );

    expect(await model.pending_verification(token)).toBe("request");
    expect(await model.verify_request(token)).toBe(true);
    expect((await requestRow(email))?.status).toBe("pending");
    expect(await model.verify_request(token)).toBe(false);

    const { Eterc_administrators_model } = await import(
      "@/modules/eterc_administrators/Eterc_administrators_model"
    );
    const admins = new Eterc_administrators_model("eterc_administrators");
    const approved = await admins.approve_access_request(
      Number(request?.id ?? 0),
      1
    );

    expect(approved.ok).toBe(true);
    expect(approved.username).toBe(username);
    expect((await requestRow(email))?.status).toBe("approved");

    const invite = await admins.create_password_invite(username);
    const { Login_model } = await import("@/modules/login/Login_model");
    const login = new Login_model("login");

    // The placeholder password is unusable until the emailed link is used.
    expect(await login.validate_credentials(username, "wrong password 123", 1)).toBe(
      false
    );
    expect(await login.reset_password(invite, "admin password 1234")).toBe(true);
    expect(await login.validate_credentials(username, "admin password 1234", 1)).toBe(
      true
    );
  });

  test("rejected requests never create an account", async () => {
    const stamp = Date.now() + 1;
    const email = `reject-${stamp}@example.com`;
    const username = `rej_${stamp}`;

    await model.register_request({ username, email, name: "", message: "" });
    const request = await requestRow(email);
    const token = await insertVerification(
      "eterc_account_requests",
      Number(request?.id ?? 0),
      email
    );
    expect(await model.verify_request(token)).toBe(true);

    const { Eterc_administrators_model } = await import(
      "@/modules/eterc_administrators/Eterc_administrators_model"
    );
    const admins = new Eterc_administrators_model("eterc_administrators");

    expect(await admins.reject_access_request(Number(request?.id ?? 0), 1)).toBe(true);
    expect((await requestRow(email))?.status).toBe("rejected");

    const rows = (await db.query_bind(
      "SELECT COUNT(*) AS count FROM eterc_administrators WHERE email = :email",
      { email },
      "object"
    )) as Array<{ count: number }>;
    expect(Number(rows[0]?.count ?? 0)).toBe(0);
  });
});
