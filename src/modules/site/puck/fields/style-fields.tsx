import { MediaField } from "./media-field";
import { LinkField } from "./link-field";
import { responsive_text_fields } from "./responsive-field";

export const imageField = {
  type: "custom",
  label: "Image",
  render: MediaField,
} as const;

export const linkField = {
  type: "custom",
  label: "Link",
  render: LinkField,
} as const;

export const styleField = {
  type: "object",
  label: "Style",
  collapsible: true,
  defaultExpanded: false,
  objectFields: {
    ...responsive_text_fields({ label: "Padding", key: "padding" }),
    margin: { type: "text", label: "Margin" },
    background: { type: "text", label: "Background" },
    color: { type: "text", label: "Text color" },
    ...responsive_text_fields({ label: "Font size", key: "fontSize" }),
    fontWeight: { type: "text", label: "Font weight" },
    lineHeight: { type: "text", label: "Line height" },
    letterSpacing: { type: "text", label: "Letter spacing" },
    textAlign: {
      type: "radio",
      label: "Text align",
      options: [
        { label: "Left", value: "left" },
        { label: "Center", value: "center" },
        { label: "Right", value: "right" },
      ],
    },
    border: { type: "text", label: "Border" },
    borderRadius: { type: "text", label: "Radius" },
    boxShadow: { type: "text", label: "Shadow" },
    maxWidth: { type: "text", label: "Max width" },
    opacity: { type: "number", label: "Opacity", min: 0, max: 1, step: 0.1 },
    hideOn: { type: "text", label: "Hide on (desktop, tablet, mobile)" },
    customClass: { type: "text", label: "Class" },
    customCss: {
      type: "textarea",
      label: "Custom CSS",
    },
  },
} as const;

export function withStyle<T extends Record<string, unknown>>(fields: T): T & { style: typeof styleField } {
  return { ...fields, style: styleField };
}
