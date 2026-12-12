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

export function SignupConfirm({ data }: EtViewProps) {
  const brand = (data.brand as LoginBrandSettings | undefined) ?? undefined;
  const mode: LoginSignupMode = data.mode === "request" ? "request" : "open";
  const token = String(data.token ?? "");

  return (
    <AuthShell title="Confirm your email" brand={brand}>
      <p className="text-sm text-muted-foreground">
        {mode === "request"
          ? "Confirm this address to submit your access request for review."
          : "Set a password to finish creating your account."}
      </p>

      <ValidationErrors />

      <EtForm
        action="signup/confirm"
        className="mt-5 space-y-5"
        hidden={{ token }}
      >
        {mode === "request" ? null : (
          <>
            <div className="grid gap-3">
              <Label htmlFor="confirm-password">Password</Label>
              <Input
                id="confirm-password"
                type="password"
                name="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={200}
                required
              />
            </div>

            <div className="grid gap-3">
              <Label htmlFor="confirm-password-again">Confirm password</Label>
              <Input
                id="confirm-password-again"
                type="password"
                name="confirm_password"
                autoComplete="new-password"
                minLength={12}
                maxLength={200}
                required
              />
            </div>
          </>
        )}

        <Button type="submit" className="w-full">
          Confirm
        </Button>
      </EtForm>
    </AuthShell>
  );
}
