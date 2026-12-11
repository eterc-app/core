import type { SiteSettings, SiteTheme } from "../site-store";
import { MAX_GLOBAL_CSS_BYTES } from "./data";

export const DEFAULT_PUCK_THEME: SiteTheme = {
  primary: "#111827",
  accent: "#2563eb",
  background: "#ffffff",
  text: "#111827",
  font: "ui-sans-serif, system-ui, sans-serif",
  radius: 14,
  container: "1120px",
  spacing: "1rem",
  fontScale: 1,
  headingFont: "",
  bodyFont: "",
  buttonRadius: 10,
  globalCss: "",
};

function safe_color(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (/^(#[0-9a-f]{3,8}|rgb(a)?\([^)]*\)|hsl(a)?\([^)]*\)|var\(--[a-z0-9-]+\)|[a-z]+)$/i.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function safe_length(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (/^(\d+(\.\d+)?(px|rem|em|%|vw|vh|ch)|var\(--[a-z0-9-]+\)|clamp\([^)]*\))$/i.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function safe_font(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed || /[<>"';{}]/.test(trimmed)) return fallback;
  return trimmed.slice(0, 300);
}

export function merge_theme(settings: SiteSettings): SiteTheme {
  const theme = settings.theme ?? DEFAULT_PUCK_THEME;
  return {
    primary: safe_color(theme.primary, DEFAULT_PUCK_THEME.primary),
    accent: safe_color(theme.accent, DEFAULT_PUCK_THEME.accent),
    background: safe_color(theme.background, DEFAULT_PUCK_THEME.background),
    text: safe_color(theme.text, DEFAULT_PUCK_THEME.text),
    font: safe_font(theme.font, DEFAULT_PUCK_THEME.font),
    radius: Math.max(0, Math.min(40, Number(theme.radius) || DEFAULT_PUCK_THEME.radius)),
    container: safe_length(theme.container, DEFAULT_PUCK_THEME.container ?? "1120px"),
    spacing: safe_length(theme.spacing, DEFAULT_PUCK_THEME.spacing ?? "1rem"),
    fontScale: Math.max(0.75, Math.min(1.5, Number(theme.fontScale) || 1)),
    headingFont: safe_font(theme.headingFont, ""),
    bodyFont: safe_font(theme.bodyFont, ""),
    buttonRadius: Math.max(
      0,
      Math.min(40, Number(theme.buttonRadius) || DEFAULT_PUCK_THEME.buttonRadius || 10)
    ),
    globalCss: sanitize_global_css(theme.globalCss),
  };
}

export function sanitize_global_css(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/<\/style/gi, "")
    .replace(/<script/gi, "")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/url\s*\(\s*["']?\s*javascript/gi, "")
    .slice(0, MAX_GLOBAL_CSS_BYTES);
}

export function theme_to_css_vars(theme: SiteTheme): string {
  const resolved = { ...DEFAULT_PUCK_THEME, ...theme };
  return `:root{--site-primary:${resolved.primary};--site-accent:${resolved.accent};--site-bg:${resolved.background};--site-text:${resolved.text};--site-font:${resolved.font};--site-radius:${resolved.radius}px;--site-container:${resolved.container};--site-space:${resolved.spacing};--site-font-scale:${resolved.fontScale};--site-heading-font:${resolved.headingFont || resolved.font};--site-body-font:${resolved.bodyFont || resolved.font};--site-button-radius:${resolved.buttonRadius}px;}`;
}

export function theme_to_puck_root_props(theme: SiteTheme): Record<string, unknown> {
  return {
    theme: "default",
    primary: theme.primary,
    accent: theme.accent,
    background: theme.background,
    text: theme.text,
    font: theme.font,
  };
}
