"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  Check,
  Clock,
  Inbox,
  Loader2,
  MessageSquare,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { EtViewProps } from "@/engine/views-registry";
import type {
  FlowComment,
  FlowNotification,
  FlowTask,
} from "@/modules/flows/flow-tasks";

interface TaskInboxProps extends EtViewProps {
  apiBase?: string;
  csrfToken?: string;
  initialTasks?: FlowTask[];
  initialNotifications?: FlowNotification[];
  initialSelected?: FlowTask | null;
  initialComments?: FlowComment[];
  initialTab?: "tasks" | "notifications";
}

function format_date(value: number | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value * 1000));
}

function relative(value: number): string {
  const diff = Math.floor(Date.now() / 1000) - value;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
  return `${Math.floor(diff / 86400)} d ago`;
}

export default function TaskInbox(props: TaskInboxProps) {
  const {
    apiBase = "/api/xhr/tasks",
    csrfToken = "",
    initialTasks = [],
    initialNotifications = [],
    initialSelected = null,
    initialComments = [],
    initialTab = "tasks",
  } = props;
  const [tab, setTab] = useState<"tasks" | "notifications">(initialTab);
  const [tasks, setTasks] = useState<FlowTask[]>(initialTasks);
  const [notifications, setNotifications] = useState<FlowNotification[]>(
    initialNotifications
  );
  const [selected, setSelected] = useState<FlowTask | null>(initialSelected);
  const [comments, setComments] = useState<FlowComment[]>(initialComments);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingTask, setLoadingTask] = useState(false);

  const call = useCallback(
    async <T,>(method: string, payload: Record<string, unknown> = {}) => {
      const response = await fetch(`${apiBase}/${method}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-et-csrf": csrfToken,
        },
        body: JSON.stringify(payload),
      });
      const envelope = (await response.json().catch(() => null)) as
        | { status?: string; data?: T; message?: string }
        | null;
      if (!response.ok || envelope?.status === "error") {
        throw new Error(
          envelope?.message || `The request failed (HTTP ${response.status}).`
        );
      }
      return envelope?.data as T;
    },
    [apiBase, csrfToken]
  );

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const state = await call<{
        tasks: FlowTask[];
        notifications: { items: FlowNotification[]; unread: number };
      }>("data_state");
      setTasks(state.tasks ?? []);
      setNotifications(state.notifications?.items ?? []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load tasks.");
    } finally {
      setBusy(false);
    }
  }, [call]);

  useEffect(() => {
    if (initialSelected) {
      setSelected(initialSelected);
      setComments(initialComments);
    }
  }, [initialComments, initialSelected]);

  const selectTask = useCallback(
    async (task: FlowTask) => {
      setSelected(task);
      setComments([]);
      setLoadingTask(true);
      try {
        const detail = await call<{ task: FlowTask; comments: FlowComment[] }>(
          "data_task_detail",
          { task_id: task.id }
        );
        setSelected(detail.task);
        setComments(detail.comments ?? []);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not load the task."
        );
      } finally {
        setLoadingTask(false);
      }
    },
    [call]
  );

  const decide = useCallback(
    async (decision: "approved" | "rejected") => {
      if (!selected) return;
      setBusy(true);
      try {
        await call("data_task_decide", {
          task_id: selected.id,
          decision,
          comment,
        });
        setComment("");
        toast.success(
          decision === "approved" ? "Task approved." : "Task rejected."
        );
        await refresh();
        const detail = await call<{ task: FlowTask; comments: FlowComment[] }>(
          "data_task_detail",
          { task_id: selected.id }
        );
        setSelected(detail.task);
        setComments(detail.comments ?? []);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not save the decision."
        );
      } finally {
        setBusy(false);
      }
    },
    [call, comment, refresh, selected]
  );

  const addComment = useCallback(async () => {
    if (!selected || !comment.trim()) return;
    setBusy(true);
    try {
      const created = await call<FlowComment>("data_comment_add", {
        task_id: selected.id,
        body: comment,
      });
      setComments((current) => [...current, created]);
      setComment("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not add the comment."
      );
    } finally {
      setBusy(false);
    }
  }, [call, comment, selected]);

  const unread = useMemo(
    () => notifications.filter((item) => item.read_at === null).length,
    [notifications]
  );

  return (
    <div className="app-page">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="type-headline">Collaboration</p>
          <h1 className="type-title">Tasks and notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Approvals, reminders and workflow updates assigned to you.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={tab === "tasks" ? "default" : "outline"}
            onClick={() => setTab("tasks")}
          >
            <Inbox className="size-4" />
            Tasks
          </Button>
          <Button
            variant={tab === "notifications" ? "default" : "outline"}
            onClick={() => setTab("notifications")}
          >
            <Bell className="size-4" />
            Notifications
          </Button>
        </div>
      </header>

      {tab === "tasks" ? (
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="space-y-2">
            {tasks.length === 0 ? (
              <div className="bg-background p-6 text-sm text-muted-foreground">
                No tasks assigned to you.
              </div>
            ) : (
              tasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => void selectTask(task)}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
                    selected?.id === task.id
                      ? "border-foreground/40 bg-muted"
                      : "bg-background hover:bg-surface-subtle"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium">{task.title}</span>
                    <Badge
                      variant={
                        task.status === "pending"
                          ? "warning"
                          : task.status === "approved"
                            ? "success"
                            : task.status === "rejected"
                              ? "destructive"
                              : "secondary"
                      }
                      className="rounded-md text-xs capitalize"
                    >
                      {task.status}
                    </Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {task.description || "No instructions"}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="size-3" />
                    {task.due_at ? `Due ${format_date(task.due_at)}` : "No due date"}
                  </div>
                </button>
              ))
            )}
          </aside>

          <section className="min-w-0 bg-background">
            {!selected ? (
              <div className="p-8 text-sm text-muted-foreground">
                Select a task to see its details and decide.
              </div>
            ) : loadingTask ? (
              <div className="flex items-center gap-2 p-8 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Loading task…
              </div>
            ) : (
              <div className="space-y-5 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">{selected.title}</h2>
                    <p className="text-xs text-muted-foreground">
                      Created {relative(selected.created_at)} · Due{" "}
                      {format_date(selected.due_at)}
                    </p>
                  </div>
                  <Badge variant="outline" className="rounded-md capitalize">
                    {selected.status}
                  </Badge>
                </div>
                {selected.description ? (
                  <p className="whitespace-pre-wrap text-sm">{selected.description}</p>
                ) : null}
                {selected.collection && selected.record_key ? (
                  <p className="text-sm">
                    Record:{" "}
                    <span className="font-mono text-xs">
                      {selected.collection}:{selected.record_key}
                    </span>
                  </p>
                ) : null}

                {selected.status === "pending" ? (
                  <div className="space-y-2 rounded-lg border border-border p-3">
                    <label htmlFor="task-comment" className="text-sm font-medium">
                      Decision comment
                    </label>
                    <Textarea
                      id="task-comment"
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                      rows={3}
                      placeholder="Add a note for the requester"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        onClick={() => void decide("approved")}
                        disabled={busy}
                      >
                        <Check className="size-4" />
                        Approve
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => void decide("rejected")}
                        disabled={busy}
                      >
                        <X className="size-4" />
                        Reject
                      </Button>
                      {comment.trim() ? (
                        <Button
                          variant="outline"
                          onClick={() => void addComment()}
                          disabled={busy}
                        >
                          <MessageSquare className="size-4" />
                          Comment
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                <section className="space-y-3">
                  <h3 className="text-sm font-semibold">
                    Comments ({comments.length})
                  </h3>
                  <div className="space-y-2">
                    {comments.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No comments yet.</p>
                    ) : (
                      comments.map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-lg border border-border px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span>{entry.author_name || entry.author_kind}</span>
                            <span>{format_date(entry.created_at)}</span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-sm">
                            {entry.body}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                  {selected.status === "pending" ? (
                    <div className="space-y-2">
                      <Textarea
                        value={comment}
                        onChange={(event) => setComment(event.target.value)}
                        rows={2}
                        placeholder="Write a comment"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void addComment()}
                        disabled={busy || !comment.trim()}
                      >
                        Comment
                      </Button>
                    </div>
                  ) : null}
                </section>
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="space-y-3">
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void call("data_notifications_read_all").then(refresh);
              }}
              disabled={busy || unread === 0}
            >
              Read
            </Button>
          </div>
          <div className="overflow-hidden bg-background">
            {notifications.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">
                No notifications yet.
              </p>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0 ${
                    item.read_at === null ? "bg-muted/40" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{item.title}</p>
                    {item.body ? (
                      <p className="mt-0.5 text-sm text-muted-foreground">{item.body}</p>
                    ) : null}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {format_date(item.created_at)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {item.url ? (
                      <Button size="sm" variant="outline" asChild>
                        <a href={item.url}>Open</a>
                      </Button>
                    ) : null}
                    {item.read_at === null ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          void call("data_notification_read", { id: item.id }).then(
                            refresh
                          );
                        }}
                      >
                        Read
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
