"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { to_public_path } from "@/engine/url-aliases";
import {
  PageActionsProvider,
  PageActionsSlot,
  PageRightSidebarSlot,
  PageSidebarSlot,
  usePageNavbarMeta,
  usePageRightSidebar,
} from "@/components/app/PageActionsSlot";
import {
  AdminSidebar,
  CollapsedAdminSidebar,
  is_active,
} from "@/components/app/AdminSidebar";
import {
  SettingsMobileNav,
  SettingsSidebar,
  is_settings_path,
} from "@/components/app/SettingsSidebar";
import { WorkspaceRightSidebar } from "@/components/app/WorkspaceRightSidebar";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  LayoutDashboard,
  Menu,
  PanelLeft,
  PanelRight,
  RefreshCw,
} from "lucide-react";

const BREADCRUMB_LABELS: Record<string, string> = {
  "Database Tables": "Database tables",
  "Content": "Content",
  "Data Studio": "Data Model",
  "Media Library": "Media library",
  "Project Settings": "Settings",
  "SQL Console": "SQL console",
};

function breadcrumb_label(value: string): string {
  return BREADCRUMB_LABELS[value] ?? value;
}

function breadcrumb_items(
  pathname: string,
  pageTitle: string,
): [string, string] {
  if (is_active(pathname, "/admin")) {
    const labels: Record<string, string> = {
      "/admin": "Data Model",
      "/admin/content": "Content",
      "/admin/apps": "Apps",
      "/admin/data": "Data Model",
      "/admin/media": "Media library",
      "/admin/access": "Access Policies",
      "/admin/profile": "Profile & API keys",
      "/admin/settings": "Settings",
      "/admin/sso": "SSO & public access",
      "/admin/recycle-bin": "Recycle Bin",
    };
    if (pathname.startsWith("/admin/content")) {
      return ["Content", pageTitle && pageTitle !== "Content" ? pageTitle : "Records"];
    }
    if (pathname.startsWith("/admin/data")) {
      return ["Data Model", pageTitle && pageTitle !== "Data Studio" ? pageTitle : "Schema"];
    }
    return ["Workspace", labels[pathname] ?? pageTitle];
  }

  if (is_active(pathname, "/administrators")) {
    return ["Access", "User Roles"];
  }

  return [
    "Workspace",
    pageTitle && pageTitle !== "Admin Panel"
      ? breadcrumb_label(pageTitle.replace(/^Eterc\s+/, ""))
      : "Overview",
  ];
}

function TopHeader({
  section,
  current,
  sidebarCollapsed,
  showSidebarToggle,
  editorPage,
  setSidebarCollapsed,
  setMobileOpen,
}: {
  section: string;
  current: string;
  sidebarCollapsed: boolean;
  showSidebarToggle: boolean;
  editorPage?: boolean;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  setMobileOpen: (open: boolean) => void;
}) {
  const navbarMeta = usePageNavbarMeta();
  const displaySection = navbarMeta?.section ?? section;
  const displayTitle = navbarMeta?.title ?? current;

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center border-b border-border bg-sidebar px-4 sm:h-14 sm:px-6">
      <div className="mx-auto flex w-full max-w-[1560px] items-center gap-3">
        {showSidebarToggle ? (
          <>
            <button
              type="button"
              className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="size-4" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              className="hidden size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:grid"
              aria-label={
                sidebarCollapsed ? "Expand navigation" : "Collapse navigation"
              }
              aria-expanded={!sidebarCollapsed}
              title={
                sidebarCollapsed ? "Expand navigation" : "Collapse navigation"
              }
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            >
              {sidebarCollapsed ? (
                <PanelLeft className="size-4" strokeWidth={1.75} />
              ) : (
                <PanelRight className="size-4" strokeWidth={1.75} />
              )}
            </button>

            {sidebarCollapsed ? (
              <span className="hidden h-5 w-px bg-border md:block" />
            ) : null}
          </>
        ) : null}

        <div className="flex min-w-0 items-center gap-3">
          {editorPage ? (
            <Link
              href="/admin"
              className="grid size-8 shrink-0 place-items-center rounded-full border border-border bg-surface-subtle text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Back to workspace"
              title="Back to workspace"
            >
              <ArrowLeft className="size-4" strokeWidth={2} />
            </Link>
          ) : navbarMeta?.onBack ? (
            <button
              type="button"
              onClick={navbarMeta.onBack}
              className="grid size-8 shrink-0 place-items-center rounded-full border border-border bg-surface-subtle text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Go back"
              title="Go back"
            >
              <ArrowLeft className="size-4" strokeWidth={2} />
            </button>
          ) : (
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-border bg-surface-subtle text-muted-foreground">
              {navbarMeta?.icon ?? <LayoutDashboard className="size-4" strokeWidth={1.75} />}
            </span>
          )}

          <div className="flex min-w-0 flex-col justify-center">
            <span className="type-headline truncate text-xs font-medium text-muted-foreground leading-tight">
              {displaySection}
            </span>
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold tracking-tight text-muted-foreground leading-tight">
                {displayTitle}
              </span>
              {navbarMeta?.badge}
            </div>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {navbarMeta?.search ? (
            <div className="flex items-center">
              {navbarMeta.search}
            </div>
          ) : null}
          {navbarMeta?.refresh ? (
            <button
              type="button"
              className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
              aria-label={navbarMeta.refresh.label}
              title={navbarMeta.refresh.label}
              disabled={navbarMeta.refresh.busy}
              onClick={navbarMeta.refresh.onRefresh}
            >
              <RefreshCw
                className={`size-4 ${navbarMeta.refresh.busy ? "animate-spin" : ""}`}
                strokeWidth={1.75}
              />
            </button>
          ) : null}
          <PageActionsSlot className="flex items-center gap-2 empty:hidden" />
        </div>
      </div>
    </header>
  );
}

