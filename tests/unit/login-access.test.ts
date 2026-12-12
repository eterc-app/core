import { describe, expect, test } from "vitest";
import {
  DEFAULT_LOGIN_ACCESS,
  login_access_state,
  normalize_login_access,
} from "@/modules/login/login-access";

const feasible = {
  email_configured: true,
  public_origin: true,
};

describe("login access normalization", () => {
  test("defaults are fully off", () => {
    expect(DEFAULT_LOGIN_ACCESS.sign_up.enabled).toBe(false);
    expect(DEFAULT_LOGIN_ACCESS.password_reset.enabled).toBe(false);
    expect(normalize_login_access(undefined)).toEqual(DEFAULT_LOGIN_ACCESS);
  });

  test("unknown values fall back to the safe defaults", () => {
    const access = normalize_login_access({
      sign_up: {
        enabled: true,
        mode: "everyone",
        default_role: "Admin <script>",
        allowed_domains: ["Example.COM", "*.bad", "ok.example.org", "ok.example.org"],
      },
      password_reset: { enabled: "yes" },
    });

    expect(access.sign_up.mode).toBe("open");
    expect(access.sign_up.default_role).toBe("member");
    expect(access.sign_up.allowed_domains).toEqual(["example.com", "ok.example.org"]);
    expect(access.password_reset.enabled).toBe(false);
  });

  test("open mode always verifies and does not require approval", () => {
    const access = normalize_login_access({
      sign_up: { enabled: true, mode: "open", require_verification: false },
    });
    expect(access.sign_up.require_verification).toBe(true);
    expect(access.sign_up.require_approval).toBe(false);
  });
});

describe("login access effective state", () => {
  test("stays off even when the file enables both", () => {
    const settings = normalize_login_access({
      sign_up: { enabled: true },
      password_reset: { enabled: true },
    });

    expect(login_access_state({ settings, ...feasible, env: {} })).toEqual({
      sign_up: true,
      password_reset: true,
    });
  });

  test("requires email and a public origin", () => {
    const settings = normalize_login_access({
      sign_up: { enabled: true },
      password_reset: { enabled: true },
    });

    expect(
      login_access_state({
        settings,
        email_configured: false,
        public_origin: true,
        env: {},
      })
    ).toEqual({ sign_up: false, password_reset: false });

    expect(
      login_access_state({
        settings,
        email_configured: true,
        public_origin: false,
        env: {},
      })
    ).toEqual({ sign_up: false, password_reset: false });
  });

  test("both modes are effective when enabled", () => {
    for (const mode of ["open", "request"] as const) {
      const settings = normalize_login_access({
        sign_up: { enabled: true, mode },
      });
      expect(settings.sign_up.require_approval).toBe(mode === "request");
      expect(login_access_state({ settings, ...feasible, env: {} }).sign_up).toBe(
        true
      );
    }
  });

  test("the environment can veto but not enable", () => {
    const disabled = normalize_login_access({});
    expect(
      login_access_state({
        settings: disabled,
        ...feasible,
        env: { ET_SIGNUP_ENABLED: "1", ET_PASSWORD_RESET_ENABLED: "1" },
      })
    ).toEqual({ sign_up: false, password_reset: false });

    const enabled = normalize_login_access({
      sign_up: { enabled: true },
      password_reset: { enabled: true },
    });

    expect(
      login_access_state({
        settings: enabled,
        ...feasible,
        env: { ET_SIGNUP_ENABLED: "0", ET_PASSWORD_RESET_ENABLED: "false" },
      })
    ).toEqual({ sign_up: false, password_reset: false });
  });
});
