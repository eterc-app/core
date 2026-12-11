"use client";

import { memo } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ETERC_GITHUB_URL } from "@/engine/config";
import { cn } from "@/lib/utils";
import {
  ArrowUpRight,
  BadgeCheck,
  BarChart3,
  Bug,
  ChevronsUpDown,
  ClipboardList,
  Globe2,
  Languages,
  Layers,
  LogOut,
  PanelLeft,
  PanelRight,
  Printer,
  Shapes,
  SlidersHorizontal,
  Store,
  UserRound,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

interface SidebarItem {
  href: string;
  label: string;
  ariaLabel?: string;
  icon: LucideIcon;
  external?: boolean;
}

interface SidebarGroup {
  id: string;
  items: SidebarItem[];
}

const SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    id: "data-content",
    items: [
      { href: "/admin/content", label: "Content", icon: Layers },
      { href: "/admin/apps", label: "Apps", icon: Shapes },
      { href: "/admin/forms", label: "Forms", icon: ClipboardList },
      { href: "/admin/reports", label: "Reports", icon: BarChart3 },
      { href: "/admin/print-formats", label: "Print formats", ariaLabel: "Print formats", icon: Printer },
      { href: "/admin/website", label: "Website", icon: Globe2 },
      { href: "/admin/app-templates", label: "Templates", icon: Store },
      { href: "/admin/flows", label: "Flows", icon: Zap },
    ],
  },
  {
    id: "settings-customization",
    items: [
      { href: "/admin/settings", label: "Settings", ariaLabel: "Project settings", icon: SlidersHorizontal },
      { href: "/admin/translations", label: "Translations", icon: Languages },
    ],
  },
  {
    id: "system-support",
    items: [
      { href: `${ETERC_GITHUB_URL}/issues`, label: "Report Bug", icon: Bug, external: true },
      { href: `${ETERC_GITHUB_URL}/discussions`, label: "Feedback", ariaLabel: "Request a feature", icon: BadgeCheck, external: true },
    ],
  },
];

export function is_active(pathname: string, href: string): boolean {
  if (href === "#") return false;
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function item_class(active: boolean, collapsed: boolean): string {
  if (collapsed) {
    return cn(
      "grid size-10 place-items-center rounded-lg transition-colors",
      active
        ? "bg-muted text-foreground"
        : "text-foreground hover:bg-muted/70",
    );
  }
  return cn(
    "flex h-10 items-center gap-3 rounded-lg px-3 transition-colors",
    active
      ? "bg-muted font-medium text-foreground"
      : "text-foreground hover:bg-muted/70",
  );
}

/**
 * Only the item whose active state actually changes re-renders. The module
 * level item objects and the stable `onNavigate` callback let `memo` skip
 * every other row on navigation.
 */
const SidebarNavItem = memo(function SidebarNavItem({
  item,
  active,
  collapsed,
  onNavigate,
}: {
  item: SidebarItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const className = item_class(active, collapsed);
  const icon = collapsed ? (
    <Icon className="size-5" strokeWidth={1.75} />
  ) : (
    <>
      <Icon className="size-5 shrink-0 text-foreground" strokeWidth={1.75} />
      <span className="sidebar-text flex-1 truncate font-medium text-foreground">
        {item.label}
      </span>
      {item.external ? (
        <ArrowUpRight
          className="size-3.5 text-muted-foreground"
          strokeWidth={1.75}
        />
      ) : null}
    </>
  );

  if (item.href === "#") {
    return (
      <button
        type="button"
        title={collapsed ? item.label : undefined}
        aria-label={item.ariaLabel ?? item.label}
        onClick={() =>
          toast.info(
            `${item.label} will be available in the next Eterc release.`,
          )
        }
        className={cn(className, collapsed ? undefined : "w-full text-left")}
      >
        {icon}
      </button>
    );
  }

  if (item.external) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noreferrer"
        title={collapsed ? item.label : undefined}
        aria-label={item.ariaLabel ?? item.label}
        onClick={onNavigate}
        className={className}
      >
        {icon}
      </a>
    );
  }

  return (
    <Link
      href={item.href}
      title={collapsed ? item.label : undefined}
      aria-label={item.ariaLabel ?? item.label}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={className}
    >
      {icon}
    </Link>
  );
});

