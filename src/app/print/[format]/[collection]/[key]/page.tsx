import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { run_request, type EtRunResult } from "@/engine/dispatch";
import { EtRedirectSignal } from "@/engine/signals";
import { EtUiProvider } from "@/engine/ui/EtUiProvider";

export const instant = false;

export default async function PrintRoute({
  params,
  searchParams,
}: {
  params: Promise<{ format?: string; collection?: string; key?: string }>;
  searchParams: Promise<Record<string, string | string[]>>;
}) {
  const { format = "", collection = "", key = "" } = await params;
  const query = await searchParams;
  await connection();

  let result: EtRunResult;
  try {
    result = await run_request({
      segments: ["print", "show"],
      query: { ...query, format, collection, key: decodeURIComponent(key) },
      canSetCookies: false,
    });
  } catch (error) {
    if (error instanceof EtRedirectSignal) redirect(error.url);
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
