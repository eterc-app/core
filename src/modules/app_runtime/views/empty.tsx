import type { EtViewProps } from "@/engine/views-registry";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { CmsApp, CmsAppPage } from "@/modules/cms/cms-apps";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import { AppTopBar } from "./app-topbar";

export default function AppRuntimeEmpty({
  app,
  principal,
  pages,
  portal,
}: EtViewProps) {
  const currentApp = app as CmsApp;
  const currentPrincipal = principal as CmsPrincipal;
  const drafts = (Array.isArray(pages) ? pages : []) as CmsAppPage[];
  const admin = Boolean(currentPrincipal?.role?.admin_access);
  const hasPortal = portal === true;
  const label = String(currentPrincipal?.label ?? "Signed in");

  return (
    <div className="min-h-screen bg-background">
      <AppTopBar active="apps" userLabel={label} admin={admin} />

      <main className="flex min-h-[calc(100vh-3rem)] items-center justify-center px-4">
        <div className="w-full max-w-md space-y-4 p-6">
          <p className="type-headline">{currentApp.name}</p>
          <h1 className="type-title">No published staff pages</h1>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/app">Apps</Link>
            </Button>
            {admin && hasPortal ? (
              <Button asChild variant="outline">
                <Link href={`/portal/${currentApp.slug}`}>Portal</Link>
              </Button>
            ) : null}
            {admin ? (
              <Button asChild variant="outline">
                <Link href="/admin/apps">Builder</Link>
              </Button>
            ) : null}
          </div>
          {admin && drafts.length > 0 ? (
            <div className="grid gap-2">
              <p className="text-sm font-medium">Drafts</p>
              {drafts.map((page) => (
                <Button key={page.id} asChild variant="outline">
                  <Link href={`/app/${currentApp.slug}/${page.slug}?preview=1`}>
                    {page.name}
                  </Link>
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
