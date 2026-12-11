"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { MenuIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { DynamicIcon } from "@/components/ui/dynamic-icon";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
} from "@/components/ui/sheet";
import { useWidgetState } from "./widget-state";

export type AppNavItem = {
  id: string;
  label: string;
  href: string;
  active: boolean;
};

type AppNavOverlay = {
  id: string;
  title: string;
  icon: string;
};

type AppNavProps = {
  appName: string;
  pageName: string;
  items: AppNavItem[];
  overlays: AppNavOverlay[];
  userLabel: string;
  roleOptions: Array<{ id: number; name: string }>;
  previewRoleId: number | null;
};

function NavLink({
  href,
  className,
  onClick,
  children,
}: {
  href: string;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  const external = /^(?:https?:)?\/\//.test(href) || /^(?:mailto|tel):/.test(href);
  if (external) {
    return (
      <a
        href={href}
        className={className}
        target="_blank"
        rel="noreferrer"
        onClick={onClick}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}

export function AppNav({
  appName,
  pageName,
  items,
  overlays,
  userLabel,
  roleOptions,
  previewRoleId,
}: AppNavProps) {
  const [open, setOpen] = useState(false);
  const { openOverlay } = useWidgetState();
  const close = () => setOpen(false);

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 border-b border-border bg-sidebar px-3 sm:px-4">
      <Sheet open={open} onOpenChange={setOpen}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Menu"
          title="Menu"
          onClick={() => setOpen(true)}
        >
          <MenuIcon />
        </Button>
        <SheetContent
          side="left"
          aria-describedby={undefined}
          className="w-72 max-w-[85vw] bg-sidebar p-0"
        >
          <SheetHeader className="px-4 py-4 pr-14">
            <NavLink
              href="/app"
              onClick={close}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              ← All apps
            </NavLink>
            <DialogTitle className="mt-1 truncate text-lg font-semibold">
              {appName}
            </DialogTitle>
          </SheetHeader>
          <SheetBody className="p-2">
            <nav className="space-y-1">
              {items.map((item) => (
                <NavLink
                  key={item.id}
                  href={item.href}
                  onClick={close}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
                    item.active
                      ? "bg-muted font-semibold text-foreground"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </SheetBody>
          <div className="shrink-0 border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <div className="truncate">{userLabel}</div>
            {roleOptions.length > 0 ? (
              <form method="get" className="mt-2 space-y-1">
                <label htmlFor="view-as-role" className="text-xs">
                  View as role
                </label>
                <div className="flex gap-1">
                  <select
                    id="view-as-role"
                    name="view_as_role"
                    defaultValue={previewRoleId ? String(previewRoleId) : ""}
                    className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1 text-xs"
                  >
                    <option value="">Admin (full)</option>
                    {roleOptions.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="rounded-md border border-border px-2 py-1 text-xs"
                  >
                    Apply
                  </button>
                </div>
              </form>
            ) : null}
            <div className="mt-1 flex gap-3">
              <NavLink
                href="/tasks"
                onClick={close}
                className="underline-offset-4 hover:text-foreground hover:underline"
              >
                Tasks
              </NavLink>
              <NavLink
                href="/login/logout"
                onClick={close}
                className="underline-offset-4 hover:text-foreground hover:underline"
              >
                Sign out
              </NavLink>
            </div>
          </div>
        </SheetContent>
      </Sheet>
      <NavLink
        href="/app"
        className="shrink-0 text-xs text-muted-foreground hover:text-foreground"
      >
        ← All apps
      </NavLink>
      <span className="text-muted-foreground/60">/</span>
      <span className="truncate text-sm font-medium">{appName}</span>
      {pageName ? (
        <>
          <span className="hidden text-muted-foreground/60 sm:inline">/</span>
          <span className="hidden truncate text-sm text-muted-foreground sm:inline">
            {pageName}
          </span>
        </>
      ) : null}
      {overlays.length > 0 ? (
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {overlays.map((overlay) => (
            <Button
              key={overlay.id}
              variant="ghost"
              size="icon-sm"
              aria-label={overlay.title}
              title={overlay.title}
              onClick={() => openOverlay(overlay.id)}
            >
              <DynamicIcon name={overlay.icon} size={16} />
            </Button>
          ))}
        </div>
      ) : null}
    </header>
  );
}
