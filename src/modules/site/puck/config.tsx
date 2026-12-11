"use client";

import type { Config } from "@puckeditor/core";
import {
  WEBSITE_CATEGORIES,
  WEBSITE_COMPONENTS,
  component_names_by_category,
} from "./components";
import { SITE_ICON_OPTIONS } from "./components/icons";
import {
  imageField,
  linkField,
  styleField,
  withStyle,
} from "./fields/style-fields";
import { CollectionField } from "./fields/collection-field";

const text = (label: string) => ({ type: "text", label });
const textarea = (label: string, rows = 4) => ({ type: "textarea", label, rows });
const numberField = (label: string, min?: number, max?: number, step?: number) => ({
  type: "number",
  label,
  min,
  max,
  step,
});
const select = (label: string, options: Array<{ label: string; value: string }>) => ({
  type: "select",
  label,
  options,
});
const boolean = (label: string) => ({
  type: "radio",
  label,
  options: [
    { label: "Yes", value: true },
    { label: "No", value: false },
  ],
});
const align = {
  type: "radio",
  label: "Align",
  options: [
    { label: "Left", value: "left" },
    { label: "Center", value: "center" },
    { label: "Right", value: "right" },
  ],
};
const collectionField = {
  type: "custom",
  label: "Collection",
  render: CollectionField,
};
const iconField = select("Icon", SITE_ICON_OPTIONS.map((entry) => ({ ...entry })));

