import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { create_test_database } from "../helpers/test-db";

const db = create_test_database("sso-flow");
const issuer = "https://sso-flow.example.test";
const jwksUri = `${issuer}/jwks`;
const clientId = "flow-client";

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const jwk = publicKey.export({ format: "jwk" }) as Record<string, unknown>;
let idToken = "";

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function sign(claims: Record<string, unknown>): string {
  const header = encode({ alg: "RS256", typ: "JWT", kid: "flow-key" });
  const payload = encode(claims);
  const signature = crypto.sign(
    "RSA-SHA256",
    Buffer.from(`${header}.${payload}`),
    privateKey
  );
  return `${header}.${payload}.${signature.toString("base64url")}`;
}

beforeAll(async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL, init?: RequestInit) => {
      const value = String(url);
      if (value === `${issuer}/.well-known/openid-configuration`) {
        return new Response(
          JSON.stringify({
            issuer,
            authorization_endpoint: `${issuer}/authorize`,
            token_endpoint: `${issuer}/token`,
            userinfo_endpoint: `${issuer}/userinfo`,
            jwks_uri: jwksUri,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (value === jwksUri) {
        return new Response(
          JSON.stringify({
            keys: [{ ...jwk, kid: "flow-key", alg: "RS256", use: "sig" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (value === `${issuer}/token` && init?.method === "POST") {
        return new Response(
          JSON.stringify({ access_token: "access-token", id_token: idToken }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (value === `${issuer}/userinfo`) {
        return new Response(
          JSON.stringify({
            sub: "viewer-1",
            email: "viewer@example.test",
            name: "Viewer",
            groups: ["Finance"],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("not found", { status: 404 });
    })
  );
});

afterAll(() => {
  vi.unstubAllGlobals();
  db.cleanup();
});

describe("SSO share flow", () => {
  it("completes authorization, verifies the token, and creates a session", async () => {
    const { save_sso_settings } = await import(
      "@/modules/public_share/sso-store"
    );
    const { start_app_share_sso, complete_app_share_sso } = await import(
      "@/modules/public_share/share-sso"
    );
    const {
      create_app,
      create_app_page,
      create_app_share,
      get_app_share_session,
      set_app_page_status,
    } = await import("@/modules/cms/cms-apps");

    await save_sso_settings({
      issuer,
      clientId,
      clientSecret: "secret",
      scopes: "openid email profile groups",
      groupClaim: "groups",
      enabled: true,
      updatedBy: 1,
    });
    const app = await create_app({
      name: "SSO flow",
      slug: `sso-flow-${Date.now()}`,
      description: "",
      icon: "",
      color: "",
      type: "crm",
      status: "active",
      settings: {},
      createdBy: 1,
    });
    const page = await create_app_page({
      appId: app.id,
      name: "Shared",
      slug: "shared",
      type: "dashboard",
      collection: null,
      audience: "public",
      layout: {},
      settings: {},
      sort: 1,
      createdBy: 1,
    });
    await set_app_page_status(page.id, "published");
    const share = await create_app_share({
      appId: app.id,
      pageId: page.id,
      publicFields: [],
      accessMode: "sso",
      ssoGroups: ["Finance"],
      createdBy: 1,
    });

    const authorizeUrl = await start_app_share_sso({
      shareToken: share.token,
      redirectUri: "https://app.example.test/api/auth/sso/callback",
    });
    const nonce = new URL(authorizeUrl).searchParams.get("nonce") ?? "";
    const state = new URL(authorizeUrl).searchParams.get("state") ?? "";
    expect(nonce).toBeTruthy();
    expect(state).toBeTruthy();
    expect(authorizeUrl).toContain("code_challenge=");

    const now = Math.floor(Date.now() / 1000);
    idToken = sign({
      iss: issuer,
      aud: clientId,
      sub: "viewer-1",
      email: "viewer@example.test",
      name: "Viewer",
      iat: now,
      exp: now + 300,
      nonce,
    });

    const result = await complete_app_share_sso({
      state,
      code: "authorization-code",
      ip: "203.0.113.7",
    });
    expect(result.shareToken).toBe(share.token);
    const session = await get_app_share_session(result.sessionId);
    expect(session?.email).toBe("viewer@example.test");
    expect(session?.groups).toContain("Finance");
  });
});
