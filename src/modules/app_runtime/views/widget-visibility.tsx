"use client";

import type { ReactNode } from "react";
import type { WidgetVisibilityCondition } from "../widget-manifest";
import { useWidgetState } from "./widget-state";

function matches(value: unknown, condition: WidgetVisibilityCondition): boolean {
  const text = value === null || value === undefined ? "" : String(value);
  switch (condition.operator) {
    case "eq":
      return text === (condition.value ?? "");
    case "neq":
      return text !== (condition.value ?? "");
    case "contains":
      return text.includes(condition.value ?? "");
    case "empty":
      return text === "";
    case "not_empty":
      return text !== "";
    default:
      return true;
  }
}

export function WidgetVisibility({
  condition,
  children,
}: {
  condition: WidgetVisibilityCondition;
  children: ReactNode;
}) {
  const { state } = useWidgetState();
  if (!condition.key || !matches(state[condition.key], condition)) {
    return null;
  }
  return <>{children}</>;
}
