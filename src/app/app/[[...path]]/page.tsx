import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { run_request, type EtRunResult } from "@/engine/dispatch";
import { EtRedirectSignal } from "@/engine/signals";
import { EtUiProvider } from "@/engine/ui/EtUiProvider";

export const instant = false;

export default async function AppRuntimeRoute({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[]>>;
}) {
  const { path = [] } = await params;
  const query = await searchParams;
  await connection();

  let result: EtRunResult;
  try {
    result =
      path.length === 0
        ? await run_request({
            segments: ["app_runtime", "index"],
            query,
            canSetCookies: false,
          })
        : await run_request({
            segments: ["app_runtime", "page"],
            query: {
              ...query,
              app: path[0] ?? "",
              page: path.slice(1).join("/"),
            },
            canSetCookies: false,
          });
  } catch (error) {
    if (error instanceof EtRedirectSignal) {
      redirect(error.url);
    }
    throw error;
  }

  if (result.status === 404) notFound();

  return (
    <EtUiProvider
      errors={result.errors}
      flash={result.flash}
      csrf_token={result.csrf_token}
    >
      {result.node}
    </EtUiProvider>
  );
}
