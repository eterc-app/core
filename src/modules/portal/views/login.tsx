import type { EtViewProps } from "@/engine/views-registry";
import { EtForm } from "@/engine/ui/EtForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CmsApp } from "@/modules/cms/cms-apps";

export default function PortalLogin({
  app,
  message,
  next,
  email,
  signup,
  labels,
}: EtViewProps) {
  const currentApp = app as CmsApp | undefined;
  const nextPath = String(next ?? "");
  const canSignup = signup === true;
  const text = (labels ?? {}) as Record<string, string>;
  const t = (key: string, fallback: string) => text[key] ?? fallback;
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6 bg-background p-6">
        <header className="space-y-1 text-center">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {currentApp?.name ?? "Portal"}
          </p>
          <h1 className="text-xl font-semibold">
            {t("portal.sign_in", "Sign in")}
          </h1>
          <p className="text-sm text-muted-foreground">
            Use the email address and password for your account.
          </p>
        </header>
        {message ? (
          <p className="rounded-lg border border-border bg-surface-subtle px-3 py-2 text-sm">
            {String(message)}
          </p>
        ) : null}
        <EtForm
          action="portal/auth_login"
          hidden={{ app: currentApp?.slug ?? "", next: nextPath }}
          className="space-y-4"
        >
          <div className="grid gap-3">
            <Label htmlFor="portal-email">{t("portal.email", "Email")}</Label>
            <Input
              id="portal-email"
              name="email"
              type="email"
              autoComplete="email"
              defaultValue={String(email ?? "")}
              required
            />
          </div>
          <div className="grid gap-3">
            <Label htmlFor="portal-password">{t("portal.password", "Password")}</Label>
            <Input
              id="portal-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          <Button type="submit" className="w-full">
            {t("portal.sign_in", "Login")}
          </Button>
        </EtForm>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <a href="/portal/forgot" className="hover:text-foreground">
            {t("portal.forgot", "Forgot password?")}
          </a>
          {canSignup ? (
            <a href="/signup" className="font-semibold text-foreground hover:underline">
              {t("portal.create_account", "Create account")}
            </a>
          ) : (
            <span>{t("portal.invitation_only", "Invitation only")}</span>
          )}
        </div>
      </div>
    </div>
  );
}
