import type { ReactNode } from "react";
import {
  number,
  style_to_css,
  text,
  widget_class,
  type SiteWidgetStyle,
} from "./styles";

type Slot = React.ComponentType<Record<string, unknown>> | ReactNode;

function render_slot(value: Slot | undefined): ReactNode {
  if (!value) return null;
  if (typeof value === "function") {
    const Component = value as React.ComponentType<Record<string, unknown>>;
    return <Component />;
  }
  if (Array.isArray(value)) return <>{value}</>;
  return null;
}

interface SectionProps {
  id?: string;
  content?: Slot;
  background?: string;
  maxWidth?: string;
  style?: SiteWidgetStyle;
}

export function Section({ id, content: Content, background, maxWidth, style }: SectionProps) {
  const css = style_to_css(id, { ...style, background: background ?? style?.background });
  return (
    <section data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        style={{
          width: "100%",
          maxWidth: maxWidth || "var(--site-container)",
          marginInline: "auto",
          paddingInline: "clamp(16px, 4vw, 32px)",
        }}
      >
        {render_slot(Content)}
      </div>
    </section>
  );
}

interface ColumnsProps {
  id?: string;
  left?: Slot;
  right?: Slot;
  gap?: string;
  stack?: boolean;
  style?: SiteWidgetStyle;
}

export function Columns({ id, left: Left, right: Right, gap, stack, style }: ColumnsProps) {
  const css = style_to_css(id, style);
  const stackCss = id
    ? `@media (max-width: 900px){[data-site-widget="${id.replace(/["\\]/g, "")}"] .eterc-columns{grid-template-columns:1fr!important}}`
    : "";
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <style dangerouslySetInnerHTML={{ __html: stackCss }} />
      <div
        className="eterc-columns"
        style={{
          display: "grid",
          gridTemplateColumns: stack ? "1fr" : "repeat(2, minmax(0, 1fr))",
          gap: gap || "24px",
          alignItems: "start",
        }}
      >
        <div>{render_slot(Left)}</div>
        <div>{render_slot(Right)}</div>
      </div>
    </div>
  );
}

interface GridProps {
  id?: string;
  content?: Slot;
  minWidth?: string;
  gap?: string;
  style?: SiteWidgetStyle;
}

export function Grid({ id, content: Content, minWidth, gap, style }: GridProps) {
  const css = style_to_css(id, style);
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(auto-fit, minmax(${minWidth || "240px"}, 1fr))`,
          gap: gap || "20px",
          alignItems: "stretch",
        }}
      >
        {render_slot(Content)}
      </div>
    </div>
  );
}

interface SpacerProps {
  id?: string;
  height?: number | string;
  style?: SiteWidgetStyle;
}

export function Spacer({ id, height, style }: SpacerProps) {
  const css = style_to_css(id, style);
  const value = typeof height === "string" ? height : `${Math.max(4, Math.min(320, number(height, 32)))}px`;
  return (
    <div data-site-widget={id} className={widget_class(style)} aria-hidden="true">
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div style={{ height: value }} />
    </div>
  );
}

interface DividerProps {
  id?: string;
  color?: string;
  thickness?: number | string;
  width?: string;
  style?: SiteWidgetStyle;
}

export function Divider({ id, color, thickness, width, style }: DividerProps) {
  const css = style_to_css(id, style);
  const line = typeof thickness === "string" ? thickness : `${Math.max(1, Math.min(16, number(thickness, 1)))}px`;
  return (
    <div data-site-widget={id} className={widget_class(style)}>
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <hr
        style={{
          border: 0,
          borderTop: `${line} solid ${text(color, "var(--border)")}`,
          width: width || "100%",
          margin: "0 auto",
        }}
      />
    </div>
  );
}
