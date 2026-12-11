/**
 * Canonical app-level settings. Currency, locale and timezone live on the app,
 * not on every widget, so renaming an app or changing market updates the whole
 * shell. Profiles stay nested under `profile` and are resolved by the runtime.
 */

export interface AppRuntimeSettings {
  currency: string;
  locale: string;
  timezone: string;
  country: string;
  profile: Record<string, unknown>;
}

export const DEFAULT_APP_SETTINGS: AppRuntimeSettings = {
  currency: "USD",
  locale: "en-US",
  timezone: "UTC",
  country: "",
  profile: {},
};

export interface AppSettingsIssue {
  path: string;
  message: string;
}

function is_object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function normalize_currency(value: unknown): string {
  const currency = text(value).toUpperCase();
  return /^[A-Z]{3}$/.test(currency) ? currency : "";
}

export function normalize_locale(value: unknown): string {
  const locale = text(value);
  if (!locale) return "";
  try {
    return Intl.getCanonicalLocales(locale)[0] ?? "";
  } catch {
    return "";
  }
}

export function normalize_timezone(value: unknown): string {
  const timezone = text(value);
  if (!timezone) return "";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return timezone;
  } catch {
    return "";
  }
}

export function normalize_country(value: unknown): string {
  const country = text(value).toUpperCase();
  return /^[A-Z]{2}$/.test(country) ? country : "";
}

export function resolve_app_settings(value: unknown): AppRuntimeSettings {
  const settings = is_object(value) ? value : {};
  return {
    currency:
      normalize_currency(settings.currency) ||
      DEFAULT_APP_SETTINGS.currency,
    locale: normalize_locale(settings.locale) || DEFAULT_APP_SETTINGS.locale,
    timezone:
      normalize_timezone(settings.timezone) ||
      DEFAULT_APP_SETTINGS.timezone,
    country: normalize_country(settings.country),
    profile: is_object(settings.profile) ? settings.profile : {},
  };
}

export function validate_app_settings(value: unknown): {
  valid: boolean;
  issues: AppSettingsIssue[];
} {
  const settings = is_object(value) ? value : {};
  const issues: AppSettingsIssue[] = [];
  const present = (key: string) =>
    settings[key] !== undefined && String(settings[key]).trim() !== "";
  if (present("currency") && !normalize_currency(settings.currency)) {
    issues.push({
      path: "currency",
      message: "Currency must be a three-letter ISO code such as USD or GHS.",
    });
  }
  if (present("locale") && !normalize_locale(settings.locale)) {
    issues.push({
      path: "locale",
      message: "Locale must be a valid language tag such as en-US or fr-FR.",
    });
  }
  if (present("timezone") && !normalize_timezone(settings.timezone)) {
    issues.push({
      path: "timezone",
      message: "Timezone must be a valid IANA name such as UTC or Africa/Accra.",
    });
  }
  if (present("country") && !normalize_country(settings.country)) {
    issues.push({
      path: "country",
      message: "Country must be a two-letter code such as GH or US.",
    });
  }
  if (settings.profile !== undefined && !is_object(settings.profile)) {
    issues.push({
      path: "profile",
      message: "Profile must be an object.",
    });
  }
  return { valid: issues.length === 0, issues };
}
