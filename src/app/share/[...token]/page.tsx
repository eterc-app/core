import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { run_request, type EtRunResult } from "@/engine/dispatch";
import { EtRedirectSignal } from "@/engine/signals";
import { EtUiProvider } from "@/engine/ui/EtUiProvider";

export const instant = false;

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function PublicShareRoute({
  params,
  searchParams,
}: {
  params: Promise<{ token?: string[] }>;
  searchParams: Promise<Record<string, string | string[]>>;
}) {
  const { token = [] } = await params;
  const query = await searchParams;
  await connection();

  let result: EtRunResult;
  try {
    result = await run_request({
      segments: ["public_share", "show"],
      query: { ...query, token: token.join("/") },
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
