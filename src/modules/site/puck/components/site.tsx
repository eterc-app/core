import {
  is_safe_href,
  list_items,
  style_to_css,
  text,
  widget_class,
  type SiteWidgetStyle,
} from "./styles";

interface BaseProps {
  id?: string;
  style?: SiteWidgetStyle;
}

interface HeaderProps extends BaseProps {
  siteName?: string;
  logo?: string;
  items?: Array<Record<string, unknown>>;
  sticky?: boolean;
}

export function Header({ id, siteName, logo, items, sticky, style }: HeaderProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  return (
    <header
      data-site-widget={id}
      className={widget_class(style)}
      style={{
        position: sticky ? "sticky" : "relative",
        top: 0,
        zIndex: 30,
        borderBottom: "1px solid var(--border)",
        background: "color-mix(in srgb, var(--site-bg) 92%, transparent)",
        backdropFilter: "blur(10px)",
      }}
    >
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        style={{
          maxWidth: "var(--site-container)",
          marginInline: "auto",
          paddingInline: "clamp(16px, 4vw, 32px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          minHeight: 64,
        }}
      >
        <a href="/" style={{ display: "inline-flex", alignItems: "center", gap: 10, color: "inherit", textDecoration: "none", fontWeight: 700 }}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" style={{ height: 32, width: "auto" }} />
          ) : null}
          {text(siteName, "Website")}
        </a>
        <nav style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 14 }}>
          {entries.map((item, index) => {
            const href = is_safe_href(item.href);
            return href ? (
              <a key={index} href={href} style={{ color: "inherit", textDecoration: "none", opacity: 0.75 }}>
                {text(item.label, "Link")}
              </a>
            ) : null;
          })}
        </nav>
      </div>
    </header>
  );
}

interface FooterProps extends BaseProps {
  text?: string;
  items?: Array<Record<string, unknown>>;
}

export function Footer({ id, text: body, items, style }: FooterProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  return (
    <footer
      data-site-widget={id}
      className={widget_class(style)}
      style={{ borderTop: "1px solid var(--border)", marginTop: 48 }}
    >
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        style={{
          maxWidth: "var(--site-container)",
          marginInline: "auto",
          padding: "28px clamp(16px, 4vw, 32px)",
          display: "flex",
          flexWrap: "wrap",
          gap: 16,
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 13,
          color: "var(--muted-foreground)",
        }}
      >
        <span>{text(body, `© ${new Date().getFullYear()}`)}</span>
        <nav style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
          {entries.map((item, index) => {
            const href = is_safe_href(item.href);
            return href ? (
              <a key={index} href={href} style={{ color: "inherit" }}>
                {text(item.label, "Link")}
              </a>
            ) : null;
          })}
        </nav>
      </div>
    </footer>
  );
}
