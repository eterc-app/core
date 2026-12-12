"use client";

import Link from "next/link";
import { Bell, Check, ChevronDown, Inbox } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function TasksMenu({
  active,
  current,
}: {
  active: boolean;
  current: "tasks" | "notifications";
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Tasks menu"
          className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
            active
              ? "bg-muted font-semibold text-foreground"
              : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
          }`}
        >
          Tasks
          <ChevronDown className="size-3.5" strokeWidth={1.75} />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuItem asChild>
          <Link href="/tasks" className="flex w-full items-center gap-2">
            <Inbox className="size-4" />
            Tasks
            {active && current === "tasks" ? (
              <Check className="ml-auto size-4" />
            ) : null}
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem asChild>
          <Link
            href="/tasks?tab=notifications"
            className="flex w-full items-center gap-2"
          >
            <Bell className="size-4" />
            Notifications
            {active && current === "notifications" ? (
              <Check className="ml-auto size-4" />
            ) : null}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
