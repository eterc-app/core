import { describe, expect, it } from "vitest";
import type { SiteBlock } from "@/modules/site/blocks";
import {
  empty_site_document,
  hydrate_runtime_props,
  legacy_blocks_to_puck,
  normalize_site_document,
  serialize_site_document,
  validate_site_document,
} from "@/modules/site/puck/data";

const legacy: SiteBlock[] = [
  { id: "hero", type: "hero", props: { heading: "Hello", cta_label: "Go", cta_href: "/go" } },
  { id: "heading", type: "heading", props: { text: "Title", level: "3" } },
  { id: "text", type: "text", props: { text: "Body" } },
  { id: "image", type: "image", props: { src: "/a.png", alt: "A", caption: "Cap" } },
  { id: "button", type: "button", props: { label: "Click", href: "/click" } },
  {
    id: "columns",
    type: "columns",
    props: { items: [{ title: "One", text: "First" }, { title: "Two", text: "Second" }] },
  },
  { id: "spacer", type: "spacer", props: { height: 40 } },
  { id: "html", type: "html", props: { html: "<p>Raw</p>" } },
  { id: "collection_list", type: "collection_list", props: { title: "Posts", collection: "posts" } },
  { id: "form", type: "form", props: { title: "Contact", token: "abc" } },
];

describe("site document contract", () => {
  it("normalizes a legacy array into a legacy document", () => {
    const document = normalize_site_document(legacy);
    expect(document.engine).toBe("blocks");
    if (document.engine !== "blocks") throw new Error("expected legacy");
    expect(document.blocks).toHaveLength(legacy.length);
  });

  it("converts every legacy block type to a Puck component", () => {
    const document = legacy_blocks_to_puck(legacy);
    const types = document.data.content.map((entry) => entry.type);
    expect(types).toEqual([
      "Hero",
      "Heading",
      "RichText",
      "Image",
      "Button",
      "FeatureGrid",
      "Spacer",
      "Html",
      "CollectionList",
      "Form",
    ]);
    expect(document.data.content.every((entry) => Boolean(entry.props.id))).toBe(true);
    expect(document.data.content[0]?.props.heading).toBe("Hello");
    expect(document.data.content[1]?.props.level).toBe(3);
    expect(document.data.content[5]?.props.items).toHaveLength(2);
  });

  it("reads and writes the versioned wrapper", () => {
    const document = legacy_blocks_to_puck(legacy);
    const serialized = serialize_site_document(document);
    const restored = normalize_site_document(serialized);
    expect(restored.engine).toBe("puck");
    if (restored.engine !== "puck") throw new Error("expected puck");
    expect(restored.data.content).toHaveLength(legacy.length);
  });

  it("accepts a raw Puck data object", () => {
    const document = normalize_site_document({
      root: { props: {} },
      content: [{ type: "Heading", props: { text: "Hi" } }],
    });
    expect(document.engine).toBe("puck");
    if (document.engine !== "puck") throw new Error("expected puck");
    expect(document.data.content[0]?.props.id).toBeTruthy();
  });

  it("creates a valid starter document", () => {
    const document = empty_site_document();
    expect(validate_site_document(document)).toEqual([]);
    expect(document.data.content[0]?.type).toBe("Section");
    const section = document.data.content[0]?.props as unknown as {
      content: Array<{ type: string }>;
    };
    expect(section.content[0]?.type).toBe("Hero");
  });

  it("rejects unknown component types", () => {
    const document = empty_site_document();
    document.data.content.push({
      type: "Nope",
      props: { id: "nope" },
    } as never);
    expect(validate_site_document(document)[0]).toContain("Unknown component type");
  });

  it("hydrates runtime data only into dynamic widgets", () => {
    const document = empty_site_document();
    document.data.content.push(
      {
        type: "CollectionList",
        props: { id: "list", collection: "posts" },
      } as never,
      {
        type: "Heading",
        props: { id: "heading", text: "Hi" },
      } as never
    );
    const hydrated = hydrate_runtime_props(document.data, {
      records: [{ id: "1", title: "Post" }],
      displayField: "title",
      path: "/blog",
    });
    const list = hydrated.content.find((entry) => entry.type === "CollectionList");
    const heading = hydrated.content.find((entry) => entry.type === "Heading");
    expect((list?.props as Record<string, unknown>).__runtime).toBeTruthy();
    expect((heading?.props as Record<string, unknown>).__runtime).toBeUndefined();
  });
});
