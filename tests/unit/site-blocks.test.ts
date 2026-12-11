import { describe, expect, it } from "vitest";
import {
  create_site_block,
  normalize_site_block,
  normalize_site_blocks,
  site_block_summary,
} from "@/modules/site/blocks";

describe("site block schema", () => {
  it("creates blocks from the defaults of their type", () => {
    const hero = create_site_block("hero");
    expect(hero.type).toBe("hero");
    expect(hero.id).toBeTruthy();
    expect(hero.props.heading).toBe("A site built from blocks");
    expect(hero.props.cta_href).toBe("/site");

    const spacer = create_site_block("spacer");
    expect(spacer.props.height).toBe(32);
  });

  it("normalizes stored JSON and keeps unknown props", () => {
    const blocks = normalize_site_blocks(
      JSON.stringify([
        {
          id: "one",
          type: "spacer",
          props: { height: 9999, custom_flag: true },
        },
        {
          id: "two",
          type: "heading",
          props: { text: "Hello", level: 4 },
        },
      ])
    );

    expect(blocks).toHaveLength(2);
    expect(blocks[0]?.props.height).toBe(240);
    expect(blocks[0]?.props.custom_flag).toBe(true);
    expect(blocks[1]?.props.level).toBe("4");
  });

  it("falls back to text for unknown block types", () => {
    const block = normalize_site_block({
      id: "legacy",
      type: "unknown",
      props: { text: "Legacy copy" },
    });
    expect(block?.type).toBe("text");
    expect(block?.props.text).toBe("Legacy copy");
  });

  it("summarizes blocks for the structure list", () => {
    expect(
      site_block_summary({
        id: "hero",
        type: "hero",
        props: { heading: "Build anything" },
      })
    ).toBe("Build anything");
    expect(
      site_block_summary({
        id: "columns",
        type: "columns",
        props: { items: [{ title: "A" }, { title: "B" }] },
      })
    ).toBe("2 columns");
  });
});
