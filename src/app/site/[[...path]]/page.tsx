import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { connection } from "next/server";
import { run_request, type EtRunResult } from "@/engine/dispatch";
import { EtUiProvider } from "@/engine/ui/EtUiProvider";
import { load_published_site_page } from "@/modules/site/site-store";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}): Promise<Metadata> {
  const { path = [] } = await params;
  const page = await load_published_site_page(`/${path.join("/")}`);
  if (!page) return { title: "Page not found" };
  return {
    title: page.seo.title || page.title,
    description: page.seo.description || undefined,
    robots: page.seo.noindex ? { index: false, follow: false } : undefined,
    openGraph: page.seo.image ? { images: [page.seo.image] } : undefined,
  };
}

export default async function SiteRoute({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[]>>;
}) {
  const { path = [] } = await params;
  const query = await searchParams;
  await connection();

  const result: EtRunResult = await run_request({
    segments: ["site", "show"],
    query: { ...query, path: path.join("/") },
    canSetCookies: false,
  });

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
