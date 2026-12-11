"use client";

import type { ReactNode } from "react";
import type { WidgetEventAction } from "../widget-manifest";
import { useWidgetAction } from "./widget-action-runtime";

export function WidgetEventSurface({
  action,
  errorAction,
  appSlug,
  pageSlug,
  basePath,
  apiBase,
  csrfToken,
  children,
}: {
  action: WidgetEventAction;
  errorAction?: WidgetEventAction | null;
  appSlug: string;
  pageSlug: string;
  basePath: string;
  apiBase: string;
  csrfToken: string;
  children: ReactNode;
}) {
  const { busy, run } = useWidgetAction({
    appSlug,
    pageSlug,
    basePath,
    apiBase,
    csrfToken,
    onError: errorAction,
  });

  return (
    <div
      role="button"
      tabIndex={0}
      aria-busy={busy || undefined}
      className={busy ? "cursor-wait opacity-70" : "cursor-pointer"}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void run(action);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          void run(action);
        }
      }}
    >
      {children}
    </div>
  );
}
