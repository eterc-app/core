import type { ComponentData, Config } from "@puckeditor/core";
import type { ReactNode } from "react";
import { WEBSITE_COMPONENTS } from "./components";

function is_component_data(value: unknown): value is ComponentData {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    typeof (value as { type?: unknown }).type === "string" &&
    typeof (value as { props?: unknown }).props === "object"
  );
}

function render_node(node: ComponentData): ReactNode {
  const definition = WEBSITE_COMPONENTS[node.type as keyof typeof WEBSITE_COMPONENTS];
  if (!definition) return null;
  const Component = definition.render as (props: Record<string, unknown>) => ReactNode;
  const props = normalize_slots((node.props ?? {}) as Record<string, unknown>);
  return <Component key={String((node.props as { id?: string })?.id ?? node.type)} {...props} />;
}

function normalize_slots(props: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = { ...props };
  for (const [key, value] of Object.entries(output)) {
    if (Array.isArray(value) && value.some(is_component_data)) {
      output[key] = value.filter(is_component_data).map((child) => render_node(child));
    }
  }
  return output;
}

/**
 * Server-side render config.
 *
 * `Render` passes slot values as component arrays, while the editor passes them
 * as React components. This config normalizes arrays into rendered React nodes
 * and leaves editor components untouched, so the same component functions work
 * in both environments.
 *
 * Only component renderers are included. Client-only field UI (media picker,
 * collection picker) is deliberately absent, keeping the editor bundle out of
 * the public route.
 */
export const renderConfig = {
  components: Object.fromEntries(
    Object.entries(WEBSITE_COMPONENTS).map(([name, definition]) => [
      name,
      {
        label: definition.label,
        defaultProps: definition.defaultProps,
        render: (props: Record<string, unknown>) => {
          const Component = definition.render as (
            props: Record<string, unknown>
          ) => ReactNode;
          return <Component {...normalize_slots(props)} />;
        },
        fields: {},
      },
    ])
  ),
} as unknown as Config;
