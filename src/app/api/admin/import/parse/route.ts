import { NextResponse, type NextRequest } from "next/server";
import {
  build_request,
  flush_response_cookies,
  run_in_context,
} from "@/engine/dispatch";
import { run_with_context } from "@/engine/request-context";
import { EtHttpError, EtRedirectSignal } from "@/engine/signals";

/**
 * Multipart endpoint for Excel import parsing. The framework XHR route only
 * accepts JSON, so this route builds a normal Eterc request context from the
 * form body and dispatches to the CMS controller.
 */
export async function POST(request: NextRequest) {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > 11 * 1024 * 1024) {
    return NextResponse.json(
      { ok: false, error: "The workbook is larger than 10 MB." },
      { status: 413 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: "The upload body could not be read." },
      { status: 400 }
    );
  }

  const options = {
    segments: ["cms_admin", "data_import_parse"],
    formData,
    isAjax: true,
    canSetCookies: true,
    method: "POST",
  };
  const context = await build_request(options);

  try {
    const result = await run_with_context(context, () => run_in_context(options));
    await flush_response_cookies(context);
    if (result.error) {
      return NextResponse.json(
        { ok: false, error: result.error.message },
        { status: result.error.status }
      );
    }
    return NextResponse.json({ ok: true, ...(result.rawReturn as object) });
  } catch (error) {
    await flush_response_cookies(context);
    if (error instanceof EtRedirectSignal) {
      return NextResponse.json(
        {
          ok: false,
          error: "Your session has expired. Sign in and try again.",
          redirect: error.url,
        },
        { status: 401 }
      );
    }
    if (error instanceof EtHttpError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { ok: false, error: "The workbook could not be parsed." },
      { status: 500 }
    );
  }
}
