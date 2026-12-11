import { NextRequest, NextResponse } from "next/server";
import { revoke_app_share_session } from "@/modules/cms/cms-apps";
import { write_audit_event } from "@/modules/cms/cms-audit-event";
import { APP_SHARE_SSO_COOKIE } from "@/modules/public_share/share-sso";

function safeShareToken(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 200);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const sessionId = request.cookies.get(APP_SHARE_SSO_COOKIE)?.value ?? "";
  if (sessionId) {
    await revoke_app_share_session(sessionId);
    await write_audit_event({
      actorKind: "public",
      action: "app_share.sso_logout",
      subject: sessionId.slice(0, 24),
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    });
  }
  const share = safeShareToken(request.nextUrl.searchParams.get("share") ?? "");
  const response = NextResponse.redirect(
    new URL(share ? `/share/${share}` : "/", request.url)
  );
  response.cookies.delete(APP_SHARE_SSO_COOKIE);
  return response;
}
