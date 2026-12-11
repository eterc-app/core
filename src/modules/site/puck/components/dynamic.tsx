import {
  is_safe_href,
  list_items,
  number,
  style_to_css,
  text,
  widget_class,
  type SiteWidgetStyle,
} from "./styles";

interface RuntimeProps {
  __runtime?: {
    records?: Array<Record<string, unknown>>;
    record?: Record<string, unknown> | null;
    displayField?: string;
    path?: string;
    locale?: string;
  };
}

interface BaseProps extends RuntimeProps {
  id?: string;
  style?: SiteWidgetStyle;
}

function record_key(record: Record<string, unknown>, index: number): string {
  return String(record.id ?? record.key ?? record.slug ?? Object.values(record)[0] ?? index);
}

function record_label(record: Record<string, unknown>, displayField?: string): string {
  if (displayField && record[displayField] != null) return String(record[displayField]);
  return String(record.title ?? record.name ?? record.label ?? record.id ?? "Record");
}

interface CollectionListProps extends BaseProps {
  title?: string;
  collection?: string;
  layout?: "grid" | "list";
  limit?: number;
  displayField?: string;
  linkBase?: string;
  items?: Array<Record<string, unknown>>;
}

export function CollectionList({
  id,
  title,
  collection,
  layout,
  limit,
  displayField,
  linkBase,
  items,
  __runtime,
  style,
}: CollectionListProps) {
  const css = style_to_css(id, style);
  const records = __runtime?.records?.length ? __runtime.records : list_items(items);
  const display = __runtime?.displayField || displayField;
  const base = text(linkBase).replace(/\/+$/, "");
  const isList = layout === "list";
  return (
    <section data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {text(title) ? (
        <h2 style={{ margin: "0 0 16px", fontSize: "clamp(1.5rem, 3vw, 2.2rem)", letterSpacing: "-0.02em" }}>
          {text(title)}
        </h2>
      ) : null}
      {records.length === 0 ? (
        <div style={{ padding: 24, border: "1px dashed var(--border)", borderRadius: "var(--site-radius)", color: "var(--muted-foreground)", textAlign: "center" }}>
          {text(collection) ? `${text(collection)} records appear here.` : "Collection records appear here."}
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isList ? "1fr" : "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 14,
          }}
        >
          {records.slice(0, Math.max(1, Math.min(100, number(limit, 24)))).map((record, index) => {
            const key = record_key(record, index);
            const href = base ? `${base}/${encodeURIComponent(key)}` : "";
            const body = (
              <div
                style={{
                  padding: 18,
                  border: "1px solid var(--border)",
                  borderRadius: "var(--site-radius)",
                  background: "color-mix(in srgb, var(--site-bg) 94%, var(--site-text))",
                  height: "100%",
                }}
              >
                <h3 style={{ margin: 0, fontSize: 17 }}>{record_label(record, display)}</h3>
                {record.excerpt != null ? (
                  <p style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.6, color: "var(--muted-foreground)" }}>
                    {String(record.excerpt)}
                  </p>
                ) : null}
              </div>
            );
            return is_safe_href(href) ? (
              <a key={key} href={href} style={{ color: "inherit", textDecoration: "none", display: "block" }}>
                {body}
              </a>
            ) : (
              <div key={key}>{body}</div>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface CollectionDetailProps extends BaseProps {
  collection?: string;
  fields?: string;
}

export function CollectionDetail({ id, collection, fields, __runtime, style }: CollectionDetailProps) {
  const css = style_to_css(id, style);
  const record = __runtime?.record ?? null;
  const allowed = String(fields ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const entries = record
    ? Object.entries(record).filter(([key]) => allowed.length === 0 || allowed.includes(key))
    : [];
  return (
    <section data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {record ? (
        <dl style={{ display: "grid", gap: 10, margin: 0 }}>
          {entries.map(([key, value]) => (
            <div key={key} style={{ display: "grid", gridTemplateColumns: "minmax(120px, 0.4fr) 1fr", gap: 12, borderBottom: "1px solid var(--border)", paddingBottom: 8 }}>
              <dt style={{ fontSize: 13, color: "var(--muted-foreground)", textTransform: "capitalize" }}>{key.replaceAll("_", " ")}</dt>
              <dd style={{ margin: 0 }}>{String(value ?? "—")}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div style={{ padding: 24, border: "1px dashed var(--border)", borderRadius: "var(--site-radius)", color: "var(--muted-foreground)", textAlign: "center" }}>
          {text(collection) ? `${text(collection)} detail appears here.` : "Collection detail appears here."}
        </div>
      )}
    </section>
  );
}

interface PostListProps extends BaseProps {
  title?: string;
  collection?: string;
  limit?: number;
  showImage?: boolean;
  showExcerpt?: boolean;
  items?: Array<Record<string, unknown>>;
}

export function PostList({ id, title, collection, limit, showImage, showExcerpt, items, __runtime, style }: PostListProps) {
  const css = style_to_css(id, style);
  const allRecords = __runtime?.records?.length ? __runtime.records : list_items(items);
  const records = allRecords.slice(0, Math.max(1, Math.min(50, number(limit, 10))));
  return (
    <section data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {text(title) ? (
        <h2 style={{ margin: "0 0 16px", fontSize: "clamp(1.5rem, 3vw, 2.2rem)", letterSpacing: "-0.02em" }}>{text(title)}</h2>
      ) : null}
      {records.length === 0 ? (
        <div style={{ padding: 24, border: "1px dashed var(--border)", borderRadius: "var(--site-radius)", color: "var(--muted-foreground)", textAlign: "center" }}>
          {text(collection) ? `${text(collection)} posts appear here.` : "Posts appear here."}
        </div>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {records.map((record, index) => {
            const key = record_key(record, index);
            return (
              <article key={key} style={{ display: "grid", gridTemplateColumns: showImage ? "minmax(0, 220px) 1fr" : "1fr", gap: 16, padding: 16, border: "1px solid var(--border)", borderRadius: "var(--site-radius)" }}>
                {showImage && record.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={String(record.image)} alt="" loading="lazy" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: "var(--site-radius)" }} />
                ) : null}
                <div>
                  <h3 style={{ margin: 0, fontSize: 18 }}>{record_label(record)}</h3>
                  {showExcerpt && record.excerpt != null ? (
                    <p style={{ margin: "6px 0 0", lineHeight: 1.6, color: "var(--muted-foreground)" }}>{String(record.excerpt)}</p>
                  ) : null}
                  {record.published_at != null ? (
                    <p style={{ margin: "8px 0 0", fontSize: 11, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--muted-foreground)" }}>
                      {String(record.published_at)}
                    </p>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface SearchFormProps extends BaseProps {
  action?: string;
  collection?: string;
  placeholder?: string;
}

export function SearchForm({ id, action, collection, placeholder, style }: SearchFormProps) {
  const css = style_to_css(id, style);
  return (
    <form
      data-site-widget={id}
      className={widget_class(style)}
      action={is_safe_href(action) || "#"}
      method="get"
      style={{ display: "flex", gap: 8 }}
    >
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {collection ? <input type="hidden" name="collection" value={collection} /> : null}
      <input
        type="search"
        name="q"
        placeholder={text(placeholder)}
        aria-label="Search"
        style={{ flex: 1, padding: "11px 14px", border: "1px solid var(--border)", borderRadius: "var(--site-button-radius)", background: "var(--site-bg)", color: "var(--site-text)" }}
      />
      <button
        type="submit"
        style={{ padding: "11px 18px", border: 0, borderRadius: "var(--site-button-radius)", background: "var(--site-primary)", color: "var(--site-bg)", fontWeight: 600 }}
      >
        Search
      </button>
    </form>
  );
}

type BreadcrumbsProps = BaseProps;

export function Breadcrumbs({ id, __runtime, style }: BreadcrumbsProps) {
  const css = style_to_css(id, style);
  const path = text(__runtime?.path, "/");
  const segments = path.split("/").filter(Boolean);
  return (
    <nav data-site-widget={id} className={widget_class(style)} aria-label="Breadcrumb">
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <ol style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: 0, padding: 0, listStyle: "none", fontSize: 13, color: "var(--muted-foreground)" }}>
        <li>
          <a href="/" style={{ color: "inherit" }}>Home</a>
        </li>
        {segments.map((segment, index) => {
          const href = `/${segments.slice(0, index + 1).join("/")}`;
          return (
            <li key={href} style={{ display: "flex", gap: 6 }}>
              <span>/</span>
              <a href={href} style={{ color: "inherit" }}>{segment}</a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
