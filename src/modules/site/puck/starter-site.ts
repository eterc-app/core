import type { ComponentData, Data as PuckData } from "@puckeditor/core";
import { new_site_id, type PuckSiteDocument } from "./data";

export interface StarterPage {
  title: string;
  path: string;
  seo: {
    title: string;
    description: string;
    image: string;
    noindex: boolean;
  };
  document: PuckSiteDocument;
}

function node(type: string, props: Record<string, unknown>): ComponentData {
  return {
    type,
    props: {
      id: new_site_id(type.toLowerCase()),
      ...props,
    } as never,
  };
}

function section(
  content: ComponentData[],
  props: Record<string, unknown> = {}
): ComponentData {
  return node("Section", {
    background: "var(--site-bg)",
    maxWidth: "var(--site-container)",
    style: { padding: "40px" },
    content,
    ...props,
  });
}

export function starter_navigation(): Array<{ label: string; href: string }> {
  return [
    { label: "Home", href: "/site" },
    { label: "About", href: "/site/about" },
    { label: "Services", href: "/site/services" },
    { label: "Blog", href: "/site/blog" },
    { label: "Contact", href: "/site/contact" },
  ];
}

function header(siteName: string): ComponentData {
  return node("Header", {
    siteName,
    logo: "",
    sticky: true,
    items: starter_navigation(),
  });
}

function footer(siteName: string): ComponentData {
  return node("Footer", {
    text: `© ${new Date().getFullYear()} ${siteName}. All rights reserved.`,
    items: starter_navigation(),
  });
}

function document(content: ComponentData[]): PuckSiteDocument {
  return {
    version: 2,
    engine: "puck",
    data: {
      root: { props: {} } as PuckData["root"],
      content,
    },
  };
}

function features(): ComponentData {
  return node("FeatureGrid", {
    columns: 3,
    items: [
      { icon: "zap", title: "Fast by default", text: "Ship pages in minutes, not sprints." },
      { icon: "shield", title: "Safe to publish", text: "Sanitized HTML, safe links and revisions." },
      { icon: "users", title: "Built for teams", text: "Roles, previews and a shared design system." },
    ],
  });
}

function cta(): ComponentData {
  return node("CTA", {
    heading: "Ready to build your next site?",
    text: "Start from this starter and replace every element with your own content.",
    label: "Get started",
    href: "/site/contact",
    align: "center",
    background: "color-mix(in srgb, var(--site-accent) 8%, transparent)",
  });
}

function home(siteName: string): StarterPage {
  return {
    title: "Home",
    path: "/",
    seo: {
      title: `${siteName} — Home`,
      description: "A full website assembled from visual elements.",
      image: "",
      noindex: false,
    },
    document: document([
      header(siteName),
      node("Hero", {
        eyebrow: "Welcome",
        heading: `${siteName} builds the web visually`,
        subheading:
          "Every section on this page is an element. Drag, edit, publish — no code required.",
        image: "",
        imageAlt: "",
        ctaLabel: "Explore services",
        ctaHref: "/site/services",
        ctaLabel2: "Contact us",
        ctaHref2: "/site/contact",
        align: "left",
        background: "color-mix(in srgb, var(--site-accent) 6%, transparent)",
      }),
      section([
        node("Heading", { text: "Everything you need", level: 2, align: "center" }),
        node("RichText", {
          html: "<p style=\"text-align:center\">Layout, media, marketing and dynamic content — all from one canvas.</p>",
        }),
        features(),
      ]),
      section([
        node("Stats", {
          columns: 3,
          items: [
            { value: "35+", label: "Visual widgets" },
            { value: "3", label: "Device breakpoints" },
            { value: "100%", label: "Editable" },
          ],
        }),
      ]),
      section([
        node("Testimonial", {
          quote: "We rebuilt our whole site in an afternoon. Every part is an element we can edit.",
          author: "A happy editor",
          role: "Content team",
          avatar: "",
        }),
      ]),
      section([cta()]),
      footer(siteName),
    ]),
  };
}

