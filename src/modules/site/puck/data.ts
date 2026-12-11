import type {
  ComponentData,
  Data as PuckData,
} from "@puckeditor/core";
import {
  normalize_site_blocks,
  type SiteBlock,
} from "../blocks";

/** Every component the builder knows about. Keep in sync with components/index.ts. */
export const PUCK_COMPONENT_TYPES = [
  "Section",
  "Columns",
  "Grid",
  "Spacer",
  "Divider",
  "Hero",
  "Heading",
  "RichText",
  "Image",
  "Button",
  "Icon",
  "List",
  "Quote",
  "Html",
  "Gallery",
  "Video",
  "IconBox",
  "CTA",
  "FeatureGrid",
  "Stats",
  "Testimonial",
  "FAQ",
  "Tabs",
  "Pricing",
  "Team",
  "LogoCloud",
  "CollectionList",
  "CollectionDetail",
  "PostList",
  "SearchForm",
  "Breadcrumbs",
  "Form",
  "Newsletter",
  "Header",
  "Footer",
] as const;

export type PuckComponentType = (typeof PUCK_COMPONENT_TYPES)[number];

const KNOWN_COMPONENTS = new Set<string>(PUCK_COMPONENT_TYPES);

export const DYNAMIC_COMPONENTS = new Set<string>([
  "CollectionList",
  "CollectionDetail",
  "PostList",
  "SearchForm",
  "Breadcrumbs",
]);

export interface LegacySiteDocument {
  version: 1;
  engine: "blocks";
  blocks: SiteBlock[];
}

export interface PuckSiteDocument {
  version: 2;
  engine: "puck";
  data: PuckData;
}

export type SiteDocument = LegacySiteDocument | PuckSiteDocument;

export interface SiteRuntimeData {
  records?: Array<Record<string, unknown>>;
  record?: Record<string, unknown> | null;
  displayField?: string;
  locale?: string;
  path?: string;
  preview?: boolean;
}

export const MAX_DOCUMENT_BYTES = 2_000_000;
export const MAX_CUSTOM_CSS_BYTES = 10_000;
export const MAX_GLOBAL_CSS_BYTES = 50_000;
export const MAX_REPEATER_ITEMS = 200;

function is_object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function new_site_id(prefix = "site"): string {
  const web_crypto = globalThis.crypto;
  if (web_crypto && typeof web_crypto.randomUUID === "function") {
    return `${prefix}-${web_crypto.randomUUID()}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 12)}`;
}

function safe_bytes(value: unknown): number {
  try {
    return JSON.stringify(value)?.length ?? 0;
  } catch {
    return MAX_DOCUMENT_BYTES + 1;
  }
}

function looks_like_component(value: unknown): value is ComponentData {
  return is_object(value) && typeof value.type === "string" && is_object(value.props);
}

function normalize_component(value: unknown): ComponentData | null {
  if (!looks_like_component(value)) return null;
  const props: Record<string, unknown> = { ...(value.props as Record<string, unknown>) };
  for (const [key, child] of Object.entries(props)) {
    if (Array.isArray(child) && child.some(looks_like_component)) {
      props[key] = child
        .map((entry) => normalize_component(entry))
        .filter((entry): entry is ComponentData => entry !== null);
    }
  }
  if (typeof props.id !== "string" || !props.id.trim()) {
    props.id = new_site_id(value.type.toLowerCase());
  }
  return {
    ...(value as ComponentData),
    type: value.type,
    props: props as ComponentData["props"],
  };
}

function normalize_content(value: unknown): ComponentData[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => normalize_component(entry))
    .filter((entry): entry is ComponentData => entry !== null)
    .slice(0, MAX_REPEATER_ITEMS);
}

export function normalize_puck_data(value: unknown): PuckData {
  const source = is_object(value) ? value : {};
  const root = is_object(source.root)
    ? {
        ...source.root,
        props: is_object(source.root.props) ? source.root.props : {},
      }
    : { props: {} };
  const zones = is_object(source.zones)
    ? Object.fromEntries(
        Object.entries(source.zones).map(([key, content]) => [
          key,
          normalize_content(content),
        ])
      )
    : {};
  return {
    root: root as PuckData["root"],
    content: normalize_content(source.content),
    ...(Object.keys(zones).length > 0 ? { zones } : {}),
  };
}

