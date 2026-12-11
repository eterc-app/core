"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { WidgetEventAction } from "../widget-manifest";
import { useWidgetState } from "./widget-state";

interface QueryEnvelope {
  status?: string;
  data?: { total?: number; count?: number };
  message?: string;
}

export function useWidgetAction({
  appSlug,
  pageSlug,
  basePath,
  apiBase,
  csrfToken,
  onError,
}: {
  appSlug: string;
  pageSlug: string;
  basePath: string;
  apiBase: string;
  csrfToken: string;
  onError?: WidgetEventAction | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const { state, setValue, openOverlay, closeOverlay } = useWidgetState();

  const run = async (action: WidgetEventAction) => {
    if (action.type === "page") {
      if (action.page) router.push(`${basePath}/${action.page}`);
      return;
    }
    if (action.type === "url") {
      if (!action.url) return;
      if (/^(?:https?:)?\/\//.test(action.url)) {
        window.open(action.url, "_blank", "noopener,noreferrer");
      } else {
        router.push(action.url);
      }
      return;
    }
    if (action.type === "toast") {
      toast.success(action.message || "Done");
      return;
    }
    if (action.type === "set_state") {
      if (action.key) setValue(action.key, action.value ?? "");
      return;
    }
    if (action.type === "overlay") {
      if (action.target) openOverlay(action.target);
      return;
    }
    if (action.type === "close_overlay") {
      closeOverlay();
      return;
    }
    if (action.type === "capability" || action.type === "action") {
      const method =
        action.type === "capability" ? "data_capability_run" : "data_action_run";
      setBusy(true);
      try {
        const response = await fetch(`${apiBase}/${method}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-et-csrf": csrfToken,
          },
          body: JSON.stringify({
            app: appSlug,
            page: pageSlug,
            capability: action.capability,
            input: action.input ?? {},
            action_id: action.action_id,
            flow_id: action.flow_id,
            collection: action.collection,
            record_key: action.record_key,
            state,
          }),
        });
        const envelope = (await response.json().catch(() => null)) as
          | QueryEnvelope
          | null;
        if (!response.ok || envelope?.status === "error") {
          throw new Error(
            envelope?.message || `The action failed (HTTP ${response.status}).`
          );
        }
        toast.success(action.message || "Done");
      } catch (error) {
        if (onError && onError.type !== action.type) {
          await run(onError);
        } else {
          toast.error(
            error instanceof Error ? error.message : "Could not run the action."
          );
        }
      } finally {
        setBusy(false);
      }
      return;
    }
    if (action.type === "query") {
      if (!action.query) return;
      setBusy(true);
      try {
        const response = await fetch(`${apiBase}/data_query_run`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-et-csrf": csrfToken,
          },
          body: JSON.stringify({
            app: appSlug,
            page: pageSlug,
            query: action.query,
            state,
          }),
        });
        const envelope = (await response.json().catch(() => null)) as
          | QueryEnvelope
          | null;
        if (!response.ok || envelope?.status === "error") {
          throw new Error(
            envelope?.message || `The query failed (HTTP ${response.status}).`
          );
        }
        const total = Number(
          envelope?.data?.total ?? envelope?.data?.count ?? 0
        );
        toast.success(
          action.message
            ? action.message
            : `${action.query}: ${total} record${total === 1 ? "" : "s"}`
        );
      } catch (error) {
        if (onError && onError.type !== "query") {
          await run(onError);
        } else {
          toast.error(
            error instanceof Error ? error.message : "Could not run the query."
          );
        }
      } finally {
        setBusy(false);
      }
    }
  };

  return { busy, run };
}
