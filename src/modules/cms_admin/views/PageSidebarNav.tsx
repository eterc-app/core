"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface PageSidebarItem {
  id: string;
  label: string;
  icon: ReactNode;
  active: boolean;
  badge?: ReactNode;
  onSelect: () => void;
}

export function PageSidebarNav({
  title,
  count,
  items,
  searchable = true,
  emptyText = "Nothing here yet.",
  footer,
}: {
  title: string;
  count: number;
  items: PageSidebarItem[];
  searchable?: boolean;
  emptyText?: string;
  footer?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) => item.label.toLowerCase().includes(needle));
  }, [items, query]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="type-headline">{title}</p>
          <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {count}
          </span>
        </div>
        {searchable ? (
          <div className="mt-3">
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
              aria-label={`Search ${title.toLowerCase()}`}
              className="h-10 rounded-lg"
            />
          </div>
        ) : null}
      </div>

      <nav
        className="app-scrollbar min-h-0 flex-1 overflow-y-auto border-t border-border px-2 py-3"
        aria-label={title}
      >
        {filtered.length === 0 ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">
            {items.length === 0 ? emptyText : "No matches."}
          </p>
        ) : (
          <div className="space-y-0.5">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={item.active ? "page" : undefined}
                onClick={item.onSelect}
                className={cn(
                  "flex h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors",
                  item.active
                    ? "bg-muted font-semibold text-foreground"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-md border text-muted-foreground transition-colors",
                    item.active
                      ? "border-border bg-control"
                      : "border-transparent bg-surface-subtle"
                  )}
                >
                  {item.icon}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {item.label}
                </span>
                {item.badge}
              </button>
            ))}
          </div>
        )}
      </nav>

      {footer ? (
        <div className="space-y-1 border-t border-border p-2">{footer}</div>
      ) : null}
    </div>
  );
}
