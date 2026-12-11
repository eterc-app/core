"use client";

import Link from "next/link";
import {
  ArchiveRestore,
  Database,
  Image as ImageIcon,
  KeyRound,
  Palette,
  Settings2,
  Shield,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface SettingsNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const SETTINGS_NAV: SettingsNavItem[] = [
  { href: "/admin/settings", label: "Settings", icon: Settings2 },
  { href: "/admin/data", label: "Data Model", icon: Database },
  { href: "/admin/media", label: "Media library", icon: ImageIcon },
  { href: "/admin/sso", label: "SSO", icon: KeyRound },
  { href: "/administrators/manage", label: "User Role", icon: Users },
  { href: "/admin/access", label: "Access Policy", icon: Shield },
  { href: "/admin/appearance", label: "Appearance", icon: Palette },
  { href: "/admin/audit", label: "Audit & backup", icon: ArchiveRestore },
  { href: "/admin/recycle-bin", label: "Recycle Bin", icon: Trash2 },
];

function is_active(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function is_settings_path(pathname: string): boolean {
  return SETTINGS_NAV.some((item) => is_active(pathname, item.href));
}

export function SettingsSidebar({ activePath }: { activePath: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-3 py-3">
        <p className="type-headline">Settings</p>
      </div>

      <nav
        className="app-scrollbar min-h-0 flex-1 overflow-y-auto border-t border-border px-2 py-3"
        aria-label="Settings"
      >
        <div className="space-y-0.5">
          {SETTINGS_NAV.map((item) => {
            const Icon = item.icon;
            const active = is_active(activePath, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors",
                  active
                    ? "bg-muted font-semibold text-foreground"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                )}
              >
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-lg transition-colors",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground group-hover:text-foreground"
                  )}
                >
                  <Icon className="size-4" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function SettingsMobileNav({ activePath }: { activePath: string }) {
  return (
    <nav
      className="app-scrollbar flex gap-1 overflow-x-auto md:hidden"
      aria-label="Settings"
    >
      {SETTINGS_NAV.map((item) => {
        const Icon = item.icon;
        const active = is_active(activePath, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-sm transition-colors",
              active
                ? "bg-muted font-semibold text-foreground"
                : "bg-control text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            )}
          >
            <Icon className="size-3.5" strokeWidth={1.75} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
