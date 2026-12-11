import type { EtViewProps } from "@/engine/views-registry";
import { EtForm } from "@/engine/ui/EtForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PortalUser } from "@/modules/portal/portal-auth";

function format_time(value: number | null): string {
  if (!value) return "—";
  return new Date(value * 1000).toLocaleString();
}

export default function PortalProfile({
  user,
  links,
  sessions,
  apps,
}: EtViewProps) {
  const current = user as PortalUser;
  const principalLinks = (Array.isArray(links) ? links : []) as Array<{
    id: number;
    collection: string;
    record_key: string;
  }>;
  const currentSessions = (Array.isArray(sessions) ? sessions : []) as Array<{
    id: string;
    app_id: string | null;
    ip: string;
    created_at: number;
    expires_at: number;
    revoked_at: number | null;
  }>;
  const portalApps = (Array.isArray(apps) ? apps : []) as Array<{
    id: string;
    name: string;
    slug: string;
  }>;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 py-3 sm:px-8">
          <a href="/portal" className="text-sm font-semibold">
            Your portal
          </a>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>{current?.email}</span>
            <a href="/portal/logout" className="hover:text-foreground">
              Sign out
            </a>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-8">
        <header>
          <h1 className="text-2xl font-semibold">{current?.name || "Profile"}</h1>
          <p className="text-sm text-muted-foreground">{current?.email}</p>
        </header>

        <section className="grid gap-4 bg-background p-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Status
            </p>
            <p className="mt-1 text-sm capitalize">{current?.status}</p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Last sign-in
            </p>
            <p className="mt-1 text-sm">{format_time(current?.last_login_at ?? null)}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Portals
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {portalApps.length === 0 ? (
                <span className="text-sm text-muted-foreground">None</span>
              ) : (
                portalApps.map((app) => (
                  <a
                    key={app.id}
                    href={`/portal/${app.slug}`}
                    className="rounded-full border border-border px-3 py-1 text-xs hover:text-foreground"
                  >
                    {app.name}
                  </a>
                ))
              )}
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Linked records</h2>
          <div className="divide-y divide-border overflow-hidden bg-background">
            {principalLinks.length === 0 ? (
              <p className="px-4 py-4 text-sm text-muted-foreground">
                No records are linked to this account.
              </p>
            ) : (
              principalLinks.map((link) => (
                <div key={link.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="font-mono text-xs">{link.collection}</span>
                  <span className="truncate text-muted-foreground">{link.record_key}</span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Change password</h2>
          <EtForm
            action="portal/auth_change_password"
            className="space-y-4 bg-background p-5"
          >
            <div className="grid gap-3">
              <Label htmlFor="portal-current-password">Current password</Label>
              <Input
                id="portal-current-password"
                name="current_password"
                type="password"
                autoComplete="current-password"
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-3">
                <Label htmlFor="portal-next-password">New password</Label>
                <Input
                  id="portal-next-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
              <div className="grid gap-3">
                <Label htmlFor="portal-next-confirm">Confirm password</Label>
                <Input
                  id="portal-next-confirm"
                  name="confirm_password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
            </div>
            <Button type="submit">Update</Button>
          </EtForm>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Sessions</h2>
          <div className="overflow-hidden bg-background">
            {currentSessions.length === 0 ? (
              <p className="px-4 py-4 text-sm text-muted-foreground">
                No active sessions.
              </p>
            ) : (
              currentSessions.map((session) => (
                <div key={session.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 text-sm last:border-b-0">
                  <div>
                    <p className="font-medium">{session.ip || "Unknown IP"}</p>
                    <p className="text-xs text-muted-foreground">
                      Started {format_time(session.created_at)} · Expires{" "}
                      {format_time(session.expires_at)}
                    </p>
                  </div>
                  <span className="text-xs capitalize text-muted-foreground">
                    {session.revoked_at ? "revoked" : "active"}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
