import type { EtViewProps } from "@/engine/views-registry";
import { EtForm } from "@/engine/ui/EtForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function PortalReset({ token, email }: EtViewProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6 bg-background p-6">
        <header className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Portal
          </p>
          <h1 className="text-xl font-semibold">Choose a new password</h1>
          <p className="text-sm text-muted-foreground">{String(email ?? "")}</p>
        </header>
        <EtForm
          action="portal/auth_reset"
          hidden={{ token: String(token ?? "") }}
          className="space-y-4"
        >
          <div className="grid gap-3">
            <Label htmlFor="portal-reset-password">New password</Label>
            <Input
              id="portal-reset-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <div className="grid gap-3">
            <Label htmlFor="portal-reset-confirm">Confirm password</Label>
            <Input
              id="portal-reset-confirm"
              name="confirm_password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <Button type="submit" className="w-full">
            Update
          </Button>
        </EtForm>
      </div>
    </div>
  );
}
