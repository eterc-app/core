import {
  align_style,
  is_safe_href,
  list_items,
  number,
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

interface HeroProps extends BaseProps {
  eyebrow?: string;
  heading?: string;
  subheading?: string;
  image?: string;
  imageAlt?: string;
  ctaLabel?: string;
  ctaHref?: string;
  ctaLabel2?: string;
  ctaHref2?: string;
  align?: "left" | "center" | "right";
  background?: string;
}

export function Hero({
  id,
  eyebrow,
  heading,
  subheading,
  image,
  imageAlt,
  ctaLabel,
  ctaHref,
  ctaLabel2,
  ctaHref2,
  align,
  background,
  style,
}: HeroProps) {
  const css = style_to_css(id, { ...style, background: background ?? style?.background });
  const centered = align === "center";
  return (
    <section
      data-site-widget={id}
      className={widget_class(style)}
      style={{ padding: "clamp(32px, 6vw, 72px) 0" }}
    >
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        style={{
          width: "100%",
          maxWidth: "var(--site-container)",
          marginInline: "auto",
          paddingInline: "clamp(16px, 4vw, 32px)",
          display: "grid",
          gridTemplateColumns: image ? "minmax(0, 1.1fr) minmax(0, 0.9fr)" : "1fr",
          gap: "clamp(24px, 5vw, 56px)",
          alignItems: "center",
          textAlign: centered ? "center" : "left",
        }}
      >
        <div style={{ display: "grid", gap: 18, justifyItems: centered ? "center" : "start" }}>
          {text(eyebrow) ? (
            <p
              style={{
                margin: 0,
                fontSize: 11,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: "var(--site-accent)",
                fontWeight: 700,
              }}
            >
              {text(eyebrow)}
            </p>
          ) : null}
          <h1
            style={{
              margin: 0,
              fontSize: "clamp(2.2rem, 5.4vw, 4.2rem)",
              lineHeight: 1.04,
              letterSpacing: "-0.03em",
              fontWeight: 700,
              fontFamily: "var(--site-heading-font)",
            }}
          >
            {text(heading, "A site you can build visually")}
          </h1>
          {text(subheading) ? (
            <p style={{ margin: 0, fontSize: "clamp(1rem, 1.6vw, 1.2rem)", lineHeight: 1.7, color: "var(--muted-foreground)", maxWidth: 620 }}>
              {text(subheading)}
            </p>
          ) : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: centered ? "center" : "flex-start" }}>
            {is_safe_href(ctaHref) && text(ctaLabel) ? (
              <a
                href={is_safe_href(ctaHref)}
                style={{
                  display: "inline-flex",
                  padding: "12px 20px",
                  borderRadius: "var(--site-button-radius)",
                  background: "var(--site-primary)",
                  color: "var(--site-bg)",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                {text(ctaLabel)}
              </a>
            ) : null}
            {is_safe_href(ctaHref2) && text(ctaLabel2) ? (
              <a
                href={is_safe_href(ctaHref2)}
                style={{
                  display: "inline-flex",
                  padding: "12px 20px",
                  borderRadius: "var(--site-button-radius)",
                  border: "1px solid var(--site-primary)",
                  color: "var(--site-primary)",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                {text(ctaLabel2)}
              </a>
            ) : null}
          </div>
        </div>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={text(imageAlt)}
            loading="lazy"
            style={{ width: "100%", height: "auto", borderRadius: "var(--site-radius)", display: "block" }}
          />
        ) : null}
      </div>
    </section>
  );
}

interface CTAProps extends BaseProps {
  heading?: string;
  text?: string;
  label?: string;
  href?: string;
  background?: string;
  align?: "left" | "center" | "right";
}

export function CTA({ id, heading, text: body, label, href, background, align, style }: CTAProps) {
  const css = style_to_css(id, { ...style, background: background ?? style?.background });
  return (
    <section data-site-widget={id} className={widget_class(style)} style={{ padding: "clamp(32px, 6vw, 64px) 0" }}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        style={{
          maxWidth: "var(--site-container)",
          marginInline: "auto",
          paddingInline: "clamp(16px, 4vw, 32px)",
          textAlign: align_style(align),
          display: "grid",
          gap: 14,
          justifyItems: align === "center" ? "center" : align === "right" ? "end" : "start",
        }}
      >
        <h2 style={{ margin: 0, fontSize: "clamp(1.8rem, 3.4vw, 2.8rem)", letterSpacing: "-0.02em" }}>
          {text(heading, "Ready to get started?")}
        </h2>
        {text(body) ? <p style={{ margin: 0, color: "var(--muted-foreground)", lineHeight: 1.7, maxWidth: 680 }}>{text(body)}</p> : null}
        {is_safe_href(href) && text(label) ? (
          <a
            href={is_safe_href(href)}
            style={{
              display: "inline-flex",
              marginTop: 6,
              padding: "12px 20px",
              borderRadius: "var(--site-button-radius)",
              background: "var(--site-primary)",
              color: "var(--site-bg)",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            {text(label)}
          </a>
        ) : null}
      </div>
    </section>
  );
}

interface FeatureGridProps extends BaseProps {
  items?: Array<Record<string, unknown>>;
  columns?: number;
}

export function FeatureGrid({ id, items, columns, style }: FeatureGridProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  const cols = Math.max(1, Math.min(4, number(columns, 3)));
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 18 }}>
        {entries.map((item, index) => (
          <div
            key={index}
            style={{
              padding: 22,
              border: "1px solid var(--border)",
              borderRadius: "var(--site-radius)",
              background: "color-mix(in srgb, var(--site-bg) 94%, var(--site-text))",
              display: "grid",
              gap: 10,
            }}
          >
            <span
              style={{
                width: 40,
                height: 40,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 10,
                background: "color-mix(in srgb, var(--site-accent) 12%, transparent)",
                color: "var(--site-accent)",
              }}
            >
              <SiteIcon name={text(item.icon, "sparkles")} size={20} />
            </span>
            <h3 style={{ margin: 0, fontSize: 17, letterSpacing: "-0.01em" }}>{text(item.title, "Feature")}</h3>
            <p style={{ margin: 0, lineHeight: 1.6, color: "var(--muted-foreground)", fontSize: 14 }}>{text(item.text)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

interface StatsProps extends BaseProps {
  items?: Array<Record<string, unknown>>;
  columns?: number;
}

export function Stats({ id, items, columns, style }: StatsProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  const cols = Math.max(1, Math.min(4, number(columns, 3)));
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 18 }}>
        {entries.map((item, index) => (
          <div key={index} style={{ textAlign: "center", padding: "18px 12px", border: "1px solid var(--border)", borderRadius: "var(--site-radius)" }}>
            <p style={{ margin: 0, fontSize: "clamp(1.8rem, 3vw, 2.6rem)", fontWeight: 700, color: "var(--site-accent)", letterSpacing: "-0.03em" }}>
              {text(item.value, "0")}
            </p>
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--muted-foreground)" }}>{text(item.label)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

interface TestimonialProps extends BaseProps {
  quote?: string;
  author?: string;
  role?: string;
  avatar?: string;
}

export function Testimonial({ id, quote, author, role, avatar, style }: TestimonialProps) {
  const css = style_to_css(id, style);
  return (
    <figure
      data-site-widget={id}
      className={widget_class(style)}
      style={{
        margin: 0,
        padding: "clamp(20px, 4vw, 32px)",
        border: "1px solid var(--border)",
        borderRadius: "var(--site-radius)",
        background: "color-mix(in srgb, var(--site-bg) 94%, var(--site-text))",
        display: "grid",
        gap: 16,
      }}
    >
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <blockquote style={{ margin: 0, fontSize: "clamp(1.1rem, 2vw, 1.4rem)", lineHeight: 1.6 }}>
        “{text(quote, "This changed how we work.")}”
      </blockquote>
      <figcaption style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt={text(author)} style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover" }} />
        ) : null}
        <span>
          <span style={{ display: "block", fontWeight: 600 }}>{text(author, "Customer")}</span>
          {text(role) ? <span style={{ display: "block", fontSize: 13, color: "var(--muted-foreground)" }}>{text(role)}</span> : null}
        </span>
      </figcaption>
    </figure>
  );
}

interface FAQProps extends BaseProps {
  items?: Array<Record<string, unknown>>;
  openFirst?: boolean;
}

export function FAQ({ id, items, openFirst, style }: FAQProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  return (
    <div data-site-widget={id} className={widget_class(style)} style={{ display: "grid", gap: 10 }}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {entries.map((item, index) => (
        <details
          key={index}
          open={Boolean(openFirst) && index === 0}
          style={{ border: "1px solid var(--border)", borderRadius: "var(--site-radius)", padding: "14px 16px" }}
        >
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>{text(item.question, "Question")}</summary>
          <p style={{ margin: "10px 0 0", lineHeight: 1.7, color: "var(--muted-foreground)" }}>{text(item.answer)}</p>
        </details>
      ))}
    </div>
  );
}

interface TabsProps extends BaseProps {
  items?: Array<Record<string, unknown>>;
}

export function Tabs({ id, items, style }: TabsProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  return (
    <div data-site-widget={id} className={widget_class(style)} style={{ display: "grid", gap: 10 }}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {entries.map((item, index) => (
        <details
          key={index}
          open={index === 0}
          style={{ border: "1px solid var(--border)", borderRadius: "var(--site-radius)", padding: "14px 16px" }}
        >
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>{text(item.label, `Tab ${index + 1}`)}</summary>
          <div
            style={{ marginTop: 10, lineHeight: 1.7 }}
            dangerouslySetInnerHTML={{ __html: sanitize_site_html(item.html) }}
          />
        </details>
      ))}
    </div>
  );
}

interface PricingProps extends BaseProps {
  items?: Array<Record<string, unknown>>;
  columns?: number;
}

export function Pricing({ id, items, columns, style }: PricingProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  const cols = Math.max(1, Math.min(4, number(columns, 3)));
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 18 }}>
        {entries.map((item, index) => (
          <div
            key={index}
            style={{
              padding: 24,
              border: item.highlighted ? "2px solid var(--site-accent)" : "1px solid var(--border)",
              borderRadius: "var(--site-radius)",
              display: "grid",
              gap: 12,
              background: "color-mix(in srgb, var(--site-bg) 94%, var(--site-text))",
            }}
          >
            <h3 style={{ margin: 0, fontSize: 17 }}>{text(item.name, "Plan")}</h3>
            <p style={{ margin: 0, display: "flex", alignItems: "baseline", gap: 6 }}>
              <span style={{ fontSize: 32, fontWeight: 700, letterSpacing: "-0.03em" }}>{text(item.price, "$0")}</span>
              <span style={{ fontSize: 13, color: "var(--muted-foreground)" }}>{text(item.period, "/mo")}</span>
            </p>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8, color: "var(--muted-foreground)", fontSize: 14 }}>
              {String(item.features ?? "")
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean)
                .map((line, lineIndex) => (
                  <li key={lineIndex}>{line}</li>
                ))}
            </ul>
            {is_safe_href(item.href) && text(item.label) ? (
              <a
                href={is_safe_href(item.href)}
                style={{
                  display: "inline-flex",
                  justifyContent: "center",
                  padding: "11px 18px",
                  borderRadius: "var(--site-button-radius)",
                  background: item.highlighted ? "var(--site-accent)" : "var(--site-primary)",
                  color: "var(--site-bg)",
                  fontWeight: 600,
                  textDecoration: "none",
                  marginTop: 4,
                }}
              >
                {text(item.label)}
              </a>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

interface TeamProps extends BaseProps {
  items?: Array<Record<string, unknown>>;
  columns?: number;
}

export function Team({ id, items, columns, style }: TeamProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  const cols = Math.max(1, Math.min(4, number(columns, 3)));
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 18 }}>
        {entries.map((item, index) => (
          <div key={index} style={{ display: "grid", gap: 10 }}>
            {item.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={text(item.image)}
                alt={text(item.name)}
                loading="lazy"
                style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover", borderRadius: "var(--site-radius)" }}
              />
            ) : (
              <div style={{ width: "100%", aspectRatio: "1 / 1", background: "var(--surface-subtle)", borderRadius: "var(--site-radius)" }} />
            )}
            <div>
              <p style={{ margin: 0, fontWeight: 600 }}>{text(item.name, "Name")}</p>
              {text(item.role) ? <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--muted-foreground)" }}>{text(item.role)}</p> : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface LogoCloudProps extends BaseProps {
  items?: Array<Record<string, unknown>>;
  columns?: number;
}

export function LogoCloud({ id, items, columns, style }: LogoCloudProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  const cols = Math.max(1, Math.min(6, number(columns, 4)));
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 18, alignItems: "center" }}>
        {entries.map((item, index) => {
          const src = text(item.src);
          const image = src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={text(item.alt)} loading="lazy" style={{ width: "100%", maxHeight: 48, objectFit: "contain", opacity: 0.75 }} />
          ) : (
            <span style={{ fontSize: 13, color: "var(--muted-foreground)" }}>Logo</span>
          );
          const href = is_safe_href(item.href);
          return href ? (
            <a key={index} href={href} style={{ display: "flex", justifyContent: "center" }}>
              {image}
            </a>
          ) : (
            <div key={index} style={{ display: "flex", justifyContent: "center" }}>
              {image}
            </div>
          );
        })}
      </div>
    </div>
  );
}
