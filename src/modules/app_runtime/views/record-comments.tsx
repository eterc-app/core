"use client";

import { useCallback, useState } from "react";
import { Loader2, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { FlowComment } from "@/modules/flows/flow-tasks";

function format_date(value: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value * 1000));
}

export function RecordComments({
  collection,
  recordKey,
  comments,
  apiBase,
  csrfToken,
  audience = "staff",
  appSlug,
}: {
  collection: string;
  recordKey: string;
  comments: FlowComment[];
  apiBase: string;
  csrfToken: string;
  audience?: "staff" | "portal";
  appSlug?: string;
}) {
  const [items, setItems] = useState<FlowComment[]>(comments);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = useCallback(async () => {
    if (!body.trim()) return;
    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/data_comment_add`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-et-csrf": csrfToken,
        },
        body: JSON.stringify({
          collection,
          record_key: recordKey,
          body,
          ...(appSlug ? { app: appSlug } : {}),
        }),
      });
      const envelope = (await response.json().catch(() => null)) as
        | { status?: string; data?: FlowComment; message?: string }
        | null;
      if (!response.ok || envelope?.status === "error" || !envelope?.data) {
        throw new Error(
          envelope?.message || `Could not add the comment (HTTP ${response.status}).`
        );
      }
      setItems((current) => [...current, envelope.data!]);
      setBody("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not add the comment."
      );
    } finally {
      setBusy(false);
    }
  }, [apiBase, appSlug, body, collection, csrfToken, recordKey]);

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold">
        Comments ({items.length})
      </h3>
      <div className="space-y-2">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No comments yet.</p>
        ) : (
          items.map((comment) => (
            <div
              key={comment.id}
              className="bg-surface-subtle px-3 py-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {comment.author_name || comment.author_kind}
                  {comment.visibility === "portal" ? " · shared with portal" : ""}
                </span>
                <span>{format_date(comment.created_at)}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{comment.body}</p>
            </div>
          ))
        )}
      </div>
      <div className="space-y-2">
        <Textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={2}
          placeholder={
            audience === "portal" ? "Write a message" : "Add an internal comment"
          }
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => void submit()}
          disabled={busy || !body.trim()}
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <MessageSquare className="size-4" />
          )}
          Comment
        </Button>
      </div>
    </section>
  );
}
