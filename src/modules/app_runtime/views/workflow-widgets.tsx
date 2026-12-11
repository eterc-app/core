"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WidgetContext } from "./commerce-widgets";

type Props = Record<string, unknown>;

interface Envelope<T> {
  status?: string;
  data?: T;
  message?: string;
}

interface TaskRecord {
  id: string;
  title: string;
  description: string;
  status: string;
  collection: string | null;
  record_key: string | null;
  due_at: number | null;
  assignee_kind: string;
  created_at: number;
}

interface CommentRecord {
  id: string;
  body: string;
  author_name: string;
  visibility: string;
  created_at: number;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

async function call<T>(
  context: WidgetContext,
  method: string,
  payload: Record<string, unknown>
): Promise<T> {
  const response = await fetch(`${context.apiBase}/${method}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-et-csrf": context.csrfToken,
    },
    body: JSON.stringify({
      app: context.appSlug,
      page: context.pageSlug,
      ...payload,
    }),
  });
  const envelope = (await response.json().catch(() => null)) as
    | Envelope<T>
    | null;
  if (!response.ok || envelope?.status === "error") {
    throw new Error(
      envelope?.message || `The request failed (HTTP ${response.status}).`
    );
  }
  return envelope?.data as T;
}

export function TaskListWidget({
  props,
  context,
}: {
  props: Props;
  context: WidgetContext;
}) {
  const [status, setStatus] = useState(text(props.status, "pending"));
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await call<{ tasks: TaskRecord[] }>(
        context,
        "data_task_list",
        { status }
      );
      setTasks(Array.isArray(result?.tasks) ? result.tasks : []);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load tasks.");
    } finally {
      setLoading(false);
    }
  }, [context, status]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section
      className="flex min-h-0 flex-col gap-2 border border-border bg-background p-3"
      data-testid="task-list"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{text(props.title, "Tasks")}</h3>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="h-8 rounded-lg border border-border bg-control px-2 text-xs"
        >
          <option value="pending">Pending</option>
          <option value="open">Open</option>
          <option value="all">All</option>
        </select>
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {loading ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" /> Loading…
        </p>
      ) : tasks.length === 0 ? (
        <p className="text-xs text-muted-foreground">No tasks.</p>
      ) : (
        <div className="app-scrollbar grid max-h-80 gap-2 overflow-y-auto">
          {tasks.map((task) => (
            <div key={task.id} className="border border-border p-2 text-sm">
              <p className="font-medium">{task.title}</p>
              <p className="text-xs text-muted-foreground">{task.status}</p>
              {task.collection && task.record_key ? (
                <p className="text-xs text-muted-foreground">
                  {task.collection}:{task.record_key}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function ApprovalWidget({
  props,
  context,
}: {
  props: Props;
  context: WidgetContext;
}) {
  const taskId = text(props.task_id);
  const [task, setTask] = useState<TaskRecord | null>(null);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!taskId) return;
    try {
      const result = await call<{
        task: TaskRecord;
        comments: CommentRecord[];
      }>(context, "data_task_state", { task_id: taskId });
      setTask(result.task);
      setComments(Array.isArray(result.comments) ? result.comments : []);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load task.");
    }
  }, [context, taskId]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (decision: "approved" | "rejected") => {
    if (!task) return;
    setBusy(true);
    try {
      await call(context, "data_task_decide", {
        task_id: task.id,
        decision,
        comment,
      });
      toast.success(decision === "approved" ? "Approved." : "Rejected.");
      setComment("");
      await load();
    } catch (reason) {
      toast.error(
        reason instanceof Error ? reason.message : "The decision failed."
      );
    } finally {
      setBusy(false);
    }
  };

  if (!taskId) {
    return (
      <section className="border border-border bg-background p-3 text-sm text-muted-foreground">
        Bind a task to show its approval.
      </section>
    );
  }

  return (
    <section className="grid gap-2 border border-border bg-background p-3">
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {task ? (
        <>
          <div>
            <h3 className="text-sm font-semibold">{task.title}</h3>
            <p className="text-xs text-muted-foreground">{task.description}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Status: {task.status}
            </p>
          </div>
          <div className="grid gap-1 border-t border-border pt-2">
            {comments.map((entry) => (
              <div key={entry.id} className="text-xs">
                <span className="font-medium">{entry.author_name}</span>{" "}
                <span className="text-muted-foreground">{entry.body}</span>
              </div>
            ))}
          </div>
          {task.status === "pending" ? (
            <>
              <Input
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Comment (optional)"
                className="h-9"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void decide("approved")}
                  disabled={busy}
                >
                  Approve
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void decide("rejected")}
                  disabled={busy}
                >
                  Reject
                </Button>
              </div>
            </>
          ) : null}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">Loading task…</p>
      )}
    </section>
  );
}

export function CommentThreadWidget({
  props,
  context,
}: {
  props: Props;
  context: WidgetContext;
}) {
  const collection = text(props.collection);
  const recordKey = text(props.record_key);
  const audience = text(props.audience, "staff");
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!collection || !recordKey) return;
    try {
      const result = await call<CommentRecord[]>(context, "data_comments", {
        collection,
        record_key: recordKey,
      });
      setComments(Array.isArray(result) ? result : []);
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not load comments."
      );
    }
  }, [collection, context, recordKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    const message = body.trim();
    if (!message) return;
    setBusy(true);
    try {
      await call(context, "data_comment_add", {
        collection,
        record_key: recordKey,
        body: message,
        visibility: audience === "portal" ? "portal" : "internal",
      });
      setBody("");
      await load();
    } catch (reason) {
      toast.error(
        reason instanceof Error ? reason.message : "The comment was not saved."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="grid gap-2 border border-border bg-background p-3">
      <h3 className="text-sm font-semibold">{text(props.title, "Comments")}</h3>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <div className="grid gap-2">
        {comments.map((entry) => (
          <div key={entry.id} className="border border-border p-2 text-sm">
            <p className="text-xs font-medium">{entry.author_name}</p>
            <p>{entry.body}</p>
          </div>
        ))}
        {comments.length === 0 ? (
          <p className="text-xs text-muted-foreground">No comments yet.</p>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Input
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Write a comment"
          className="h-9"
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void add();
            }
          }}
        />
        <Button
          type="button"
          size="sm"
          onClick={() => void add()}
          disabled={busy || !body.trim()}
        >
          Send
        </Button>
      </div>
    </section>
  );
}
