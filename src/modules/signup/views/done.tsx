import type { EtViewProps } from "@/engine/views-registry";
import type { LoginBrandSettings } from "@/modules/login/login-types";
import { AuthShell } from "@/modules/login/views/AuthShell";

export function SignupDone({ data }: EtViewProps) {
  const brand = (data.brand as LoginBrandSettings | undefined) ?? undefined;
  const verified = data.verified === true;
  const loginUrl = String(data.login_url ?? "");

  return (
    <AuthShell
      title={verified ? "Request received" : "Link not valid"}
      brand={brand}
    >
      <p className="text-sm text-muted-foreground">
        {verified
          ? "Your email is confirmed. An administrator will review the request and email you a link to set your password."
          : "This confirmation link is invalid, already used, or has expired. Submit the form again to request a new link."}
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
