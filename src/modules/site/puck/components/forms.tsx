import {
  style_to_css,
  text,
  widget_class,
  type SiteWidgetStyle,
} from "./styles";

interface BaseProps {
  id?: string;
  style?: SiteWidgetStyle;
}

interface FormProps extends BaseProps {
  title?: string;
  token?: string;
  note?: string;
}

export function Form({ id, title, token, note, style }: FormProps) {
  const css = style_to_css(id, style);
  const value = text(token);
  return (
    <section data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {text(title) ? (
        <h2 style={{ margin: "0 0 12px", fontSize: "clamp(1.4rem, 2.6vw, 2rem)", letterSpacing: "-0.02em" }}>
          {text(title)}
        </h2>
      ) : null}
      {value ? (
        <iframe
          src={`/f/${encodeURIComponent(value)}`}
          title={text(title, "Form")}
          style={{ width: "100%", minHeight: 480, border: "1px solid var(--border)", borderRadius: "var(--site-radius)", background: "var(--site-bg)" }}
        />
      ) : (
        <div style={{ padding: 24, border: "1px dashed var(--border)", borderRadius: "var(--site-radius)", color: "var(--muted-foreground)", textAlign: "center" }}>
          Form token
        </div>
      )}
      {text(note) ? (
        <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--muted-foreground)" }}>{text(note)}</p>
      ) : null}
    </section>
  );
}

interface NewsletterProps extends BaseProps {
  title?: string;
  token?: string;
  label?: string;
}

export function Newsletter({ id, title, token, label, style }: NewsletterProps) {
  const css = style_to_css(id, style);
  return (
    <section data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {text(title) ? (
        <h2 style={{ margin: "0 0 12px", fontSize: "clamp(1.3rem, 2.4vw, 1.8rem)", letterSpacing: "-0.02em" }}>
          {text(title)}
        </h2>
      ) : null}
      {text(token) ? (
        <iframe
          src={`/f/${encodeURIComponent(text(token))}`}
          title={text(title, "Newsletter")}
          style={{ width: "100%", minHeight: 220, border: "1px solid var(--border)", borderRadius: "var(--site-radius)", background: "var(--site-bg)" }}
        />
      ) : (
        <div style={{ display: "flex", gap: 8 }}>
          <input
            type="email"
            aria-label="Email"
            style={{ flex: 1, padding: "11px 14px", border: "1px solid var(--border)", borderRadius: "var(--site-button-radius)", background: "var(--site-bg)", color: "var(--site-text)" }}
          />
          <button
            type="button"
            style={{ padding: "11px 18px", border: 0, borderRadius: "var(--site-button-radius)", background: "var(--site-primary)", color: "var(--site-bg)", fontWeight: 600 }}
          >
            {text(label, "Subscribe")}
          </button>
        </div>
      )}
    </section>
  );
}
