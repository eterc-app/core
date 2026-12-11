import { Render } from "@puckeditor/core/rsc";
import type { SiteSettings } from "../site-store";
import { SITE_PAGE_CSS } from "../render";
import type { SiteRuntimeData, PuckSiteDocument } from "./data";
import { hydrate_runtime_props } from "./data";
import { merge_theme, theme_to_css_vars } from "./theme";
import { renderConfig } from "./render-config";

function display_date(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const numeric = Number(value);
  const date = Number.isFinite(numeric) && numeric > 0 ? new Date(numeric * 1000) : new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function record_label(record: Record<string, unknown>, displayField?: string): string {
  if (displayField && record[displayField] != null) return String(record[displayField]);
  return String(record.title ?? record.name ?? record.label ?? record.id ?? "Record");
}

function DynamicList({
  records,
  pagePath,
  displayField,
}: {
  records: Array<Record<string, unknown>>;
  pagePath: string;
  displayField?: string;
}) {
  if (records.length === 0) {
    return <p className="site-text">Nothing published yet.</p>;
  }
  return (
    <section className="site-columns">
      {records.map((entry, index) => {
        const key = String(entry.id ?? entry[Object.keys(entry)[0] ?? ""] ?? index);
        const label = record_label(entry, displayField);
        return (
          <a
            key={key}
            href={`${pagePath === "/" ? "" : pagePath}/${encodeURIComponent(key)}`}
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
      })}
    </section>
  );
}

function DynamicDetail({ record }: { record: Record<string, unknown> }) {
  return (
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
  );
}

export function PuckSiteView({
  document,
  settings,
  preview = false,
  dynamicMode = "",
  dynamicRecord = null,
  dynamicRecords = [],
  displayField = "",
  locale = "en",
  path = "/",
}: {
  document: PuckSiteDocument;
  settings: SiteSettings;
  preview?: boolean;
  dynamicMode?: string;
  dynamicRecord?: Record<string, unknown> | null;
  dynamicRecords?: Array<Record<string, unknown>>;
  displayField?: string;
  locale?: string;
  path?: string;
}) {
  const theme = merge_theme(settings);
  const themeCss = theme_to_css_vars(theme);
  const runtime: SiteRuntimeData = {
    records: dynamicRecords,
    record: dynamicRecord,
    displayField,
    locale,
    path,
    preview,
  };
  const data = hydrate_runtime_props(document.data, runtime);
  const currentLocale = locale || "en";
  const rtl = /^(ar|he|fa|ur)/i.test(currentLocale);
  const navigation = Array.isArray(settings.navigation) ? settings.navigation : [];
  const hasHeader = data.content.some((entry) => entry.type === "Header");
  const hasFooter = data.content.some((entry) => entry.type === "Footer");
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: settings.seo.title || settings.site_name,
    description: settings.seo.description || undefined,
  }).replace(/</g, "\\u003c");

  return (
    <div className="site-root" lang={currentLocale} dir={rtl ? "rtl" : "ltr"}>
      <style dangerouslySetInnerHTML={{ __html: themeCss }} />
      <style dangerouslySetInnerHTML={{ __html: SITE_PAGE_CSS }} />
      {theme.globalCss ? <style dangerouslySetInnerHTML={{ __html: theme.globalCss }} /> : null}
      {preview ? <div className="site-preview">Draft preview · publish this page to make it public</div> : null}
      {!hasHeader ? (
        <header className="site-header">
          <div className="site-frame">
            <a href="/site" className="site-brand">
              {settings.logo ? <img src={settings.logo} alt="" /> : null}
              {settings.site_name}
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
      ) : null}
      <main className="site-frame site-main eterc-puck-page">
        <Render config={renderConfig} data={data} />
        {dynamicMode === "list" ? (
          <DynamicList records={dynamicRecords} pagePath={path} displayField={displayField} />
        ) : null}
        {dynamicMode === "detail" && dynamicRecord ? <DynamicDetail record={dynamicRecord} /> : null}
      </main>
      {!hasFooter ? (
        <footer className="site-footer">
          <div className="site-frame">
            {typeof settings.footer.text === "string" && settings.footer.text
              ? settings.footer.text
              : `© ${new Date().getFullYear()} ${settings.site_name}`}
          </div>
        </footer>
      ) : null}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
    </div>
  );
}

export { display_date };
