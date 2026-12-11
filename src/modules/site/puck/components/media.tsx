import {
  is_safe_href,
  list_items,
  number,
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

interface GalleryProps extends BaseProps {
  items?: Array<Record<string, unknown>>;
  columns?: number;
  gap?: string;
}

export function Gallery({ id, items, columns, gap, style }: GalleryProps) {
  const css = style_to_css(id, style);
  const entries = list_items(items);
  const cols = Math.max(1, Math.min(6, number(columns, 3)));
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {entries.length === 0 ? (
        <div style={{ padding: 24, border: "1px dashed var(--border)", borderRadius: "var(--site-radius)", textAlign: "center", color: "var(--muted-foreground)" }}>
          Gallery
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: gap || "12px" }}>
          {entries.map((item, index) => {
            const src = text(item.src);
            return (
              <figure key={index} style={{ margin: 0 }}>
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={src}
                    alt={text(item.alt)}
                    loading="lazy"
                    style={{ width: "100%", height: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: "var(--site-radius)", display: "block" }}
                  />
                ) : (
                  <div style={{ aspectRatio: "4 / 3", background: "var(--surface-subtle)", borderRadius: "var(--site-radius)" }} />
                )}
                {text(item.caption) ? (
                  <figcaption style={{ marginTop: 6, fontSize: 12, color: "var(--muted-foreground)" }}>
                    {text(item.caption)}
                  </figcaption>
                ) : null}
              </figure>
            );
          })}
        </div>
      )}
    </div>
  );
}

function embed_url(provider: unknown, url: unknown): { kind: "iframe" | "video"; src: string } | null {
  const value = text(url);
  if (!value) return null;
  try {
    const parsed = new URL(value, "https://example.invalid");
    const host = parsed.hostname.replace(/^www\./, "");
    const source = String(provider ?? "youtube");
    if (source === "youtube" && (host === "youtube.com" || host === "youtu.be" || host === "m.youtube.com")) {
      const id = host === "youtu.be" ? parsed.pathname.slice(1) : parsed.searchParams.get("v");
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { kind: "iframe", src: `https://www.youtube.com/embed/${id}` };
      }
    }
    if (source === "vimeo" && (host === "vimeo.com" || host === "player.vimeo.com")) {
      const id = parsed.pathname.split("/").filter(Boolean).pop() ?? "";
      if (/^\d+$/.test(id)) {
        return { kind: "iframe", src: `https://player.vimeo.com/video/${id}` };
      }
    }
    if (source === "mp4" && /^https?:\/\//i.test(value) && /\.(mp4|webm|ogg)(\?|$)/i.test(value)) {
      return { kind: "video", src: value };
    }
  } catch {
    return null;
  }
  return null;
}

interface VideoProps extends BaseProps {
  provider?: "youtube" | "vimeo" | "mp4";
  url?: string;
  poster?: string;
  ratio?: string;
}

export function Video({ id, provider, url, poster, ratio, style }: VideoProps) {
  const css = style_to_css(id, style);
  const embed = embed_url(provider, url);
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: ratio || "16 / 9",
          background: "var(--surface-inverted)",
          borderRadius: "var(--site-radius)",
          overflow: "hidden",
        }}
      >
        {embed?.kind === "iframe" ? (
          <iframe
            src={embed.src}
            title="Video"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
          />
        ) : embed?.kind === "video" ? (
          <video
            src={embed.src}
            poster={poster || undefined}
            controls
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "var(--site-bg)", fontSize: 13 }}>
            Video
          </div>
        )}
      </div>
    </div>
  );
}

interface IconBoxProps extends BaseProps {
  icon?: string;
  title?: string;
  text?: string;
  href?: string;
}

export function IconBox({ id, icon, title, text: body, href, style }: IconBoxProps) {
  const css = style_to_css(id, style);
  const link = is_safe_href(href);
  const content = (
    <div
      style={{
        padding: 24,
        border: "1px solid var(--border)",
        borderRadius: "var(--site-radius)",
        background: "color-mix(in srgb, var(--site-bg) 94%, var(--site-text))",
        display: "grid",
        gap: 12,
        height: "100%",
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 44,
          height: 44,
          borderRadius: 12,
          background: "color-mix(in srgb, var(--site-accent) 12%, transparent)",
          color: "var(--site-accent)",
        }}
      >
        <SiteIcon name={icon} size={22} />
      </span>
      <h3 style={{ margin: 0, fontSize: 18, letterSpacing: "-0.01em" }}>{text(title, "Feature")}</h3>
      <p style={{ margin: 0, lineHeight: 1.6, color: "var(--muted-foreground)" }}>{text(body)}</p>
    </div>
  );
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {link ? (
        <a href={link} style={{ display: "block", color: "inherit", textDecoration: "none" }}>
          {content}
        </a>
      ) : (
        content
      )}
    </div>
  );
}
