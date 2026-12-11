"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { WidgetEventAction } from "../widget-manifest";
import { useWidgetAction } from "./widget-action-runtime";

export function WidgetLoadEvent({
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
  const { run } = useWidgetAction({
    appSlug,
    pageSlug,
    basePath,
    apiBase,
    csrfToken,
    onError: errorAction,
  });
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    void run(action);
    // The action is intentionally captured once for the initial widget load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{children}</>;
}
