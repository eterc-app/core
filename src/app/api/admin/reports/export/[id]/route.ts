import { NextResponse, type NextRequest } from "next/server";
import { connection } from "next/server";
import { build_request } from "@/engine/dispatch";
import { run_with_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import { require_admin_user } from "@/modules/cms/cms-access";
import { get_report, run_report } from "@/modules/reports/report-store";
import {
  report_export_filename,
  report_to_csv,
  report_to_xlsx,
} from "@/modules/reports/report-export";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;
  const format = request.nextUrl.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  try {
    const request_context = await build_request({
      segments: [],
      isAjax: true,
      canSetCookies: true,
      method: "GET",
    });
    const principal = await run_with_context(request_context, () =>
      require_admin_user()
    );
    const report = await get_report(id);
    const result = await run_report({ report, principal });
    const filename = report_export_filename(result, format);
    if (format === "xlsx") {
      const buffer = await report_to_xlsx(result);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    return new NextResponse(report_to_csv(result), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof EtHttpError
            ? error.message
            : "The report could not be exported.",
      },
      { status: error instanceof EtHttpError ? error.status : 500 }
    );
  }
}
