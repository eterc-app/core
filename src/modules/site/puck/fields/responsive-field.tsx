/**
 * Responsive style fields.
 *
 * Puck stores the values as flat props (`padding`, `paddingTablet`,
 * `paddingMobile`) so the document stays comparable and the renderer can emit
 * one scoped stylesheet with real media queries. This keeps server rendering
 * deterministic and avoids a client-only style engine.
 */

export interface ResponsiveTextFieldOptions {
  label: string;
  key: string;
}

export function responsive_text_fields({
  label,
  key,
}: ResponsiveTextFieldOptions): Record<string, unknown> {
  return {
    [key]: { type: "text", label },
    [`${key}Tablet`]: { type: "text", label: `${label} tablet` },
    [`${key}Mobile`]: { type: "text", label: `${label} mobile` },
  };
}

export function responsive_number_fields({
  label,
  key,
  min,
  max,
  step,
}: ResponsiveTextFieldOptions & {
  min?: number;
  max?: number;
  step?: number;
}): Record<string, unknown> {
  return {
    [key]: { type: "number", label, min, max, step },
    [`${key}Tablet`]: { type: "number", label: `${label} tablet`, min, max, step },
    [`${key}Mobile`]: { type: "number", label: `${label} mobile`, min, max, step },
  };
}
