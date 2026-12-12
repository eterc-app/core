import type { EtViewProps } from "@/engine/views-registry";
import type {
  LoginBrandSettings,
  LoginSignupMode,
} from "@/modules/login/login-types";
import { AuthShell } from "@/modules/login/views/AuthShell";

export function SignupSent({ data }: EtViewProps) {
  const brand = (data.brand as LoginBrandSettings | undefined) ?? undefined;
  const mode: LoginSignupMode = data.mode === "request" ? "request" : "open";
  const loginUrl = String(data.login_url ?? "");

  return (
    <AuthShell title="Check your email" brand={brand}>
      <p className="text-sm text-muted-foreground">
        If that address can be registered, we sent a link to confirm it.
        {mode === "request"
          ? " Open the link to submit your access request."
          : " Open the link to set your password and finish creating your account."}
      </p>

      <p className="mt-4 text-sm text-muted-foreground">
        The link expires in 24 hours. Check your spam folder if it does not
        arrive.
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
