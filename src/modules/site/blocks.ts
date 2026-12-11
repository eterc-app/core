/**
 * Block schema for the website builder.
 *
 * This module is shared by the public site renderer, the admin editor, and the
 * server-side persistence layer. It deliberately has no server-only imports so
 * the same definitions validate blocks on the server and drive the editor UI.
 */

export const SITE_BLOCK_TYPES = [
  "hero",
  "heading",
  "text",
  "image",
  "button",
  "columns",
  "spacer",
  "html",
  "collection_list",
  "form",
] as const;

export type SiteBlockType = (typeof SITE_BLOCK_TYPES)[number];

export interface SiteBlock {
  id: string;
  type: SiteBlockType;
  props: Record<string, unknown>;
}

export interface SiteBlockFieldOption {
  value: string;
  label: string;
}

export type SiteBlockFieldType =
  | "text"
  | "textarea"
  | "number"
  | "url"
  | "image"
  | "select"
  | "collection"
  | "boolean"
  | "repeater";

export interface SiteBlockField {
  key: string;
  label: string;
  type: SiteBlockFieldType;
  rows?: number;
  min?: number;
  max?: number;
  step?: number;
  options?: SiteBlockFieldOption[];
  itemFields?: SiteBlockField[];
  itemLabel?: string;
}

export interface SiteBlockDefinition {
  type: SiteBlockType;
  label: string;
  fields: SiteBlockField[];
  defaults: Record<string, unknown>;
}

const HEADING_LEVELS: SiteBlockFieldOption[] = [1, 2, 3, 4, 5, 6].map(
  (level) => ({ value: String(level), label: `H${level}` })
);

export const SITE_BLOCK_DEFINITIONS: Record<SiteBlockType, SiteBlockDefinition> = {
  hero: {
    type: "hero",
    label: "Hero",
    fields: [
      { key: "eyebrow", label: "Eyebrow", type: "text" },
      { key: "heading", label: "Heading", type: "text" },
      { key: "subheading", label: "Subheading", type: "textarea", rows: 3 },
      { key: "image", label: "Image", type: "image" },
      { key: "image_alt", label: "Image alt", type: "text" },
      { key: "cta_label", label: "Button label", type: "text" },
      { key: "cta_href", label: "Button link", type: "url" },
    ],
    defaults: {
      eyebrow: "Welcome",
      heading: "A site built from blocks",
      subheading: "Edit this page in the website builder.",
      image: "",
      image_alt: "",
      cta_label: "Get started",
      cta_href: "/site",
    },
  },
  heading: {
    type: "heading",
    label: "Heading",
    fields: [
      { key: "text", label: "Text", type: "text" },
      { key: "level", label: "Level", type: "select", options: HEADING_LEVELS },
    ],
    defaults: { text: "Section heading", level: "2" },
  },
  text: {
    type: "text",
    label: "Text",
    fields: [{ key: "text", label: "Text", type: "textarea", rows: 5 }],
    defaults: { text: "Write your content here." },
  },
  image: {
    type: "image",
    label: "Image",
    fields: [
      { key: "src", label: "Image", type: "image" },
      { key: "alt", label: "Alt text", type: "text" },
      { key: "caption", label: "Caption", type: "text" },
    ],
    defaults: { src: "", alt: "", caption: "" },
  },
  button: {
    type: "button",
    label: "Button",
    fields: [
      { key: "label", label: "Label", type: "text" },
      { key: "href", label: "Link", type: "url" },
    ],
    defaults: { label: "Learn more", href: "/" },
  },
  columns: {
    type: "columns",
    label: "Columns",
    fields: [
      {
        key: "items",
        label: "Columns",
        type: "repeater",
        itemLabel: "Column",
        itemFields: [
          { key: "title", label: "Title", type: "text" },
          { key: "text", label: "Text", type: "textarea", rows: 3 },
        ],
      },
    ],
    defaults: {
      items: [
        { title: "First column", text: "Describe the first feature." },
        { title: "Second column", text: "Describe the second feature." },
      ],
    },
  },
  spacer: {
    type: "spacer",
    label: "Spacer",
    fields: [
      { key: "height", label: "Height", type: "number", min: 4, max: 240, step: 4 },
    ],
    defaults: { height: 32 },
  },
  html: {
    type: "html",
    label: "HTML",
    fields: [{ key: "html", label: "HTML", type: "textarea", rows: 8 }],
    defaults: { html: "<p>Custom HTML</p>" },
  },
  collection_list: {
    type: "collection_list",
    label: "Collection",
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "collection", label: "Collection", type: "collection" },
    ],
    defaults: { title: "Collection", collection: "" },
  },
  form: {
    type: "form",
    label: "Form",
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "token", label: "Token", type: "text" },
    ],
    defaults: { title: "Form", token: "" },
  },
};