function about(siteName: string): StarterPage {
  return {
    title: "About",
    path: "/about",
    seo: {
      title: `About ${siteName}`,
      description: "Who we are and how we work.",
      image: "",
      noindex: false,
    },
    document: document([
      header(siteName),
      section([
        node("Heading", { text: "About us", level: 1, align: "left" }),
        node("RichText", {
          html: "<p>We help teams publish beautiful, fast websites without waiting on a developer. This page demonstrates a text-led layout with a team section below.</p><p>Replace this copy and the team members with your own content.</p>",
        }),
      ]),
      section([
        node("Heading", { text: "The team", level: 2, align: "left" }),
        node("Team", {
          columns: 3,
          items: [
            { name: "Alex Morgan", role: "Founder", image: "" },
            { name: "Sam Lee", role: "Design", image: "" },
            { name: "Jordan Ray", role: "Engineering", image: "" },
          ],
        }),
      ]),
      section([cta()]),
      footer(siteName),
    ]),
  };
}

function services(siteName: string): StarterPage {
  return {
    title: "Services",
    path: "/services",
    seo: {
      title: `Services — ${siteName}`,
      description: "What we offer and how we price it.",
      image: "",
      noindex: false,
    },
    document: document([
      header(siteName),
      section([
        node("Heading", { text: "Services", level: 1, align: "left" }),
        node("RichText", {
          html: "<p>Choose a plan, or mix and match. Every card on this page is an element you can edit.</p>",
        }),
        features(),
      ]),
      section([
        node("Heading", { text: "Simple pricing", level: 2, align: "center" }),
        node("Pricing", {
          columns: 3,
          items: [
            { name: "Starter", price: "$0", period: "/mo", features: "1 site\n5 pages\nCommunity support", label: "Start", href: "/site/contact", highlighted: false },
            { name: "Pro", price: "$29", period: "/mo", features: "10 sites\nUnlimited pages\nPriority support", label: "Choose", href: "/site/contact", highlighted: true },
            { name: "Team", price: "$99", period: "/mo", features: "Unlimited sites\nRoles and approvals\nOnboarding", label: "Choose", href: "/site/contact", highlighted: false },
          ],
        }),
      ]),
      section([
        node("Heading", { text: "Questions", level: 2, align: "left" }),
        node("FAQ", {
          openFirst: true,
          items: [
            { question: "Can I edit everything?", answer: "Yes. Every section, text, image and button is an element." },
            { question: "Does it work on mobile?", answer: "Yes. Set separate tablet and mobile styles per element." },
          ],
        }),
      ]),
      section([cta()]),
      footer(siteName),
    ]),
  };
}

function blog(siteName: string): StarterPage {
  return {
    title: "Blog",
    path: "/blog",
    seo: {
      title: `Blog — ${siteName}`,
      description: "News and updates.",
      image: "",
      noindex: false,
    },
    document: document([
      header(siteName),
      section([
        node("Heading", { text: "Blog", level: 1, align: "left" }),
        node("RichText", {
          html: "<p>Posts come from a CMS collection. Create a <code>posts</code> collection with <code>title</code>, <code>excerpt</code> and <code>body</code> fields to populate this list.</p>",
        }),
        node("PostList", {
          title: "",
          collection: "posts",
          limit: 10,
          showImage: true,
          showExcerpt: true,
          items: [],
        }),
      ]),
      footer(siteName),
    ]),
  };
}

function contact(siteName: string): StarterPage {
  return {
    title: "Contact",
    path: "/contact",
    seo: {
      title: `Contact — ${siteName}`,
      description: "Get in touch.",
      image: "",
      noindex: false,
    },
    document: document([
      header(siteName),
      section([
        node("Heading", { text: "Contact", level: 1, align: "left" }),
        node("RichText", {
          html: "<p>Tell us what you need. Create a public form and paste its token into the Form element to receive submissions.</p>",
        }),
        node("Form", {
          title: "Send a message",
          token: "",
          note: "",
        }),
      ]),
      footer(siteName),
    ]),
  };
}

export function starter_site_pages(siteName = "Website"): StarterPage[] {
  const name = siteName.trim() || "Website";
  return [
    home(name),
    about(name),
    services(name),
    blog(name),
    contact(name),
  ];
}
