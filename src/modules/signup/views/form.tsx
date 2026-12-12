import type { EtViewProps } from "@/engine/views-registry";
import { EtForm } from "@/engine/ui/EtForm";
import { ValidationErrors } from "@/engine/ui/ValidationErrors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  LoginBrandSettings,
  LoginSignupMode,
} from "@/modules/login/login-types";
import { AuthShell } from "@/modules/login/views/AuthShell";

export function SignupIndex({ data }: EtViewProps) {
  const brand = (data.brand as LoginBrandSettings | undefined) ?? undefined;
  const mode: LoginSignupMode = data.mode === "request" ? "request" : "open";
  const loginUrl = String(data.login_url ?? "");

  return (
    <AuthShell title="Create your account" brand={brand}>
      <ValidationErrors />

      <EtForm action="signup/submit" className="space-y-5" autoComplete="on">
        {mode === "request" ? (
          <div className="grid gap-3">
            <Label htmlFor="signup-username">Username</Label>
            <Input
              id="signup-username"
              type="text"
              name="username"
              autoComplete="username"
              minLength={2}
              maxLength={50}
              required
            />
          </div>
        ) : null}

        <div className="grid gap-3">
          <Label htmlFor="signup-email">Email</Label>
          <Input
            id="signup-email"
            type="email"
            name="email"
            autoComplete="email"
            maxLength={190}
            required
          />
        </div>

        <div className="grid gap-3">
          <Label htmlFor="signup-name">Name</Label>
          <Input
            id="signup-name"
            type="text"
            name="name"
            autoComplete="name"
            maxLength={80}
          />
        </div>

        {mode === "request" ? (
          <div className="grid gap-3">
            <Label htmlFor="signup-message">Note</Label>
            <Input
              id="signup-message"
              type="text"
              name="message"
              maxLength={500}
              autoComplete="off"
            />
          </div>
        ) : null}

        <Button type="submit" className="w-full">
          {mode === "request" ? "Request" : "Create"}
        </Button>
      </EtForm>

      <p className="mt-3 text-center text-xs text-muted-foreground">
        {mode === "request"
          ? "We will email a link to confirm your address. An administrator reviews verified requests."
          : "We will email a link to confirm your address and set a password."}
      </p>

      <p className="mt-5 border-t border-border pt-4 text-center text-sm">
        <a
          className="font-semibold text-foreground underline-offset-4 hover:underline"
          href={loginUrl}
        >
          Back to login
        </a>
      </p>
    </AuthShell>
  );
}