export function is_puck_document(value: unknown): boolean {
  if (!is_object(value)) return false;
  if (value.engine === "puck") return is_object(value.data);
  if (value.version === 2 && is_object(value.data)) return true;
  return Array.isArray(value.content) && is_object(value.root);
}

export function normalize_site_document(value: unknown): SiteDocument {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      parsed = null;
    }
  }
  if (Array.isArray(parsed)) {
    return {
      version: 1,
      engine: "blocks",
      blocks: normalize_site_blocks(parsed),
    };
  }
  if (is_object(parsed)) {
    if (parsed.engine === "puck" || (parsed.version === 2 && parsed.data)) {
      return {
        version: 2,
        engine: "puck",
        data: normalize_puck_data(parsed.data),
      };
    }
    if (parsed.engine === "blocks" && Array.isArray(parsed.blocks)) {
      return {
        version: 1,
        engine: "blocks",
        blocks: normalize_site_blocks(parsed.blocks),
      };
    }
    if (Array.isArray(parsed.blocks)) {
      return {
        version: 1,
        engine: "blocks",
        blocks: normalize_site_blocks(parsed.blocks),
      };
    }
    if (Array.isArray(parsed.content) && is_object(parsed.root)) {
      return {
        version: 2,
        engine: "puck",
        data: normalize_puck_data(parsed),
      };
    }
  }
  return { version: 1, engine: "blocks", blocks: [] };
}

export function serialize_site_document(document: SiteDocument): unknown {
  if (document.engine === "blocks") return document.blocks;
  return { version: 2, engine: "puck", data: document.data };
}

