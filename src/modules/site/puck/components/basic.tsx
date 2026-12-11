import {
  align_style,
  is_safe_href,
  list_items,
  number,
  safe_css_value,
  sanitize_site_html,
  style_to_css,
  text,
  widget_class,
  type SiteWidgetStyle,
} from "./styles";
import { SiteIcon } from "./icons";

interface BaseProps {
  id?: string;
  style?: SiteWidgetStyle;
}

interface HeadingProps extends BaseProps {
  text?: string;
  level?: number | string;
  align?: "left" | "center" | "right";
}

export function Heading({ id, text: value, level, align, style }: HeadingProps) {
  const tag = `h${Math.max(1, Math.min(6, number(level, 2)))}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  const Tag = tag;
  const css = style_to_css(id, style);
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <Tag
        style={{
          margin: 0,
          textAlign: align_style(align),
          fontSize: "clamp(1.6rem, 3.2vw, 2.5rem)",
          lineHeight: 1.15,
          letterSpacing: "-0.02em",
          fontWeight: 650,
          fontFamily: "var(--site-heading-font)",
        }}
      >
        {text(value, "Heading")}
      </Tag>
    </div>
  );
}

interface RichTextProps extends BaseProps {
  html?: string;
}

export function RichText({ id, html, style }: RichTextProps) {
  const css = style_to_css(id, style);
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        className="eterc-richtext"
        style={{ lineHeight: 1.7, fontSize: "1.0625rem" }}
        dangerouslySetInnerHTML={{ __html: sanitize_site_html(html) }}
      />
    </div>
  );
}

interface ImageProps extends BaseProps {
  src?: string;
  alt?: string;
  caption?: string;
  href?: string;
}

export function Image({ id, src, alt, caption, href, style }: ImageProps) {
  const css = style_to_css(id, style);
  const link = is_safe_href(href);
  const picture = src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={text(alt)}
      style={{ width: "100%", height: "auto", display: "block", borderRadius: "var(--site-radius)" }}
      loading="lazy"
    />
  ) : (
    <div
      style={{
        minHeight: 220,
        display: "grid",
        placeItems: "center",
        border: "1px dashed var(--border)",
        borderRadius: "var(--site-radius)",
        color: "var(--muted-foreground)",
        fontSize: 13,
      }}
    >
      Image
    </div>
  );
  return (
    <figure data-site-widget={id} className={widget_class(style)} style={{ margin: 0 }}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {link ? (
        <a href={link} style={{ display: "block" }}>
          {picture}
        </a>
      ) : (
        picture
      )}
      {text(caption) ? (
        <figcaption style={{ marginTop: 8, fontSize: 12, color: "var(--muted-foreground)" }}>
          {text(caption)}
        </figcaption>
      ) : null}
    </figure>
  );
}

interface ButtonProps extends BaseProps {
  label?: string;
  href?: string;
  variant?: "primary" | "secondary" | "ghost";
  align?: "left" | "center" | "right";
}

export function Button({ id, label, href, variant, align, style }: ButtonProps) {
  const css = style_to_css(id, style);
  const link = is_safe_href(href) || "#";
  const kind = variant === "secondary" || variant === "ghost" ? variant : "primary";
  const palettes = {
    primary: { background: "var(--site-primary)", color: "var(--site-bg)", border: "1px solid var(--site-primary)" },
    secondary: { background: "transparent", color: "var(--site-primary)", border: "1px solid var(--site-primary)" },
    ghost: { background: "transparent", color: "inherit", border: "1px solid transparent" },
  } as const;
  return (
    <div
      data-site-widget={id}
      className={widget_class(style)}
      style={{ textAlign: align_style(align) }}
    >
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <a
        href={link}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          padding: "12px 20px",
          borderRadius: "var(--site-button-radius)",
          fontWeight: 600,
          fontSize: 15,
          textDecoration: "none",
          ...palettes[kind],
        }}
      >
        {text(label, "Learn more")}
      </a>
    </div>
  );
}

interface IconProps extends BaseProps {
  name?: string;
  size?: number;
  color?: string;
  label?: string;
  align?: "left" | "center" | "right";
}

export function Icon({ id, name, size, color, label, align, style }: IconProps) {
  const css = style_to_css(id, style);
  return (
    <div
      data-site-widget={id}
      className={widget_class(style)}
      style={{ textAlign: align_style(align) }}
      aria-label={text(label)}
    >
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <SiteIcon name={name} size={number(size, 24)} color={safe_css_value(color, "color") || undefined} />
    </div>
  );
}

interface ListProps extends BaseProps {
  items?: Array<Record<string, unknown>>;
  ordered?: boolean;
}

export function List({ id, items, ordered, style }: ListProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  const Tag = ordered ? "ol" : "ul";
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <Tag style={{ margin: 0, paddingLeft: 22, lineHeight: 1.8 }}>
        {entries.map((item, index) => (
          <li key={index}>{text(item.text)}</li>
        ))}
      </Tag>
    </div>
  );
}

interface QuoteProps extends BaseProps {
  quote?: string;
  cite?: string;
}

export function Quote({ id, quote, cite, style }: QuoteProps) {
  const css = style_to_css(id, style);
  return (
    <blockquote
      data-site-widget={id}
      className={widget_class(style)}
      style={{
        margin: 0,
        padding: "18px 22px",
        borderLeft: "3px solid var(--site-accent)",
        background: "color-mix(in srgb, var(--site-accent) 6%, transparent)",
        borderRadius: "var(--site-radius)",
      }}
    >
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <p style={{ margin: 0, fontSize: 18, lineHeight: 1.6 }}>{text(quote, "A memorable quote.")}</p>
      {text(cite) ? (
        <footer style={{ marginTop: 10, fontSize: 13, color: "var(--muted-foreground)" }}>{text(cite)}</footer>
      ) : null}
    </blockquote>
  );
}

interface HtmlProps extends BaseProps {
  html?: string;
}

export function Html({ id, html, style }: HtmlProps) {
  const css = style_to_css(id, style);
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div dangerouslySetInnerHTML={{ __html: sanitize_site_html(html) }} />
    </div>
  );
}
