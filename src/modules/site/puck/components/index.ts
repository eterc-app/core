import type { PuckComponentType } from "../data";
import {
  Columns,
  Divider,
  Grid,
  Section,
  Spacer,
} from "./layout";
import {
  Button,
  Heading,
  Html,
  Icon,
  Image,
  List,
  Quote,
  RichText,
} from "./basic";
import { Gallery, IconBox, Video } from "./media";
import {
  CTA,
  FAQ,
  FeatureGrid,
  Hero,
  LogoCloud,
  Pricing,
  Stats,
  Tabs,
  Team,
  Testimonial,
} from "./marketing";
import {
  Breadcrumbs,
  CollectionDetail,
  CollectionList,
  PostList,
  SearchForm,
} from "./dynamic";
import { Form, Newsletter } from "./forms";
import { Footer, Header } from "./site";

export interface ComponentDefinition {
  label: string;
  category: string;
  render: (props: never) => React.ReactElement | null;
  defaultProps: Record<string, unknown>;
}

export const WEBSITE_CATEGORIES = {
  Layout: { title: "Layout", defaultExpanded: true },
  Basic: { title: "Basic", defaultExpanded: true },
  Media: { title: "Media", defaultExpanded: false },
  Marketing: { title: "Marketing", defaultExpanded: false },
  Dynamic: { title: "Dynamic", defaultExpanded: false },
  Forms: { title: "Forms", defaultExpanded: false },
  Site: { title: "Site", defaultExpanded: false },
} as const;

