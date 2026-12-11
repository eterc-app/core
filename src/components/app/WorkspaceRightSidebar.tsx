"use client";

import { useState } from "react";
import { ArrowUp, Bot, Plus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PageRightSidebarPanel } from "@/components/app/PageActionsSlot";

type SidebarSection = "assistant" | "activity";

export function WorkspaceRightSidebar({
  collapsed = false,
  panel,
  pageKey,
  onExpand,
}: {
  collapsed?: boolean;
  panel?: PageRightSidebarPanel;
  pageKey?: string;
  onExpand?: () => void;
}) {
  // The selected section is scoped to the current page. When the page changes,
  // the rail falls back to the page's requested panel without remounting.
  const [selection, setSelection] = useState<{
    pageKey?: string;
    section: SidebarSection;
  } | null>(null);
  const section =
    selection && selection.pageKey === pageKey
      ? selection.section
      : panel?.active
        ? "activity"
        : "assistant";
  const active_section = panel ? section : "assistant";

  const show_panel = () => {
    if (!panel) return;
    panel.onOpen();
    setSelection({ pageKey, section: "activity" });
    onExpand?.();
  };

  const show_assistant = () => {
    panel?.onClose();
    setSelection({ pageKey, section: "assistant" });
    onExpand?.();
  };

  if (collapsed) {
    return (
      <div className="flex h-full w-full flex-col items-center bg-assistant-sidebar py-2">
        {panel ? (
          <button
            type="button"
            className={cn(
              "grid size-10 place-items-center rounded-lg text-foreground transition-colors hover:bg-muted/70",
              active_section === "activity" && "bg-muted"
            )}
            aria-label={`Open ${panel.title}`}
            aria-pressed={active_section === "activity"}
            title={panel.title}
            onClick={show_panel}
          >
            {panel.icon}
          </button>
        ) : null}
        <button
          type="button"
          className={cn(
            "mt-auto grid size-10 place-items-center rounded-lg text-foreground transition-colors hover:bg-muted/70",
            active_section === "assistant" && "bg-muted"
          )}
          aria-label="Open AI assistant"
          aria-pressed={active_section === "assistant"}
          title="AI Assistant"
          onClick={show_assistant}
        >
          <Sparkles className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-assistant-sidebar text-foreground">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
        <div className="flex min-w-0 items-center gap-2">
          {active_section === "activity" && panel ? (
            panel.icon
          ) : (
            <Sparkles className="size-4 shrink-0" />
          )}
          <h2 className="truncate text-sm font-semibold">
            {active_section === "activity" && panel
              ? panel.title
              : "AI Assistant"}
          </h2>
        </div>
        {panel ? (
          <button
            type="button"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label={
              active_section === "activity"
                ? "Open AI assistant"
                : `Open ${panel.title}`
            }
            title={
              active_section === "activity" ? "AI Assistant" : panel.title
            }
            onClick={
              active_section === "activity" ? show_assistant : show_panel
            }
          >
            {active_section === "activity" ? (
              <Bot className="size-4" />
            ) : (
              panel.icon
            )}
          </button>
        ) : null}
      </div>

      {active_section === "activity" && panel ? (
        <>
          {panel.content}
          <button
            type="button"
            className="flex h-10 shrink-0 items-center gap-2 border-t border-border px-4 text-sm text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            onClick={show_assistant}
          >
            <Sparkles className="size-4" />
            AI Assistant
          </button>
        </>
      ) : (
        <>
          <div className="flex h-12 shrink-0 items-center border-b border-border px-4">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Bot className="size-3.5" />
              <span>Not connected</span>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="flex size-20 items-center justify-center rounded-full bg-assistant-icon-surface">
              <Sparkles className="size-8" />
            </div>
            <h3 className="mt-4 text-base font-medium">Build with AI Assistant</h3>
            <p className="text-xs text-muted-foreground">
              AI responses may be inaccurate
            </p>
          </div>
          <div className="shrink-0 px-3 pb-3">
            <div className="bg-background p-3">
              <textarea
                rows={2}
                disabled
                aria-label="Message the AI assistant"
                placeholder="Type your message here ..."
                className="max-h-32 min-h-10 w-full resize-none bg-transparent text-sm leading-5 text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
              />
              <div className="mt-2 flex items-center justify-between">
                <button
                  type="button"
                  disabled
                  aria-label="Attach a file"
                  className="inline-flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <Plus className="size-4" />
                </button>
                <button
                  type="button"
                  disabled
                  aria-label="Send message"
                  className="inline-flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <ArrowUp className="size-3.5" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
