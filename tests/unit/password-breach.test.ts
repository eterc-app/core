import { createHash } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import { password_breach_error } from "@/engine/password-policy";

function digest(password: string): string {
  return createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.ET_PASSWORD_BREACH_CHECK;
});

describe("breached password screening", () => {
  test("sends only the five-character prefix and flags a match", async () => {
    const password = `breach-alpha-${Date.now()}`;
    const hash = digest(password);
    const fetchMock = vi.fn(async (url: string) => {
      expect(url).toBe(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`);
      return new Response(`${hash.slice(5)}:42\r\n0000000000000000000000000000000000A:1`);
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(await password_breach_error(password)).toContain("data breach");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("returns null for an unmatched password", async () => {
    const password = `breach-beta-${Date.now()}`;
    const hash = digest(password);
    const fetchMock = vi.fn(async () => {
      return new Response(`0000000000000000000000000000000000A:1`);
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(await password_breach_error(password)).toBeNull();
    expect(hash.length).toBe(40);
  });

  test("fails open when the provider is unreachable", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("network down");
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(await password_breach_error(`breach-gamma-${Date.now()}`)).toBeNull();
  });

  test("can be disabled by the environment", async () => {
    process.env.ET_PASSWORD_BREACH_CHECK = "0";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await password_breach_error(`breach-delta-${Date.now()}`)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
