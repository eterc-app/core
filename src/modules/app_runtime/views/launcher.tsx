import type { EtViewProps } from "@/engine/views-registry";
import type { CmsApp } from "@/modules/cms/cms-apps";

export default function AppLauncher({ apps, principal }: EtViewProps) {
  const list = (Array.isArray(apps) ? apps : []) as CmsApp[];
  const label = String(
    (principal as { label?: string } | undefined)?.label ?? "Signed in"
  );

  return (
    <main className="min-h-screen bg-background px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
          <div>
            <p className="type-headline">Workspace</p>
            <h1 className="type-title">Apps</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Signed in as {label}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="/tasks"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Tasks
            </a>
            <a
              href="/login/logout"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Sign out
            </a>
          </div>
        </header>

        {list.length === 0 ? (
          <div className="bg-background p-10 text-center">
            <h2 className="text-base font-semibold">No apps available</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Ask an administrator to grant your role access to an app.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((app) => (
              <a
                key={app.id}
                href={`/app/${app.slug}`}
                className="group bg-background p-5 transition-colors hover:bg-surface-subtle"
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-lg border border-border bg-surface-subtle text-muted-foreground group-hover:text-foreground">
                    {app.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold">{app.name}</h2>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      /{app.slug}
                    </p>
                  </div>
                </div>
                <p className="mt-4 line-clamp-2 text-sm text-muted-foreground">
                  {app.description || "No description"}
                </p>
              </a>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