export const WEBSITE_COMPONENTS: Record<PuckComponentType, ComponentDefinition> = {
  Section: {
    label: "Section",
    category: "Layout",
    render: Section,
    defaultProps: {
      background: "var(--site-bg)",
      maxWidth: "var(--site-container)",
      content: [],
    },
  },
  Columns: {
    label: "Columns",
    category: "Layout",
    render: Columns,
    defaultProps: { left: [], right: [], gap: "24px", stack: true },
  },
  Grid: {
    label: "Grid",
    category: "Layout",
    render: Grid,
    defaultProps: { content: [], minWidth: "240px", gap: "20px" },
  },
  Spacer: {
    label: "Spacer",
    category: "Layout",
    render: Spacer,
    defaultProps: { height: 32 },
  },
  Divider: {
    label: "Divider",
    category: "Layout",
    render: Divider,
    defaultProps: { color: "var(--border)", thickness: 1, width: "100%" },
  },
  Hero: {
    label: "Hero",
    category: "Marketing",
    render: Hero,
    defaultProps: {
      eyebrow: "Welcome",
      heading: "A site you can build visually",
      subheading: "Drag a widget in, edit the content, publish when it is ready.",
      image: "",
      imageAlt: "",
      ctaLabel: "Get started",
      ctaHref: "/",
      align: "left",
      background: "transparent",
    },
  },
  Heading: {
    label: "Heading",
    category: "Basic",
    render: Heading,
    defaultProps: { text: "Section heading", level: 2, align: "left" },
  },
  RichText: {
    label: "Rich text",
    category: "Basic",
    render: RichText,
    defaultProps: { html: "<p>Write your content here.</p>" },
  },
  Image: {
    label: "Image",
    category: "Basic",
    render: Image,
    defaultProps: { src: "", alt: "", caption: "", href: "" },
  },
  Button: {
    label: "Button",
    category: "Basic",
    render: Button,
    defaultProps: { label: "Learn more", href: "/", variant: "primary", align: "left" },
  },
  Icon: {
    label: "Icon",
    category: "Basic",
    render: Icon,
    defaultProps: { name: "sparkles", size: 24, color: "", label: "", align: "left" },
  },
  List: {
    label: "List",
    category: "Basic",
    render: List,
    defaultProps: { ordered: false, items: [{ text: "First item" }, { text: "Second item" }] },
  },
  Quote: {
    label: "Quote",
    category: "Basic",
    render: Quote,
    defaultProps: { quote: "A memorable quote.", cite: "" },
  },
  Html: {
    label: "HTML",
    category: "Basic",
    render: Html,
    defaultProps: { html: "<p>Custom HTML</p>" },
  },
  Gallery: {
    label: "Gallery",
    category: "Media",
    render: Gallery,
    defaultProps: { items: [], columns: 3, gap: "12px" },
  },
  Video: {
    label: "Video",
    category: "Media",
    render: Video,
    defaultProps: { provider: "youtube", url: "", poster: "", ratio: "16 / 9" },
  },
  IconBox: {
    label: "Icon box",
    category: "Media",
    render: IconBox,
    defaultProps: { icon: "sparkles", title: "Feature", text: "", href: "" },
  },
  CTA: {
    label: "Call to action",
    category: "Marketing",
    render: CTA,
    defaultProps: {
      heading: "Ready to get started?",
      text: "",
      label: "Get started",
      href: "/",
      align: "center",
      background: "transparent",
    },
  },
  FeatureGrid: {
    label: "Feature grid",
    category: "Marketing",
    render: FeatureGrid,
    defaultProps: {
      columns: 3,
      items: [
        { icon: "zap", title: "Fast", text: "Ship pages without a developer." },
        { icon: "shield", title: "Safe", text: "Sanitized HTML and safe links." },
        { icon: "users", title: "Team ready", text: "Roles, revisions and previews." },
      ],
    },
  },
  Stats: {
    label: "Stats",
    category: "Marketing",
    render: Stats,
    defaultProps: {
      columns: 3,
      items: [
        { value: "10k+", label: "Pages built" },
        { value: "99.9%", label: "Uptime" },
        { value: "24/7", label: "Support" },
      ],
    },
  },
  Testimonial: {
    label: "Testimonial",
    category: "Marketing",
    render: Testimonial,
    defaultProps: {
      quote: "This changed how we work.",
      author: "Customer",
      role: "",
      avatar: "",
    },
  },
  FAQ: {
    label: "FAQ",
    category: "Marketing",
    render: FAQ,
    defaultProps: {
      openFirst: true,
      items: [
        { question: "Can I edit this page?", answer: "Yes. Every block is editable." },
        { question: "Does it work on mobile?", answer: "Yes. Layouts stack on small screens." },
      ],
    },
  },
  Tabs: {
    label: "Tabs",
    category: "Marketing",
    render: Tabs,
    defaultProps: {
      items: [
        { label: "First tab", html: "<p>First tab content.</p>" },
        { label: "Second tab", html: "<p>Second tab content.</p>" },
      ],
    },
  },
  Pricing: {
    label: "Pricing",
    category: "Marketing",
    render: Pricing,
    defaultProps: {
      columns: 3,
      items: [
        { name: "Starter", price: "$0", period: "/mo", features: "1 site\n5 pages", label: "Start", href: "/", highlighted: false },
        { name: "Pro", price: "$29", period: "/mo", features: "10 sites\nUnlimited pages", label: "Choose", href: "/", highlighted: true },
        { name: "Team", price: "$99", period: "/mo", features: "Unlimited sites\nRoles", label: "Choose", href: "/", highlighted: false },
      ],
    },
  },
  Team: {
    label: "Team",
    category: "Marketing",
    render: Team,
    defaultProps: {
      columns: 3,
      items: [
        { name: "Alex Morgan", role: "Founder", image: "" },
        { name: "Sam Lee", role: "Design", image: "" },
        { name: "Jordan Ray", role: "Engineering", image: "" },
      ],
    },
  },
  LogoCloud: {
    label: "Logo cloud",
    category: "Marketing",
    render: LogoCloud,
    defaultProps: { columns: 4, items: [] },
  },
  CollectionList: {
    label: "Collection list",
    category: "Dynamic",
    render: CollectionList,
    defaultProps: { title: "", collection: "", layout: "grid", limit: 20, displayField: "", linkBase: "", items: [] },
  },
  CollectionDetail: {
    label: "Collection detail",
    category: "Dynamic",
    render: CollectionDetail,
    defaultProps: { collection: "", fields: "" },
  },
  PostList: {
    label: "Post list",
    category: "Dynamic",
    render: PostList,
    defaultProps: { title: "Latest posts", collection: "", limit: 10, showImage: true, showExcerpt: true, items: [] },
  },
  SearchForm: {
    label: "Search",
    category: "Dynamic",
    render: SearchForm,
    defaultProps: { action: "/", collection: "", placeholder: "Search" },
  },
  Breadcrumbs: {
    label: "Breadcrumbs",
    category: "Dynamic",
    render: Breadcrumbs,
    defaultProps: {},
  },
  Form: {
    label: "Form",
    category: "Forms",
    render: Form,
    defaultProps: { title: "Contact", token: "", note: "" },
  },
  Newsletter: {
    label: "Newsletter",
    category: "Forms",
    render: Newsletter,
    defaultProps: { title: "Newsletter", token: "", label: "Subscribe" },
  },
  Header: {
    label: "Header",
    category: "Site",
    render: Header,
    defaultProps: {
      siteName: "Website",
      logo: "",
      sticky: true,
      items: [
        { label: "Home", href: "/" },
        { label: "About", href: "/about" },
      ],
    },
  },
  Footer: {
    label: "Footer",
    category: "Site",
    render: Footer,
    defaultProps: {
      text: `© ${new Date().getFullYear()} Website`,
      items: [],
    },
  },
};

export type ComponentName = keyof typeof WEBSITE_COMPONENTS;

export function component_names_by_category(): Record<string, ComponentName[]> {
  const out: Record<string, ComponentName[]> = {};
  for (const [name, definition] of Object.entries(WEBSITE_COMPONENTS)) {
    (out[definition.category] ??= []).push(name as ComponentName);
  }
  return out;
}
