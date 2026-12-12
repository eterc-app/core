import type {
  LoginAccessSettings,
  LoginAccessState,
  LoginSignupMode,
  LoginSignupSettings,
} from "./login-types";

/**
 * Self-service access defaults.
 *
 * Everything is off. A clean starter has no registration surface and no
 * password-recovery surface until an operator opts in.
 */
export const DEFAULT_LOGIN_ACCESS: LoginAccessSettings = {
  sign_up: {
    enabled: false,
    mode: "open",
    require_verification: true,
    require_approval: false,
    allowed_domains: [],
    default_role: "member",
  },
  password_reset: { enabled: false },
};

const SIGNUP_MODES: LoginSignupMode[] = ["request", "open"];
const MAX_ALLOWED_DOMAINS = 32;
const DOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const ROLE_SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;

function is_record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function domains(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const domain = entry.trim().toLowerCase();
    if (!domain || domain.length > 190 || !DOMAIN_PATTERN.test(domain)) continue;
    seen.add(domain);
    if (seen.size >= MAX_ALLOWED_DOMAINS) break;
  }
  return [...seen];
}

function role_slug(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_LOGIN_ACCESS.sign_up.default_role;
  const slug = value.trim().toLowerCase();
  return ROLE_SLUG_PATTERN.test(slug)
    ? slug
    : DEFAULT_LOGIN_ACCESS.sign_up.default_role;
}

function normalize_signup(value: unknown): LoginSignupSettings {
  const record = is_record(value) ? value : {};
  const mode = SIGNUP_MODES.includes(record.mode as LoginSignupMode)
    ? (record.mode as LoginSignupMode)
    : DEFAULT_LOGIN_ACCESS.sign_up.mode;

  return {
    enabled: bool(record.enabled, false),
    mode,
    // Verification is mandatory for open registration, and approval is
    // mandatory for request mode. An operator can only raise the other flag.
    require_verification: mode === "open" || bool(record.require_verification, true),
    require_approval: mode === "request" || bool(record.require_approval, false),
    allowed_domains: domains(record.allowed_domains),
    default_role: role_slug(record.default_role),
  };
}

export function normalize_login_access(value: unknown): LoginAccessSettings {
  const record = is_record(value) ? value : {};
  const password_reset = is_record(record.password_reset) ? record.password_reset : {};

  return {
    sign_up: normalize_signup(record.sign_up),
    password_reset: {
      enabled: bool(password_reset.enabled, false),
    },
  };
}

function env_false(value: string | undefined): boolean {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "0" || normalized === "false" || normalized === "off";
}

export interface LoginAccessInput {
  settings: LoginAccessSettings;
  /** True when a transactional email provider is configured. */
  email_configured: boolean;
  /** True when an absolute public origin is configured. */
  public_origin: boolean;
  env?: Record<string, string | undefined>;
}

/**
 * Effective state: the file must enable it, the environment must not veto it,
 * and the deployment must be able to complete the flow.
 *
 * Sign-up always requires email and a public origin because request-mode
 * approval still sends a set-password link, and open mode must verify the
 * address. Reset email cannot be produced without both either.
 */
export function login_access_state(input: LoginAccessInput): LoginAccessState {
  const env = input.env ?? {};
  const feasible = input.email_configured && input.public_origin;

  return {
    sign_up:
      feasible &&
      input.settings.sign_up.enabled &&
      !env_false(env.ET_SIGNUP_ENABLED),
    password_reset:
      feasible &&
      input.settings.password_reset.enabled &&
      !env_false(env.ET_PASSWORD_RESET_ENABLED),
  };
}
