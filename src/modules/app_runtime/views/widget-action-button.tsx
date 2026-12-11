"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WidgetEventAction } from "../widget-manifest";
import { useWidgetAction } from "./widget-action-runtime";
import { BoundText } from "./client-bound";

export function WidgetActionButton({
  label,
  href,
  action,
  errorAction,
  appSlug,
  pageSlug,
  basePath,
  apiBase,
  csrfToken,
}: {
  label: unknown;
  href: string;
  action: WidgetEventAction;
  errorAction?: WidgetEventAction | null;
  appSlug: string;
  pageSlug: string;
  basePath: string;
  apiBase: string;
  csrfToken: string;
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
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => void run(action)}
      disabled={busy}
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
      <BoundText value={label} />
    </Button>
  );
}
