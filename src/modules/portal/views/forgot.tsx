import type { EtViewProps } from "@/engine/views-registry";
import { EtForm } from "@/engine/ui/EtForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function PortalForgot({ sent, reset_url }: EtViewProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6 bg-background p-6">
        <header className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Portal
          </p>
          <h1 className="text-xl font-semibold">Reset your password</h1>
          <p className="text-sm text-muted-foreground">
            Enter your email and we will send a reset link.
          </p>
        </header>
        {sent ? (
          <div className="space-y-3 rounded-lg border border-border bg-surface-subtle px-3 py-3 text-sm">
            <p>
              If an active account exists for that address, a reset link has
              been sent.
            </p>
            {reset_url ? (
              <a href={String(reset_url)} className="break-all underline">
                {String(reset_url)}
              </a>
            ) : null}
          </div>
        ) : null}
        <EtForm action="portal/auth_forgot" className="space-y-4">
          <div className="grid gap-3">
            <Label htmlFor="portal-forgot-email">Email</Label>
            <Input
              id="portal-forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </div>
          <Button type="submit" className="w-full">
            Reset
          </Button>
        </EtForm>
        <a href="/portal" className="text-xs text-muted-foreground hover:text-foreground">
          ← Back to sign in
        </a>
      </div>
    </div>
  );
}
