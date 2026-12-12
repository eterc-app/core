import Link from "next/link";
import { get_cms_project_settings } from "@/modules/cms/cms-project";
import { AppAccountMenu } from "./app-account-menu";
import { TasksMenu } from "./tasks-menu";

type AppTopBarProps = {
  active?: "apps" | "tasks" | "admin";
  activeTab?: "tasks" | "notifications";
  userLabel?: string;
  admin?: boolean;
};

function NavItem({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
        active
          ? "bg-muted font-semibold text-foreground"
          : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
      }`}
    >
      {children}
    </Link>
  );
}

/**
 * Shared top bar for the `/app` surface. The per-app pages have their own
 * `AppNav`; this covers the launcher and other app-runtime screens that have no
 * app menu of their own.
 */
export function AppTopBar({
  active = "apps",
  activeTab = "tasks",
  userLabel = "",
  admin = false,
}: AppTopBarProps) {
  const project = get_cms_project_settings();
  const projectName = project.name.trim() || "Apps";

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-1 border-b border-border bg-sidebar px-6 sm:px-8 lg:px-10">
      <span
        className="mr-2 max-w-48 truncate text-sm font-semibold"
        title={projectName}
      >
        {projectName}
      </span>
      <span className="text-muted-foreground/60">/</span>
      <span className="truncate text-sm text-muted-foreground">Apps</span>

      <nav className="ml-2 flex items-center gap-1" aria-label="Application">
        <NavItem href="/app" active={active === "apps"}>
          Apps
        </NavItem>
        <TasksMenu active={active === "tasks"} current={activeTab} />
      </nav>

      <div className="ml-auto flex shrink-0 items-center">
        <AppAccountMenu userLabel={userLabel} admin={admin} />
      </div>
    </header>
  );
}