function RightSidebar({
  contentPage,
  pageKey,
}: {
  contentPage: boolean;
  pageKey: string;
}) {
  const navbarMeta = usePageNavbarMeta();
  const { collapsed, setCollapsed } = usePageRightSidebar();
  const expandSidebar = useCallback(() => setCollapsed(false), [setCollapsed]);
  const pageRightSidebarOpen = contentPage || Boolean(navbarMeta?.rightSidebar);

  return (
    <aside
      data-testid="right-sidebar"
      data-collapsed={collapsed ? "true" : "false"}
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-l border-border bg-sidebar lg:flex",
        collapsed
          ? "w-14"
          : pageRightSidebarOpen && navbarMeta?.rightSidebarWidth === "wide"
            ? "w-[420px]"
            : "w-64"
      )}
    >
      {navbarMeta?.rightSidebarHeader === false ? null : (
        <div className="flex h-10 shrink-0 items-center border-b border-border px-2">
          <button
            type="button"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label={collapsed ? "Show right sidebar" : "Hide right sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Show right sidebar" : "Hide right sidebar"}
            onClick={() => setCollapsed((current) => !current)}
          >
            {collapsed ? (
              <PanelLeft className="size-4" strokeWidth={1.75} />
            ) : (
              <PanelRight className="size-4" strokeWidth={1.75} />
            )}
          </button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        {contentPage && !navbarMeta ? (
          <div className="h-full w-full bg-assistant-sidebar" />
        ) : navbarMeta?.rightSidebar ? (
          <PageRightSidebarSlot />
        ) : (
          <WorkspaceRightSidebar
            pageKey={pageKey}
            collapsed={collapsed}
            panel={navbarMeta?.rightSidebarPanel}
            onExpand={expandSidebar}
          />
        )}
      </div>
    </aside>
  );
}

