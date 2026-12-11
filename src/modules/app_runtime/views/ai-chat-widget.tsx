"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WidgetContext } from "./commerce-widgets";

type Props = Record<string, unknown>;

interface Envelope<T> {
  status?: string;
  data?: T;
  message?: string;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

async function post<T>(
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

export function AiChatWidget({
  props,
  context,
}: {
  props: Props;
  context: WidgetContext;
}) {
  const [threadId, setThreadId] = useState(text(props.thread_id));
  const [messages, setMessages] = useState<Array<Record<string, unknown>>>([]);
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const messagesCollection = text(props.messages_collection, "ai_messages");

  const load = async (id: string) => {
    if (!id) {
      setMessages([]);
      return;
    }
    setLoading(true);
    try {
      const result = await post<{ rows: Array<Record<string, unknown>> }>(
        context,
        "data_commerce_rows",
        {
          collection: messagesCollection,
          filter: { thread_id: { _eq: id } },
          limit: 200,
          sort: "id",
          direction: "asc",
        }
      );
      setMessages(Array.isArray(result?.rows) ? result.rows : []);
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not load messages."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(threadId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId, context.apiBase]);

  const createThread = async () => {
    setBusy(true);
    try {
      const result = await post<Record<string, unknown>>(
        context,
        "data_capability_run",
        {
          capability: "ai.thread.create",
          input: {
            agent_id: text(props.agent_id) || null,
            title: "New chat",
          },
        }
      );
      const created = (result as { data?: Record<string, unknown> })?.data ?? result;
      const id = String(created?.id ?? "");
      if (!id) throw new Error("The thread was created without an id.");
      setThreadId(id);
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not create the thread."
      );
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const message = content.trim();
    if (!message || busy) return;
    if (!threadId) {
      setError("Create a thread first.");
      return;
    }
    setBusy(true);
    setContent("");
    setMessages((current) => [
      ...current,
      { role: "user", content: message },
      { role: "assistant", content: "", __streaming: true },
    ]);
    try {
      const response = await fetch(`/api/apps/${context.appSlug}/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-et-csrf": context.csrfToken,
        },
        body: JSON.stringify({
          thread_id: threadId,
          content: message,
          page: context.pageSlug,
        }),
      });
      if (!response.ok) {
        const envelope = (await response.json().catch(() => null)) as
          | { message?: string }
          | null;
        throw new Error(
          envelope?.message || `The request failed (HTTP ${response.status}).`
        );
      }
      const reader = response.body?.getReader();
      if (!reader) throw new Error("The response stream is not available.");
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload) continue;
          let event: Record<string, unknown> = {};
          try {
            event = JSON.parse(payload) as Record<string, unknown>;
          } catch {
            continue;
          }
          if (typeof event.delta === "string") {
            setMessages((current) =>
              current.map((entry) =>
                entry.__streaming
                  ? { ...entry, content: `${String(entry.content ?? "")}${event.delta}` }
                  : entry
              )
            );
          }
          if (typeof event.error === "string") {
            throw new Error(event.error);
          }
        }
      }
      await load(threadId);
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "The message could not be sent."
      );
      setMessages((current) =>
        current.filter((entry) => !entry.__streaming)
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="flex min-h-0 flex-col gap-2 border border-border bg-background p-3"
      data-testid="ai-chat"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{text(props.title, "Chat")}</h3>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void createThread()}
          disabled={busy}
        >
          <Plus className="size-3.5" />
          New
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Thread {threadId || "—"}
      </p>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <div className="app-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        {loading ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Loading…
          </p>
        ) : null}
        {messages.map((message, index) => (
          <div
            key={String(message.id ?? index)}
            className={`max-w-[90%] border border-border p-2 text-sm ${
              String(message.role) === "user"
                ? "self-end bg-surface-subtle"
                : "self-start bg-background"
            }`}
          >
            <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">
              {String(message.role ?? "assistant")}
            </p>
            <p className="whitespace-pre-wrap">{String(message.content ?? "")}</p>
          </div>
        ))}
        {!loading && messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No messages yet. Create a thread and send one.
          </p>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Input
          value={content}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
          placeholder="Write a message"
          className="h-9"
        />
        <Button
          type="button"
          size="icon-sm"
          aria-label="Send message"
          title="Send message"
          onClick={() => void send()}
          disabled={busy || !content.trim()}
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Send className="size-3.5" />
          )}
        </Button>
      </div>
    </section>
  );
}
