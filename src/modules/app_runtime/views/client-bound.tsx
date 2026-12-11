"use client";

import { resolve_state_bindings } from "../bindings";
import { useWidgetState } from "./widget-state";

export function BoundText({
  value,
  className,
}: {
  value: unknown;
  className?: string;
}) {
  const { state } = useWidgetState();
  const resolved = resolve_state_bindings(value, state);
  return <span className={className}>{String(resolved ?? "")}</span>;
}
