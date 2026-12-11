import type { EtViewProps } from "@/engine/views-registry";
import type { CmsApp } from "@/modules/cms/cms-apps";

export default function PortalLauncher({ apps, principal }: EtViewProps) {
  const portalApps = (Array.isArray(apps) ? apps : []) as CmsApp[];
  const label = String(
    (principal as { label?: string } | undefined)?.label ?? "Portal user"
  );
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-3 sm:px-8">
          <h1 className="text-sm font-semibold">Your portal</h1>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="max-w-48 truncate">{label}</span>
            <a href="/portal/tasks" className="hover:text-foreground">
              Tasks
            </a>
            <a href="/portal/profile" className="hover:text-foreground">
              Profile
            </a>
            <a href="/portal/logout" className="hover:text-foreground">
              Sign out
            </a>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-8">
        <header>
          <h2 className="text-2xl font-semibold">Welcome back</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a portal to continue.
          </p>
        </header>
        {portalApps.length === 0 ? (
          <div className="bg-background p-8 text-sm text-muted-foreground">
            No portals are available for your account yet. Contact your
            administrator.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {portalApps.map((app) => (
              <a
                key={app.id}
                href={`/portal/${app.slug}`}
                className="bg-background p-5 transition-colors hover:border-foreground/30"
              >
                <h3 className="font-semibold">{app.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {app.description || "Open this portal"}
                </p>
              </a>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
