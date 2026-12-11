"use client";

import { useWidgetState } from "./widget-state";

export function StateTextWidget({ text }: { text: string }) {
  const { state } = useWidgetState();
  const rendered = text.replace(
    /\{\{\s*(?:state\.)?([A-Za-z0-9_]+)\s*\}\}/g,
    (_, key: string) => {
      const value = state[key];
      return value === null || value === undefined ? "" : String(value);
    }
  );
  return (
    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
      {rendered}
    </p>
  );
}
