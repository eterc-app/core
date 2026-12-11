export interface SiteWidgetStyle {
  padding?: string;
  paddingTablet?: string;
  paddingMobile?: string;
  margin?: string;
  background?: string;
  color?: string;
  fontSize?: string;
  fontSizeTablet?: string;
  fontSizeMobile?: string;
  fontWeight?: string;
  lineHeight?: string;
  letterSpacing?: string;
  textAlign?: "left" | "center" | "right";
  border?: string;
  borderRadius?: string;
  boxShadow?: string;
  maxWidth?: string;
  opacity?: number;
  hideOn?: string;
  customClass?: string;
  customCss?: string;
}

const LENGTH_VALUE =
  String.raw`(\d+(\.\d+)?(px|rem|em|%|vw|vh|ch|fr)|0|auto|var\(--[a-z0-9-]+\)|clamp\([^)]*\))`;
const LENGTH_RE = new RegExp(`^${LENGTH_VALUE}(\\s+${LENGTH_VALUE}){0,3}$`, "i");
const COLOR_RE =
  /^(#[0-9a-f]{3,8}|rgb(a)?\([^)]*\)|hsl(a)?\([^)]*\)|color-mix\([^)]*\)|var\(--[a-z0-9-]+\)|[a-z]+)$/i;
const SHADOW_RE = /^(none|0|(\d+(\.\d+)?(px|rem|em)\s+){1,4}(#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|var\(--[a-z0-9-]+\)))$/i;

export function safe_css_value(value: unknown, kind: "length" | "color" | "shadow" | "text" = "text"): string {
  if (value === null || value === undefined) return "";
  const text = String(value).trim();
  if (!text || text.length > 300) return "";
  if (/[<>;{}"'\\]/.test(text)) return "";
  if (/javascript\s*:|expression\s*\(|@import|url\s*\(/i.test(text)) return "";
  if (kind === "length") return LENGTH_RE.test(text) ? text : "";
  if (kind === "color") return COLOR_RE.test(text) ? text : "";
  if (kind === "shadow") return SHADOW_RE.test(text) ? text : "";
  return text;
}

export function safe_class_name(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .split(/\s+/)
    .filter((entry) => /^[a-zA-Z0-9_-]+$/.test(entry))
    .join(" ")
    .slice(0, 300);
}

export function sanitize_site_html(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/data\s*:\s*text\/html/gi, "")
    .slice(0, 200_000);
}

function escape_selector(value: string): string {
  return value.replace(/["\\]/g, "");
}

function declarations(style: SiteWidgetStyle, breakpoint: "desktop" | "tablet" | "mobile"): string[] {
  const out: string[] = [];
  const push = (property: string, value: unknown, kind: "length" | "color" | "shadow" | "text") => {
    const safe = safe_css_value(value, kind);
    if (safe) out.push(`${property}:${safe}`);
  };
  const padding =
    breakpoint === "desktop"
      ? style.padding
      : breakpoint === "tablet"
        ? style.paddingTablet
        : style.paddingMobile;
  push("padding", padding, "length");
  if (breakpoint === "desktop") push("margin", style.margin, "length");
  push("background", style.background, "color");
  push("color", style.color, "color");
  const fontSize =
    breakpoint === "desktop"
      ? style.fontSize
      : breakpoint === "tablet"
        ? style.fontSizeTablet
        : style.fontSizeMobile;
  push("font-size", fontSize, "length");
  if (breakpoint === "desktop") {
    push("font-weight", style.fontWeight, "text");
    push("line-height", style.lineHeight, "length");
    push("letter-spacing", style.letterSpacing, "length");
    push("text-align", style.textAlign, "text");
    push("border", style.border, "text");
    push("border-radius", style.borderRadius, "length");
    push("box-shadow", style.boxShadow, "shadow");
    push("max-width", style.maxWidth, "length");
    if (typeof style.opacity === "number" && Number.isFinite(style.opacity)) {
      out.push(`opacity:${Math.max(0, Math.min(1, style.opacity))}`);
    }
  }
  return out;
}

export function style_to_css(id: string | undefined, style?: SiteWidgetStyle): string {
  if (!id || !style) return "";
  const selector = `[data-site-widget="${escape_selector(id)}"]`;
  const desktop = declarations(style, "desktop");
  const tablet = declarations(style, "tablet");
  const mobile = declarations(style, "mobile");
  const hide = new Set(
    String(style.hideOn ?? "")
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean)
  );
  let css = desktop.length > 0 ? `${selector}{${desktop.join(";")}}` : "";
  if (tablet.length > 0) {
    css += `@media (max-width: 900px){${selector}{${tablet.join(";")}}}`;
  }
  if (mobile.length > 0) {
    css += `@media (max-width: 640px){${selector}{${mobile.join(";")}}}`;
  }
  if (hide.has("desktop")) {
    css += `@media (min-width: 901px){${selector}{display:none}}`;
  }
  if (hide.has("tablet")) {
    css += `@media (min-width: 641px) and (max-width: 900px){${selector}{display:none}}`;
  }
  if (hide.has("mobile")) {
    css += `@media (max-width: 640px){${selector}{display:none}}`;
  }
  if (style.customCss) {
    const scoped = String(style.customCss)
      .replace(/<\/style/gi, "")
      .replace(/@import[^;]*;?/gi, "")
      .replace(/expression\s*\(/gi, "")
      .replace(/javascript\s*:/gi, "")
      .replace(/(^|\})\s*([^{}]+)\s*\{/g, (_match, close: string, selectors: string) => {
        const mapped = selectors
          .split(",")
          .map((entry) => `${selector} ${entry.trim()}`)
          .join(",");
        return `${close}${mapped}{`;
      })
      .slice(0, 10_000);
    css += scoped;
  }
  return css;
}

export function widget_class(style?: SiteWidgetStyle): string {
  return ["eterc-widget", safe_class_name(style?.customClass)].filter(Boolean).join(" ");
}

export function align_style(value: unknown): "left" | "center" | "right" {
  return value === "center" || value === "right" ? value : "left";
}

export function text(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

export function number(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function list_items(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? (value.filter(
        (entry) => Boolean(entry) && typeof entry === "object"
      ) as Array<Record<string, unknown>>)
    : [];
}

export function is_safe_href(value: unknown): string {
  const href = text(value, "").trim();
  if (!href) return "";
  if (/^(https?:\/\/|mailto:|\/|#)/i.test(href) && !/javascript\s*:/i.test(href)) {
    return href;
  }
  return "";
}
