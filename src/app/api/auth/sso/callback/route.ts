import { NextRequest, NextResponse } from "next/server";
import {
  APP_SHARE_SSO_COOKIE,
  complete_app_share_sso,
} from "@/modules/public_share/share-sso";

function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    ""
  );
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const state = request.nextUrl.searchParams.get("state") ?? "";
  const code = request.nextUrl.searchParams.get("code") ?? "";
  const pending = request.cookies.get("eterc_share_pending")?.value ?? "";
  const fallback = /^[A-Za-z0-9_-]{1,200}$/.test(pending)
    ? `/share/${pending}`
    : "/";

  try {
    const result = await complete_app_share_sso({
      state,
      code,
      ip: clientIp(request),
      userAgent: request.headers.get("user-agent") ?? "",
    });
    const returnTo = /^\/share\/[A-Za-z0-9_-]+/.test(result.returnTo)
      ? result.returnTo
      : `/share/${result.shareToken}`;
    const response = NextResponse.redirect(
      new URL(returnTo, request.url)
    );
    response.cookies.set(APP_SHARE_SSO_COOKIE, result.sessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 8 * 60 * 60,
    });
    response.cookies.delete("eterc_share_pending");
    return response;
  } catch {
    const response = NextResponse.redirect(
      new URL(`${fallback}?sso_error=denied`, request.url)
    );
    response.cookies.delete("eterc_share_pending");
    return response;
  }
}
