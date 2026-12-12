export type LoginBackgroundType = "solid" | "gradient" | "image";
export type LoginProviderId = "github" | "google";
export type LoginSignupMode = "request" | "open";

export interface LoginBrandSettings {
  name: string;
  subtitle: string;
  logo: string;
}

export interface LoginGradientSettings {
  from: string;
  to: string;
  angle: number;
}

export interface LoginOverlaySettings {
  color: string;
  opacity: number;
}

export interface LoginBackgroundSettings {
  type: LoginBackgroundType;
  color: string;
  gradient: LoginGradientSettings;
  image: string;
  overlay: LoginOverlaySettings;
}

export interface LoginProviderSettings {
  enabled: boolean;
  client_id: string;
}

export interface LoginSocialSettings {
  /** Match a verified provider email to an existing account. */
  link_by_email: boolean;
  github: LoginProviderSettings;
  google: LoginProviderSettings;
}

/** Optional self-service capabilities. Both default off. */
export interface LoginSignupSettings {
  enabled: boolean;
  /** `request` files an admin-approved request; `open` creates a Member account. */
  mode: LoginSignupMode;
  require_verification: boolean;
  require_approval: boolean;
  allowed_domains: string[];
  /** Role slug for `open` mode. Never a system or admin role. */
  default_role: string;
}

export interface LoginAccessSettings {
  sign_up: LoginSignupSettings;
  password_reset: { enabled: boolean };
}

/** Effective state after env overrides and prerequisites; safe to show. */
export interface LoginAccessState {
  sign_up: boolean;
  password_reset: boolean;
}

/** Shape persisted in data/settings/login.json. Secrets live elsewhere. */
export interface LoginSettingsFile {
  version: 2;
  brand: LoginBrandSettings;
  background: LoginBackgroundSettings;
  social: LoginSocialSettings;
  access: LoginAccessSettings;
  updated_at: number | null;
}

export interface LoginProviderRuntimeSettings extends LoginProviderSettings {
  client_secret: string;
}

export interface LoginRuntimeSettings {
  version: 2;
  brand: LoginBrandSettings;
  background: LoginBackgroundSettings;
  social: {
    link_by_email: boolean;
    github: LoginProviderRuntimeSettings;
    google: LoginProviderRuntimeSettings;
  };
  access: LoginAccessSettings;
  updated_at: number | null;
}

export interface LoginPublicProvider {
  id: LoginProviderId;
  label: string;
}

/** Safe to pass to the login view; never contains client secrets. */
export interface LoginPublicSettings {
  brand: LoginBrandSettings;
  background: LoginBackgroundSettings;
  providers: LoginPublicProvider[];
  access: LoginAccessState;
}
