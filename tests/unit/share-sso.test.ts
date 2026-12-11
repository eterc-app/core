import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const issuer = "https://idp.example.test";
const jwksUri = `${issuer}/jwks`;
const clientId = "share-client";

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const jwk = publicKey.export({ format: "jwk" }) as Record<string, unknown>;

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function sign(claims: Record<string, unknown>, kid = "test-key"): string {
  const header = encode({ alg: "RS256", typ: "JWT", kid });
  const payload = encode(claims);
  const signature = crypto.sign(
    "RSA-SHA256",
    Buffer.from(`${header}.${payload}`),
    privateKey
  );
  return `${header}.${payload}.${signature.toString("base64url")}`;
}

function claims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: issuer,
    aud: clientId,
    sub: "viewer-1",
    email: "viewer@example.test",
    name: "Viewer",
    iat: now,
    exp: now + 300,
    nonce: "nonce-1",
    ...overrides,
  };
}

beforeAll(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL) => {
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
            keys: [{ ...jwk, kid: "test-key", alg: "RS256", use: "sig" }],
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
});

describe("share SSO identity token verification", () => {
  it("accepts a valid signed token", async () => {
    const { verify_id_token } = await import(
      "@/modules/public_share/share-sso"
    );
    const result = await verify_id_token({
      idToken: sign(claims()),
      issuer,
      clientId,
      nonce: "nonce-1",
    });
    expect(result.sub).toBe("viewer-1");
    expect(result.email).toBe("viewer@example.test");
  });

  it("rejects a bad nonce", async () => {
    const { verify_id_token } = await import(
      "@/modules/public_share/share-sso"
    );
    await expect(
      verify_id_token({
        idToken: sign(claims({ nonce: "other" })),
        issuer,
        clientId,
        nonce: "nonce-1",
      })
    ).rejects.toThrow(/nonce/);
  });

  it("rejects the wrong audience", async () => {
    const { verify_id_token } = await import(
      "@/modules/public_share/share-sso"
    );
    await expect(
      verify_id_token({
        idToken: sign(claims({ aud: "another-client" })),
        issuer,
        clientId,
      })
    ).rejects.toThrow(/audience/);
  });

  it("rejects an expired token", async () => {
    const { verify_id_token } = await import(
      "@/modules/public_share/share-sso"
    );
    await expect(
      verify_id_token({
        idToken: sign(claims({ exp: 1 })),
        issuer,
        clientId,
      })
    ).rejects.toThrow(/expired/);
  });

  it("rejects a tampered signature", async () => {
    const { verify_id_token } = await import(
      "@/modules/public_share/share-sso"
    );
    const token = sign(claims());
    const [header, payload] = token.split(".");
    await expect(
      verify_id_token({
        idToken: `${header}.${payload}.AAAA`,
        issuer,
        clientId,
      })
    ).rejects.toThrow(/signature/);
  });
});