const fieldsByComponent: Record<string, Record<string, unknown>> = {
  Section: withStyle({
    content: { type: "slot", label: "Content" },
    background: text("Background"),
    maxWidth: text("Max width"),
  }),
  Columns: withStyle({
    left: { type: "slot", label: "Left" },
    right: { type: "slot", label: "Right" },
    gap: text("Gap"),
    stack: boolean("Stack on tablet"),
  }),
  Grid: withStyle({
    content: { type: "slot", label: "Content" },
    minWidth: text("Min column width"),
    gap: text("Gap"),
  }),
  Spacer: withStyle({ height: numberField("Height", 4, 320, 4) }),
  Divider: withStyle({
    color: text("Color"),
    thickness: numberField("Thickness", 1, 16, 1),
    width: text("Width"),
  }),
  Hero: withStyle({
    eyebrow: text("Eyebrow"),
    heading: text("Heading"),
    subheading: textarea("Subheading", 3),
    image: imageField,
    imageAlt: text("Image alt"),
    ctaLabel: text("Button label"),
    ctaHref: linkField,
    ctaLabel2: text("Second button label"),
    ctaHref2: linkField,
    align,
    background: text("Background"),
  }),
  Heading: withStyle({
    text: text("Text"),
    level: select("Level", [1, 2, 3, 4, 5, 6].map((level) => ({ label: `H${level}`, value: String(level) }))),
    align,
  }),
  RichText: withStyle({
    html: { type: "richtext", label: "Content" },
  }),
  Image: withStyle({
    src: imageField,
    alt: text("Alt text"),
    caption: text("Caption"),
    href: linkField,
  }),
  Button: withStyle({
    label: text("Label"),
    href: linkField,
    variant: select("Variant", [
      { label: "Primary", value: "primary" },
      { label: "Secondary", value: "secondary" },
      { label: "Ghost", value: "ghost" },
    ]),
    align,
  }),
  Icon: withStyle({
    name: iconField,
    size: numberField("Size", 12, 96, 2),
    color: text("Color"),
    label: text("Accessible label"),
    align,
  }),
  List: withStyle({
    ordered: boolean("Ordered"),
    items: {
      type: "array",
      label: "Items",
      arrayFields: { text: text("Text") },
      defaultItemProps: { text: "Item" },
      getItemSummary: (item: { text?: string }) => item.text || "Item",
    },
  }),
  Quote: withStyle({
    quote: textarea("Quote", 3),
    cite: text("Cite"),
  }),
  Html: withStyle({
    html: textarea("HTML", 8),
  }),
  Gallery: withStyle({
    items: {
      type: "array",
      label: "Images",
      arrayFields: { src: imageField, alt: text("Alt"), caption: text("Caption") },
      defaultItemProps: { src: "", alt: "", caption: "" },
      getItemSummary: (item: { alt?: string; src?: string }) => item.alt || item.src || "Image",
    },
    columns: numberField("Columns", 1, 6, 1),
    gap: text("Gap"),
  }),
  Video: withStyle({
    provider: select("Provider", [
      { label: "YouTube", value: "youtube" },
      { label: "Vimeo", value: "vimeo" },
      { label: "MP4", value: "mp4" },
    ]),
    url: text("URL"),
    poster: imageField,
    ratio: text("Aspect ratio"),
  }),
  IconBox: withStyle({
    icon: iconField,
    title: text("Title"),
    text: textarea("Text", 3),
    href: linkField,
  }),
  CTA: withStyle({
    heading: text("Heading"),
    text: textarea("Text", 3),
    label: text("Button label"),
    href: linkField,
    background: text("Background"),
    align,
  }),
  FeatureGrid: withStyle({
    items: {
      type: "array",
      label: "Features",
      arrayFields: { icon: iconField, title: text("Title"), text: textarea("Text", 3) },
      defaultItemProps: { icon: "sparkles", title: "Feature", text: "" },
      getItemSummary: (item: { title?: string }) => item.title || "Feature",
    },
    columns: numberField("Columns", 1, 4, 1),
  }),
  Stats: withStyle({
    items: {
      type: "array",
      label: "Stats",
      arrayFields: { value: text("Value"), label: text("Label") },
      defaultItemProps: { value: "0", label: "Metric" },
      getItemSummary: (item: { label?: string }) => item.label || "Metric",
    },
    columns: numberField("Columns", 1, 4, 1),
  }),
  Testimonial: withStyle({
    quote: textarea("Quote", 3),
    author: text("Author"),
    role: text("Role"),
    avatar: imageField,
  }),
  FAQ: withStyle({
    openFirst: boolean("Open first"),
    items: {
      type: "array",
      label: "Questions",
      arrayFields: { question: text("Question"), answer: textarea("Answer", 3) },
      defaultItemProps: { question: "Question", answer: "" },
      getItemSummary: (item: { question?: string }) => item.question || "Question",
    },
  }),
  Tabs: withStyle({
    items: {
      type: "array",
      label: "Tabs",
      arrayFields: { label: text("Label"), html: textarea("Content", 4) },
      defaultItemProps: { label: "Tab", html: "<p>Content</p>" },
      getItemSummary: (item: { label?: string }) => item.label || "Tab",
    },
  }),
  Pricing: withStyle({
    items: {
      type: "array",
      label: "Plans",
      arrayFields: {
        name: text("Name"),
        price: text("Price"),
        period: text("Period"),
        features: textarea("Features (one per line)", 4),
        label: text("Button label"),
        href: linkField,
        highlighted: boolean("Highlighted"),
      },
      defaultItemProps: {
        name: "Plan",
        price: "$0",
        period: "/mo",
        features: "",
        label: "Choose",
        href: "/",
        highlighted: false,
      },
      getItemSummary: (item: { name?: string }) => item.name || "Plan",
    },
    columns: numberField("Columns", 1, 4, 1),
  }),
  Team: withStyle({
    items: {
      type: "array",
      label: "People",
      arrayFields: { name: text("Name"), role: text("Role"), image: imageField },
      defaultItemProps: { name: "Name", role: "", image: "" },
      getItemSummary: (item: { name?: string }) => item.name || "Person",
    },
    columns: numberField("Columns", 1, 4, 1),
  }),
  LogoCloud: withStyle({
    items: {
      type: "array",
      label: "Logos",
      arrayFields: { src: imageField, alt: text("Alt"), href: linkField },
      defaultItemProps: { src: "", alt: "", href: "" },
      getItemSummary: (item: { alt?: string }) => item.alt || "Logo",
    },
    columns: numberField("Columns", 1, 6, 1),
  }),
  CollectionList: withStyle({
    title: text("Title"),
    collection: collectionField,
    layout: select("Layout", [
      { label: "Grid", value: "grid" },
      { label: "List", value: "list" },
    ]),
    limit: numberField("Limit", 1, 100, 1),
    displayField: text("Display field"),
    linkBase: text("Link base"),
    items: {
      type: "array",
      label: "Preview items",
      arrayFields: { title: text("Title"), excerpt: textarea("Excerpt", 2) },
      defaultItemProps: { title: "Record", excerpt: "" },
      getItemSummary: (item: { title?: string }) => item.title || "Record",
    },
  }),
  CollectionDetail: withStyle({
    collection: collectionField,
    fields: text("Fields (comma separated)"),
  }),
  PostList: withStyle({
    title: text("Title"),
    collection: collectionField,
    limit: numberField("Limit", 1, 50, 1),
    showImage: boolean("Show image"),
    showExcerpt: boolean("Show excerpt"),
    items: {
      type: "array",
      label: "Preview posts",
      arrayFields: { title: text("Title"), excerpt: textarea("Excerpt", 2) },
      defaultItemProps: { title: "Post", excerpt: "" },
      getItemSummary: (item: { title?: string }) => item.title || "Post",
    },
  }),
  SearchForm: withStyle({
    action: text("Action path"),
    collection: collectionField,
    placeholder: text("Placeholder"),
  }),
  Breadcrumbs: withStyle({}),
  Form: withStyle({
    title: text("Title"),
    token: text("Form token"),
    note: text("Note"),
  }),
  Newsletter: withStyle({
    title: text("Title"),
    token: text("Form token"),
    label: text("Button label"),
  }),
  Header: withStyle({
    siteName: text("Site name"),
    logo: imageField,
    sticky: boolean("Sticky"),
    items: {
      type: "array",
      label: "Navigation",
      arrayFields: { label: text("Label"), href: linkField },
      defaultItemProps: { label: "Link", href: "/" },
      getItemSummary: (item: { label?: string }) => item.label || "Link",
    },
  }),
  Footer: withStyle({
    text: textarea("Footer text", 2),
    items: {
      type: "array",
      label: "Links",
      arrayFields: { label: text("Label"), href: linkField },
      defaultItemProps: { label: "Link", href: "/" },
      getItemSummary: (item: { label?: string }) => item.label || "Link",
    },
  }),
};

const byCategory = component_names_by_category();

export const puckConfig: Config = {
  components: Object.fromEntries(
    Object.entries(WEBSITE_COMPONENTS).map(([name, definition]) => [
      name,
      {
        label: definition.label,
        defaultProps: definition.defaultProps,
        render: definition.render,
        fields: fieldsByComponent[name] ?? { style: styleField },
      },
    ])
  ),
  categories: Object.fromEntries(
    Object.keys(WEBSITE_CATEGORIES).map((category) => [
      category,
      {
        title: category,
        components: byCategory[category] ?? [],
        defaultExpanded: (WEBSITE_CATEGORIES as Record<string, { defaultExpanded?: boolean }>)[category]?.defaultExpanded,
      },
    ])
  ),
  root: {
    fields: {},
    defaultProps: {},
  },
} as unknown as Config;

export type PuckConfig = typeof puckConfig;
