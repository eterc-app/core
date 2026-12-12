import type { EtViewProps } from "@/engine/views-registry";
import type { CmsApp } from "@/modules/cms/cms-apps";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import { AppTopBar } from "./app-topbar";

export default function AppLauncher({ apps, principal }: EtViewProps) {
  const list = (Array.isArray(apps) ? apps : []) as CmsApp[];
  const currentPrincipal = principal as CmsPrincipal | undefined;
  const label = String(currentPrincipal?.label ?? "Signed in");
  const admin = Boolean(currentPrincipal?.role?.admin_access);

  return (
    <div className="min-h-screen bg-background">
      <AppTopBar active="apps" userLabel={label} admin={admin} />

      <main className="px-6 py-6 sm:px-8 lg:px-10">
        <div className="mx-auto w-full max-w-[104rem]">
          {list.length === 0 ? (
            <div className="bg-background p-10 text-center">
              <h2 className="text-base font-semibold">No apps available</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Ask an administrator to grant your role access to an app.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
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
    </div>
  );
}
