import type { EtViewProps } from "@/engine/views-registry";
import { EtForm } from "@/engine/ui/EtForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function PortalAccept({
  token,
  email,
  name,
}: EtViewProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md space-y-6 bg-background p-6">
        <header className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Portal invitation
          </p>
          <h1 className="text-xl font-semibold">Set your password</h1>
          <p className="text-sm text-muted-foreground">
            You are accepting the invitation for{" "}
            <span className="font-medium text-foreground">{String(email ?? "")}</span>.
          </p>
        </header>
        <EtForm
          action="portal/auth_accept"
          hidden={{ token: String(token ?? "") }}
          className="space-y-4"
        >
          <div className="grid gap-3">
            <Label htmlFor="portal-name">Your name</Label>
            <Input
              id="portal-name"
              name="name"
              defaultValue={String(name ?? "")}
              autoComplete="name"
            />
          </div>
          <div className="grid gap-3">
            <Label htmlFor="portal-new-password">Password</Label>
            <Input
              id="portal-new-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
            <p className="text-xs text-muted-foreground">
              At least 8 characters.
            </p>
          </div>
          <div className="grid gap-3">
            <Label htmlFor="portal-confirm-password">Confirm password</Label>
            <Input
              id="portal-confirm-password"
              name="confirm_password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <Button type="submit" className="w-full">
            Accept
          </Button>
        </EtForm>
      </div>
    </div>
  );
}
