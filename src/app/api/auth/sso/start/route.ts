import { NextRequest, NextResponse } from "next/server";
import { start_app_share_sso } from "@/modules/public_share/share-sso";

function safeShareToken(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 200);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const token = safeShareToken(request.nextUrl.searchParams.get("share") ?? "");
  if (!token) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  const returnToRaw = request.nextUrl.searchParams.get("return") ?? "";
  const returnTo = /^\/share\/[A-Za-z0-9_-]+/.test(returnToRaw)
    ? returnToRaw.slice(0, 2000)
    : `/share/${token}`;
  const redirectUri = new URL(
    "/api/auth/sso/callback",
    request.nextUrl.origin
  ).toString();

  try {
    const authorizeUrl = await start_app_share_sso({
      shareToken: token,
      redirectUri,
      returnTo,
    });
    const response = NextResponse.redirect(authorizeUrl);
    response.cookies.set("eterc_share_pending", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 600,
    });
    return response;
  } catch {
    return NextResponse.redirect(
      new URL(`/share/${token}?sso_error=unavailable`, request.url)
    );
  }
}
