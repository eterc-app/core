import type { EtViewProps } from "@/engine/views-registry";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { CmsApp } from "@/modules/cms/cms-apps";

export default function PortalEmpty({ app }: EtViewProps) {
  const currentApp = app as CmsApp;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md space-y-4 p-6">
        <p className="type-headline">{currentApp.name}</p>
        <h1 className="type-title">No published portal pages</h1>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/portal">Portal</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/portal/profile">Profile</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/portal/logout">Signout</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