export function AdminTemplate({
  children,
  pageTitle = "Admin Panel",
  theme = "default",
  projectName = "Eterc",
  projectDescriptor = "CMS workspace",
  accountName = "Administrator",
  accountEmail = "Eterc account",
}: {
  children: ReactNode;
  pageTitle?: string;
  theme?: string;
  projectName?: string;
  projectDescriptor?: string;
  accountName?: string;
  accountEmail?: string;
}) {
  const pathname = usePathname();
  const current_path = to_public_path(pathname);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [liveProject, setLiveProject] = useState({
    name: projectName,
    descriptor: projectDescriptor,
  });
  const navbarMeta = usePageNavbarMeta();
  const contentPage = current_path === "/admin/content";
  const editorPage = current_path === "/admin/website";
  const settingsPage = is_settings_path(current_path);
  const immersive = contentPage || editorPage;
  const compactSidebar = sidebarCollapsed;

  useEffect(() => {
    setLiveProject({ name: projectName, descriptor: projectDescriptor });
  }, [projectDescriptor, projectName]);

  useEffect(() => {
    const onProjectIdentity = (event: Event) => {
      const detail = (event as CustomEvent<{ name?: unknown; descriptor?: unknown }>)
        .detail;
      if (!detail || typeof detail.name !== "string" || !detail.name.trim()) return;
      setLiveProject({
        name: detail.name,
        descriptor:
          typeof detail.descriptor === "string" ? detail.descriptor : "",
      });
    };
    window.addEventListener("eterc:project-identity", onProjectIdentity);
    return () =>
      window.removeEventListener("eterc:project-identity", onProjectIdentity);
  }, []);

  const [section, current] = breadcrumb_items(current_path, pageTitle);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setAccountOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const close_mobile = useCallback(
    () => setMobileOpen(false),
    [setMobileOpen],
  );
  const expand_sidebar = useCallback(
    () => setSidebarCollapsed(false),
    [setSidebarCollapsed],
  );
  const collapse_sidebar = useCallback(
    () => setSidebarCollapsed(true),
    [setSidebarCollapsed],
  );
  const toggle_account = useCallback(
    () => setAccountOpen((open) => !open),
    [setAccountOpen],
  );

  return (
    <PageActionsProvider pageKey={current_path}>
      <div
        data-theme={theme}
        className={cn(
          "bg-background text-foreground",
          immersive
            ? "fixed inset-0 overflow-hidden"
            : "min-h-screen",
        )}
        onClick={() => setAccountOpen(false)}
      >
        <div className={cn("flex min-h-screen", immersive && "h-full min-h-0")}>
          {compactSidebar ? (
              <aside data-testid="main-sidebar" className="sticky top-0 hidden h-screen w-14 shrink-0 border-r border-border bg-sidebar md:flex">
                <CollapsedAdminSidebar
                  activePath={current_path}
                  allowExpand
                  accountName={accountName}
                  accountEmail={accountEmail}
                  onExpand={expand_sidebar}
                  onToggleAccount={toggle_account}
                />
              </aside>
            ) : (
              <aside data-testid="main-sidebar" className="sticky top-0 hidden h-screen w-(--sidebar-width) shrink-0 border-r border-border bg-sidebar md:flex">
                <AdminSidebar
                  activePath={current_path}
                  mobile={false}
                  projectName={liveProject.name}
                  projectDescriptor={liveProject.descriptor}
                  accountName={accountName}
                  accountEmail={accountEmail}
                  accountOpen={accountOpen}
                  onClose={close_mobile}
                  onCollapse={collapse_sidebar}
                  onToggleAccount={toggle_account}
                />
              </aside>
            )
          }

          {!editorPage && contentPage ? (
            <aside className="sticky top-0 hidden h-screen w-48 shrink-0 border-r border-border bg-assistant-sidebar md:flex">
              <PageSidebarSlot />
            </aside>
          ) : !editorPage && settingsPage ? (
            <aside className="sticky top-0 hidden h-screen w-48 shrink-0 border-r border-border bg-assistant-sidebar md:flex">
              <SettingsSidebar activePath={current_path} />
            </aside>
          ) : !editorPage && navbarMeta?.pageSidebar ? (
            <aside className="sticky top-0 hidden h-screen w-48 shrink-0 border-r border-border bg-assistant-sidebar md:flex">
              <PageSidebarSlot />
            </aside>
          ) : null}

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <TopHeader
              section={section}
              current={current}
              sidebarCollapsed={compactSidebar}
              showSidebarToggle={true}
              editorPage={editorPage}
              setSidebarCollapsed={setSidebarCollapsed}
              setMobileOpen={setMobileOpen}
            />

            <main
              className={cn(
                "min-h-0 flex-1 bg-background",
                editorPage
                  ? "flex flex-col overflow-hidden p-0"
                  : contentPage
                    ? "flex flex-col overflow-hidden px-4 py-0 sm:px-6 lg:px-8"
                    : "px-4 py-6 sm:px-6 lg:px-8 lg:py-8",
              )}
            >
              <div
                className={cn(
                  "mx-auto w-full max-w-[1560px]",
                  immersive && "mx-0 h-full min-h-0 max-w-none",
                )}
              >
                {settingsPage ? (
                  <div className="pb-3 md:hidden">
                    <SettingsMobileNav activePath={current_path} />
                  </div>
                ) : null}
                {children}
              </div>
            </main>
          </div>

          {!editorPage ? (
            <RightSidebar contentPage={contentPage} pageKey={current_path} />
          ) : null}
        </div>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 md:hidden" onClick={close_mobile}>
            <div className="absolute inset-0 bg-overlay" />
            <aside
              className="relative flex h-full w-(--sidebar-width) flex-col border-r border-border bg-sidebar"
              onClick={(event) => event.stopPropagation()}
            >
              <AdminSidebar
                activePath={current_path}
                mobile
                projectName={liveProject.name}
                projectDescriptor={liveProject.descriptor}
                accountName={accountName}
                accountEmail={accountEmail}
                accountOpen={accountOpen}
                onClose={close_mobile}
                onCollapse={collapse_sidebar}
                onToggleAccount={toggle_account}
              />
            </aside>
          </div>
        ) : null}
      </div>
    </PageActionsProvider>
  );
}