const SidebarNav = memo(function SidebarNav({
  activePath,
  mobile,
  collapsed,
  onNavigate,
}: {
  activePath: string;
  mobile: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav
      className={cn(
        "app-scrollbar",
        collapsed
          ? "flex flex-1 flex-col items-center gap-1 overflow-y-auto px-1 py-2"
          : "flex-1 overflow-y-auto px-2.5 py-2.5",
      )}
      aria-label={
        collapsed
          ? "Collapsed navigation"
          : mobile
            ? "Mobile navigation"
            : "Main navigation"
      }
    >
      {SIDEBAR_GROUPS.map((group, groupIdx) => (
        <div
          key={group.id}
          className={collapsed ? "flex flex-col items-center" : undefined}
        >
          {groupIdx > 0 ? (
            collapsed ? (
              <span className="my-2 h-px w-6 bg-border" aria-hidden="true" />
            ) : (
              <div className="my-2 mx-1 h-px bg-border" />
            )
          ) : null}
          <div
            className={collapsed ? "flex flex-col items-center gap-1" : "space-y-0.5"}
          >
            {group.items.map((item) => (
              <SidebarNavItem
                key={item.label}
                item={item}
                collapsed={collapsed}
                active={is_active(activePath, item.href)}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
});

export const AdminSidebar = memo(function AdminSidebar({
  activePath,
  mobile,
  projectName,
  projectDescriptor,
  accountName,
  accountEmail,
  accountOpen,
  onClose,
  onCollapse,
  onToggleAccount,
}: {
  activePath: string;
  mobile: boolean;
  projectName: string;
  projectDescriptor: string;
  accountName: string;
  accountEmail: string;
  accountOpen: boolean;
  onClose: () => void;
  onCollapse: () => void;
  onToggleAccount: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col bg-sidebar text-foreground">
      <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <span
            className="sidebar-brand block truncate text-xs font-semibold uppercase tracking-wider text-foreground"
            title={projectName}
          >
            {projectName}
          </span>
          {projectDescriptor ? (
            <span
              className="sidebar-subtitle block truncate text-xs text-muted-foreground"
              title={projectDescriptor}
            >
              {projectDescriptor}
            </span>
          ) : null}
        </div>
        {mobile ? (
          <button
            type="button"
            className="grid size-8 place-items-center rounded-md text-foreground transition-colors hover:bg-muted"
            aria-label="Close navigation"
            onClick={onClose}
          >
            <X className="size-4" strokeWidth={1.75} />
          </button>
        ) : (
          <button
            type="button"
            className="grid size-8 place-items-center rounded-md text-foreground transition-colors hover:bg-muted"
            aria-label="Collapse navigation"
            title="Collapse navigation"
            onClick={onCollapse}
          >
            <PanelRight className="size-4" strokeWidth={1.75} />
          </button>
        )}
      </div>

      <SidebarNav
        activePath={activePath}
        mobile={mobile}
        collapsed={false}
        onNavigate={mobile ? onClose : undefined}
      />

      <div className="border-t border-border p-2">
        <div className="relative">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={accountOpen}
            onClick={(event) => {
              event.stopPropagation();
              onToggleAccount();
            }}
            className="flex w-full items-center gap-2 rounded-lg p-1.5 text-left transition-colors hover:bg-muted"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-surface-subtle text-muted-foreground">
              <UserRound className="size-4" strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1 space-y-0.5">
              <span
                className="sidebar-meta block truncate font-medium text-foreground leading-tight"
                title={accountName}
              >
                {accountName}
              </span>
              <span
                className="sidebar-meta block truncate text-xs text-muted-foreground leading-tight"
                title={accountEmail}
              >
                {accountEmail}
              </span>
            </span>
            <ChevronsUpDown
              className="-mr-1 size-3.5 shrink-0 text-muted-foreground"
              strokeWidth={1.75}
            />
          </button>

          {accountOpen ? (
            <div
              role="menu"
              className="absolute right-0 bottom-[calc(100%+0.5rem)] left-0 z-50 overflow-hidden rounded-xl border border-border bg-menu p-1 text-popover-foreground"
            >
              <Link
                role="menuitem"
                href="/admin/profile"
                onClick={mobile ? onClose : undefined}
                className="flex h-9 items-center gap-2 rounded-md px-3 text-sm hover:bg-muted"
              >
                <UserRound className="size-4" strokeWidth={1.75} />
                Profile & API keys
              </Link>
              <Link
                role="menuitem"
                href="/administrators/logout"
                onClick={mobile ? onClose : undefined}
                className="flex h-9 items-center gap-2 rounded-md px-3 text-sm text-destructive hover:bg-destructive/10"
              >
                <LogOut className="size-4" strokeWidth={1.75} />
                Log out
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
});

export const CollapsedAdminSidebar = memo(function CollapsedAdminSidebar({
  activePath,
  allowExpand,
  accountName,
  accountEmail,
  onExpand,
  onToggleAccount,
}: {
  activePath: string;
  allowExpand: boolean;
  accountName: string;
  accountEmail: string;
  onExpand: () => void;
  onToggleAccount: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center bg-sidebar py-3">
      {allowExpand ? (
        <button
          type="button"
          className="grid size-10 place-items-center rounded-lg text-foreground transition-colors hover:bg-muted"
          aria-label="Expand navigation"
          title="Expand navigation"
          onClick={onExpand}
        >
          <PanelLeft className="size-4" strokeWidth={1.75} />
        </button>
      ) : null}

      <SidebarNav
        activePath={activePath}
        mobile={false}
        collapsed
        onNavigate={undefined}
      />

      <div className="border-t border-border p-2">
        <button
          type="button"
          aria-label={`Account: ${accountName}`}
          title={`${accountName} · ${accountEmail}`}
          onClick={onToggleAccount}
          className="grid size-10 place-items-center rounded-lg border border-border bg-surface-subtle text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <UserRound className="size-4" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
});