export const SITE_BLOCK_ORDER: SiteBlockType[] = SITE_BLOCK_TYPES.map((type) => type);

export function is_object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function site_block_id(): string {
  const web_crypto = globalThis.crypto;
  if (web_crypto && typeof web_crypto.randomUUID === "function") {
    return web_crypto.randomUUID();
  }
  return `block_${Math.random().toString(36).slice(2, 10)}`;
}

function clamp_number(value: number, field: SiteBlockField): number {
  const min = field.min ?? -Infinity;
  const max = field.max ?? Infinity;
  return Math.min(max, Math.max(min, value));
}

function normalize_field_value(field: SiteBlockField, value: unknown): unknown {
  switch (field.type) {
    case "number": {
      const parsed = Number(value);
      return clamp_number(Number.isFinite(parsed) ? parsed : 0, field);
    }
    case "boolean":
      return value === true;
    case "select": {
      const allowed = field.options?.map((option) => option.value) ?? [];
      const current = value === null || value === undefined ? "" : String(value);
      if (allowed.includes(current)) return current;
      return allowed[0] ?? "";
    }
    case "repeater": {
      if (!Array.isArray(value)) return [];
      const fields = field.itemFields ?? [];
      return value.filter(is_object).map((item) => {
        const normalized: Record<string, unknown> = {};
        for (const itemField of fields) {
          normalized[itemField.key] = normalize_field_value(
            itemField,
            item[itemField.key]
          );
        }
        return normalized;
      });
    }
    default:
      if (value === null || value === undefined) return "";
      return typeof value === "string" ? value : String(value);
  }
}

export function normalize_site_block_props(
  type: SiteBlockType,
  props: unknown
): Record<string, unknown> {
  const definition = SITE_BLOCK_DEFINITIONS[type];
  const source = is_object(props) ? props : {};
  const normalized: Record<string, unknown> = { ...source };
  for (const field of definition.fields) {
    normalized[field.key] = normalize_field_value(
      field,
      source[field.key] ?? definition.defaults[field.key]
    );
  }
  return normalized;
}

export function normalize_site_block(
  entry: unknown,
  index = 0
): SiteBlock | null {
  if (!is_object(entry)) return null;
  const raw_type = String(entry.type ?? "");
  const type = (SITE_BLOCK_TYPES as readonly string[]).includes(raw_type)
    ? (raw_type as SiteBlockType)
    : "text";
  const id =
    typeof entry.id === "string" && entry.id.trim()
      ? entry.id
      : `block_${index + 1}_${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    type,
    props: normalize_site_block_props(type, entry.props),
  };
}

export function normalize_site_blocks(value: unknown): SiteBlock[] {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((entry, index) => normalize_site_block(entry, index))
    .filter((entry): entry is SiteBlock => entry !== null);
}

export function create_site_block(type: SiteBlockType): SiteBlock {
  const definition = SITE_BLOCK_DEFINITIONS[type];
  return {
    id: site_block_id(),
    type,
    props: normalize_site_block_props(type, definition.defaults),
  };
}

export function clone_site_block(block: SiteBlock): SiteBlock {
  return {
    id: site_block_id(),
    type: block.type,
    props: structuredClone(block.props),
  };
}

export function site_block_summary(block: SiteBlock): string {
  const props = block.props ?? {};
  const text = (value: unknown, fallback = "") =>
    typeof value === "string" ? value : fallback;
  switch (block.type) {
    case "hero":
      return text(props.heading, "Hero");
    case "heading":
    case "text":
      return text(props.text, block.type);
    case "button":
      return text(props.label, "Button");
    case "image":
      return text(props.alt || props.caption || props.src, "Image");
    case "columns": {
      const items = Array.isArray(props.items) ? props.items.length : 0;
      return `${items} ${items === 1 ? "column" : "columns"}`;
    }
    case "spacer":
      return `${Number(props.height) || 32}px`;
    case "html":
      return "HTML";
    case "collection_list":
      return text(props.collection || props.title, "Collection");
    case "form":
      return text(props.title, "Form");
    default:
      return block.type;
  }
}

export function site_theme_css(theme: {
  primary: string;
  accent: string;
  background: string;
  text: string;
  font: string;
  radius: number;
}): string {
  return `:root{--site-primary:${theme.primary};--site-accent:${theme.accent};--site-bg:${theme.background};--site-text:${theme.text};--site-font:${theme.font};--site-radius:${theme.radius}px;}`;
}