function escape_html(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function text_prop(props: Record<string, unknown>, key: string, fallback = ""): string {
  const value = props[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}

function legacy_component(block: SiteBlock): ComponentData | null {
  const props = block.props ?? {};
  const id = new_site_id(block.type);
  switch (block.type) {
    case "hero":
      return {
        type: "Hero",
        props: {
          id,
          eyebrow: text_prop(props, "eyebrow"),
          heading: text_prop(props, "heading", "A site built from blocks"),
          subheading: text_prop(props, "subheading"),
          image: text_prop(props, "image"),
          imageAlt: text_prop(props, "image_alt"),
          ctaLabel: text_prop(props, "cta_label"),
          ctaHref: text_prop(props, "cta_href", "/"),
        } as never,
      };
    case "heading":
      return {
        type: "Heading",
        props: {
          id,
          text: text_prop(props, "text", "Heading"),
          level: Number(props.level) || 2,
        } as never,
      };
    case "text":
      return {
        type: "RichText",
        props: {
          id,
          html: `<p>${escape_html(text_prop(props, "text"))}</p>`,
        } as never,
      };
    case "image":
      return {
        type: "Image",
        props: {
          id,
          src: text_prop(props, "src"),
          alt: text_prop(props, "alt"),
          caption: text_prop(props, "caption"),
        } as never,
      };
    case "button":
      return {
        type: "Button",
        props: {
          id,
          label: text_prop(props, "label", "Learn more"),
          href: text_prop(props, "href", "/"),
        } as never,
      };
    case "columns": {
      const items = Array.isArray(props.items) ? props.items : [];
      return {
        type: "FeatureGrid",
        props: {
          id,
          items: items
            .filter(is_object)
            .map((item) => ({
              title: text_prop(item, "title"),
              text: text_prop(item, "text"),
              icon: "",
            }))
            .slice(0, MAX_REPEATER_ITEMS),
        } as never,
      };
    }
    case "spacer":
      return {
        type: "Spacer",
        props: {
          id,
          height: Math.max(4, Math.min(240, Number(props.height) || 32)),
        } as never,
      };
    case "html":
      return {
        type: "Html",
        props: { id, html: text_prop(props, "html") } as never,
      };
    case "collection_list":
      return {
        type: "CollectionList",
        props: {
          id,
          title: text_prop(props, "title", "Collection"),
          collection: text_prop(props, "collection"),
        } as never,
      };
    case "form":
      return {
        type: "Form",
        props: {
          id,
          title: text_prop(props, "title", "Form"),
          token: text_prop(props, "token"),
        } as never,
      };
    default:
      return null;
  }
}

export function legacy_blocks_to_puck(blocks: SiteBlock[]): PuckSiteDocument {
  const content = blocks
    .map((block) => legacy_component(block))
    .filter((entry): entry is ComponentData => entry !== null);
  return {
    version: 2,
    engine: "puck",
    data: {
      root: { props: {} } as PuckData["root"],
      content,
    },
  };
}

export function empty_site_document(): PuckSiteDocument {
  const hero: ComponentData = {
    type: "Hero",
    props: {
      id: new_site_id("hero"),
      eyebrow: "Welcome",
      heading: "A site you can build visually",
      subheading: "Drag a widget in, edit the content, publish when it is ready.",
      ctaLabel: "Get started",
      ctaHref: "/",
    } as never,
  };
  return {
    version: 2,
    engine: "puck",
    data: {
      root: { props: {} } as PuckData["root"],
      content: [
        {
          type: "Section",
          props: {
            id: new_site_id("section"),
            background: "var(--site-bg)",
            maxWidth: "var(--site-container)",
            content: [hero],
          } as never,
        },
      ],
    },
  };
}

function collect_components(content: ComponentData[], out: ComponentData[] = []): ComponentData[] {
  for (const entry of content) {
    out.push(entry);
    for (const value of Object.values(entry.props ?? {})) {
      if (Array.isArray(value) && value.some(looks_like_component)) {
        collect_components(
          value.filter(looks_like_component) as ComponentData[],
          out
        );
      }
    }
  }
  return out;
}

export function validate_site_document(document: SiteDocument): string[] {
  const issues: string[] = [];
  if (safe_bytes(document) > MAX_DOCUMENT_BYTES) {
    issues.push("The page document is larger than 2 MB.");
  }
  if (document.engine === "blocks") return issues;
  const data = document.data;
  if (!is_object(data) || !Array.isArray(data.content) || !is_object(data.root)) {
    issues.push("The page document is missing its root or content.");
    return issues;
  }
  const components = collect_components(data.content);
  for (const component of components) {
    if (typeof component.type !== "string" || !component.type.trim()) {
      issues.push("A component is missing its type.");
      continue;
    }
    if (!KNOWN_COMPONENTS.has(component.type)) {
      issues.push(`Unknown component type "${component.type}".`);
    }
    if (!is_object(component.props)) {
      issues.push(`${component.type} is missing its props.`);
    }
  }
  if (components.length > MAX_REPEATER_ITEMS * 10) {
    issues.push("The page has too many components.");
  }
  return issues;
}

export function hydrate_runtime_props(
  data: PuckData,
  runtime: SiteRuntimeData
): PuckData {
  const hydrate = (content: ComponentData[]): ComponentData[] =>
    content.map((entry) => {
      const props: Record<string, unknown> = { ...(entry.props as Record<string, unknown>) };
      if (DYNAMIC_COMPONENTS.has(entry.type)) {
        props.__runtime = runtime;
      }
      for (const [key, value] of Object.entries(props)) {
        if (Array.isArray(value) && value.some(looks_like_component)) {
          props[key] = hydrate(
            value.filter(looks_like_component) as ComponentData[]
          );
        }
      }
      return { ...entry, props: props as ComponentData["props"] };
    });
  return {
    ...data,
    content: hydrate(data.content ?? []),
    ...(data.zones
      ? {
          zones: Object.fromEntries(
            Object.entries(data.zones).map(([key, content]) => [
              key,
              hydrate(content),
            ])
          ),
        }
      : {}),
  };
}

export function collect_puck_component_names(document: SiteDocument): string[] {
  if (document.engine === "blocks") return [];
  return collect_components(document.data.content ?? []).map(
    (component) => component.type
  );
}

export { is_object };
