"use client";

import { useState } from "react";
import { Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/ConfirmDialog";
import { Button } from "@/components/ui/button";

export function FlowActionButton({
  label,
  actionId,
  flowId,
  appSlug,
  pageSlug,
  collection,
  recordKey,
  confirmText,
  apiBase = "/api/xhr/app_runtime",
  csrfToken,
}: {
  label: string;
  actionId: string;
  flowId: string;
  appSlug: string;
  pageSlug: string;
  collection?: string;
  recordKey?: string;
  confirmText?: string;
  apiBase?: string;
  csrfToken: string;
}) {
  const [busy, setBusy] = useState(false);
  const { confirm, dialog } = useConfirm();
  const run = async () => {
    if (
      confirmText &&
      !(await confirm({
        title: label,
        description: confirmText,
        confirmLabel: "Run",
      }))
    ) {
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/data_action_run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-et-csrf": csrfToken,
        },
        body: JSON.stringify({
          action_id: actionId,
          flow_id: flowId,
          app: appSlug,
          page: pageSlug,
          collection,
          record_key: recordKey,
        }),
      });
      const envelope = (await response.json().catch(() => null)) as
        | { status?: string; data?: unknown; message?: string }
        | null;
      if (!response.ok || envelope?.status === "error") {
        throw new Error(
          envelope?.message || `The action failed (HTTP ${response.status}).`
        );
      }
      toast.success("Action completed.");
      window.location.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The action failed.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {dialog}
      <Button size="sm" variant="outline" onClick={() => void run()} disabled={busy}>
        {busy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Play className="size-4" />
        )}
        {label}
      </Button>
    </>
  );
}
