import type { ReactNode } from "react";
import type { SiteBlock } from "./blocks";
import type { SitePage, SiteSettings } from "./site-store";

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function number(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function sanitize_html(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "")
    .replace(/javascript:/gi, "");
}

export function SiteBlockView({ block }: { block: SiteBlock }) {
  const props = block.props ?? {};
  switch (block.type) {
    case "hero":
      return (
        <section className="site-hero">
          <div>
            <p className="site-eyebrow">{text(props.eyebrow)}</p>
            <h1>{text(props.heading)}</h1>
            <p className="site-lede">{text(props.subheading)}</p>
            {text(props.cta_label) ? (
              <a className="site-cta" href={text(props.cta_href, "#")}>
                {text(props.cta_label)}
              </a>
            ) : null}
          </div>
          {text(props.image) ? (
            <img src={text(props.image)} alt={text(props.image_alt)} />
          ) : null}
        </section>
      );
    case "heading": {
      const level = Math.max(1, Math.min(6, number(props.level, 2)));
      const Tag = `h${level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      return <Tag className="site-heading">{text(props.text)}</Tag>;
    }
    case "text":
      return (
        <p className="site-text" style={{ whiteSpace: "pre-wrap" }}>
          {text(props.text)}
        </p>
      );
    case "image":
      return (
        <figure className="site-figure">
          <img src={text(props.src)} alt={text(props.alt)} />
          {text(props.caption) ? <figcaption>{text(props.caption)}</figcaption> : null}
        </figure>
      );
    case "button":
      return (
        <p>
          <a className="site-cta" href={text(props.href, "#")}>
            {text(props.label, "Learn more")}
          </a>
        </p>
      );
    case "columns": {
      const items = Array.isArray(props.items)
        ? (props.items as Array<Record<string, unknown>>)
        : [];
      return (
        <div className="site-columns">
          {items.map((item, index) => (
            <div key={index} className="site-card">
              <h3>{text(item.title)}</h3>
              <p>{text(item.text)}</p>
            </div>
          ))}
        </div>
      );
    }
    case "spacer":
      return (
        <div
          style={{
            height: `${Math.max(4, Math.min(240, number(props.height, 32)))}px`,
          }}
        />
      );
    case "html":
      return (
        <div
          className="site-html"
          dangerouslySetInnerHTML={{ __html: sanitize_html(text(props.html)) }}
        />
      );
    case "collection_list":
      return (
        <section className="site-card">
          <h3>{text(props.title, "Collection")}</h3>
          <p>
            Collection: <code>{text(props.collection)}</code>. Add a published
            collection query in project code to render live records.
          </p>
        </section>
      );
    case "form":
      return (
        <section className="site-card">
          <h3>{text(props.title, "Form")}</h3>
          <p>
            Public form: <code>{text(props.token)}</code>
          </p>
        </section>
      );
    default:
      return null;
  }
}

export const SITE_PAGE_CSS = `
.site-root { min-height: 100vh; background: var(--site-bg); color: var(--site-text); font-family: var(--site-font); }
.site-frame { max-width: 1040px; margin: 0 auto; padding: 0 20px; }
.site-header { border-bottom: 1px solid color-mix(in srgb, var(--site-text) 12%, transparent); }
.site-header .site-frame { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding-top: 18px; padding-bottom: 18px; }
.site-brand { display: flex; align-items: center; gap: 10px; font-weight: 700; text-decoration: none; color: inherit; }
.site-brand img { height: 32px; width: auto; }
.site-nav { display: flex; flex-wrap: wrap; gap: 16px; font-size: 14px; }
.site-nav a { color: inherit; text-decoration: none; opacity: .75; }
.site-nav a:hover { opacity: 1; }
.site-main { padding: 48px 0 72px; display: grid; gap: 28px; }
.eterc-puck-page { padding: 0; display: block; }
.site-hero { display: grid; grid-template-columns: minmax(0,1.2fr) minmax(0,.8fr); gap: 32px; align-items: center; }
.site-hero img { width: 100%; border-radius: var(--site-radius); }
.site-eyebrow { text-transform: uppercase; letter-spacing: .14em; font-size: 11px; opacity: .6; margin: 0 0 8px; }
.site-hero h1 { font-size: clamp(34px, 6vw, 58px); line-height: 1.04; margin: 0; }
.site-lede { font-size: 18px; line-height: 1.65; opacity: .75; margin: 16px 0 0; }
.site-cta { display: inline-flex; margin-top: 22px; padding: 11px 18px; border-radius: var(--site-radius); background: var(--site-primary); color: var(--site-bg); font-weight: 600; text-decoration: none; }
.site-heading { font-size: clamp(26px, 4vw, 40px); margin: 0; }
.site-text { font-size: 17px; line-height: 1.7; margin: 0; opacity: .85; }
.site-figure { margin: 0; }
.site-figure img { width: 100%; border-radius: var(--site-radius); }
.site-figure figcaption { margin-top: 8px; font-size: 12px; opacity: .6; }
.site-columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 18px; }
.site-card { border: 1px solid color-mix(in srgb, var(--site-text) 14%, transparent); border-radius: var(--site-radius); padding: 18px; background: color-mix(in srgb, var(--site-bg) 92%, var(--site-text)); }
.site-card h3 { margin: 0 0 8px; }
.site-card p { margin: 0; line-height: 1.6; opacity: .8; }
.site-footer { border-top: 1px solid color-mix(in srgb, var(--site-text) 12%, transparent); padding: 28px 0; font-size: 13px; opacity: .65; }
.site-preview { position: sticky; top: 0; z-index: 20; background: var(--site-text); color: var(--site-bg); padding: 8px 16px; font-size: 12px; text-align: center; }
@media (max-width: 760px) { .site-hero { grid-template-columns: 1fr; } }
[data-site-editor] .site-root { min-height: 0; }
[data-site-editor] .site-main { padding-top: 32px; padding-bottom: 48px; }
[data-site-editor][data-device="tablet"] .site-hero,
[data-site-editor][data-device="mobile"] .site-hero { grid-template-columns: 1fr; }
[data-site-editor][data-device="mobile"] .site-columns { grid-template-columns: 1fr; }
[data-site-editor][data-device="mobile"] .site-frame { padding: 0 16px; }
`;

export interface SitePageViewProps {
  page: SitePage;
  settings: SiteSettings;
  blocks?: SiteBlock[];
  themeCss?: string;
  preview?: boolean;
  dynamicMode?: string;
  dynamicRecord?: Record<string, unknown> | null;
  dynamicRecords?: Array<Record<string, unknown>>;
  displayField?: string;
  locale?: string;
  renderBlock?: (block: SiteBlock, index: number, node: ReactNode) => ReactNode;
}

export function SitePageView({
  page,
  settings,
  blocks,
  themeCss,
  preview = false,
  dynamicMode = "",
  dynamicRecord = null,
  dynamicRecords = [],
  displayField = "",
  locale = "en",
  renderBlock,
}: SitePageViewProps) {
  const site = settings;
  const currentLocale = locale || "en";
  const rtl = /^(ar|he|fa|ur)/i.test(currentLocale);
  const pageBlocks = Array.isArray(blocks)
    ? blocks
    : Array.isArray(page.blocks)
      ? page.blocks
      : [];
  const navigation = Array.isArray(site.navigation) ? site.navigation : [];
  const records = Array.isArray(dynamicRecords) ? dynamicRecords : [];
  const record =
    dynamicRecord && typeof dynamicRecord === "object" ? dynamicRecord : null;
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: page.seo.title || page.title,
    description: page.seo.description || undefined,
  }).replace(/</g, "\\u003c");

  return (
    <div className="site-root" lang={currentLocale} dir={rtl ? "rtl" : "ltr"}>
      {themeCss ? <style dangerouslySetInnerHTML={{ __html: themeCss }} /> : null}
      <style dangerouslySetInnerHTML={{ __html: SITE_PAGE_CSS }} />
      {preview ? (
        <div className="site-preview">
          Draft preview · publish this page to make it public
        </div>
      ) : null}
      <header className="site-header">
        <div className="site-frame">
          <a href="/site" className="site-brand">
            {site.logo ? <img src={site.logo} alt="" /> : null}
            {site.site_name}
          </a>
          <nav className="site-nav">
            {navigation.map((item, index) => (
              <a key={index} href={item.href}>
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main className="site-frame site-main">
        {pageBlocks.map((block, index) => {
          const node = <SiteBlockView key={block.id} block={block} />;
          return renderBlock ? (
            <div key={block.id}>{renderBlock(block, index, node)}</div>
          ) : (
            node
          );
        })}
        {dynamicMode === "list" ? (
          <section className="site-columns">
            {records.length === 0 ? (
              <p className="site-text">Nothing published yet.</p>
            ) : (
              records.map((entry, index) => {
                const key = String(
                  entry.id ?? entry[Object.keys(entry)[0] ?? ""] ?? index
                );
                const label =
                  (displayField && String(entry[displayField] ?? "")) ||
                  String(entry.title ?? entry.name ?? entry.label ?? key);
                return (
                  <a
                    key={key}
                    href={`${page.path === "/" ? "" : page.path}/${encodeURIComponent(key)}`}
                    className="site-card"
                    style={{ textDecoration: "none", color: "inherit" }}
                  >
                    <h3>{label}</h3>
                    <p className="site-text" style={{ fontSize: 14 }}>
                      {Object.entries(entry)
                        .filter(([field]) => field !== displayField)
                        .slice(0, 3)
                        .map(([, value]) => String(value ?? ""))
                        .join(" · ")}
                    </p>
                  </a>
                );
              })
            )}
          </section>
        ) : null}
        {dynamicMode === "detail" && record ? (
          <section className="site-card">
            <dl className="print-fields">
              {Object.entries(record).map(([field, value]) => (
                <div key={field} style={{ display: "contents" }}>
                  <dt>{field}</dt>
                  <dd>{String(value ?? "—")}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <footer className="site-footer">
        <div className="site-frame">
          {text(
            site.footer.text,
            `© ${new Date().getFullYear()} ${site.site_name}`
          )}
        </div>
      </footer>
    </div>
  );
}
