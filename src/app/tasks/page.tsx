import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { build_request, run_request, type EtRunResult } from "@/engine/dispatch";
import { run_with_context } from "@/engine/request-context";
import { EtRedirectSignal } from "@/engine/signals";
import { EtUiProvider } from "@/engine/ui/EtUiProvider";
import { resolve_principal } from "@/modules/cms/cms-access";
import { AppTopBar } from "@/modules/app_runtime/views/app-topbar";

export const instant = false;

export default async function TasksRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[]>>;
}) {
  const query = await searchParams;
  await connection();

  let result: EtRunResult;
  try {
    result = await run_request({
      segments: ["tasks", "index"],
      query,
      canSetCookies: false,
    });
  } catch (error) {
    if (error instanceof EtRedirectSignal) redirect(error.url);
    throw error;
  }

  if (result.status === 404) notFound();

  const tabValue = Array.isArray(query.tab) ? query.tab[0] : query.tab;
  const activeTab = tabValue === "notifications" ? "notifications" : "tasks";

  let principal: Awaited<ReturnType<typeof resolve_principal>> | undefined;
  try {
    const request = await build_request({ segments: [], canSetCookies: false });
    principal = await run_with_context(request, () =>
      resolve_principal({ requireApiAccess: false })
    );
  } catch {
    principal = undefined;
  }

  return (
    <div className="min-h-screen bg-background">
      <AppTopBar
        active="tasks"
        activeTab={activeTab}
        userLabel={principal?.label ?? ""}
        admin={Boolean(principal?.role?.admin_access)}
      />
      <div className="px-6 py-6 sm:px-8 lg:px-10">
        <EtUiProvider
          errors={result.errors}
          flash={result.flash}
          csrf_token={result.csrf_token}
        >
          {result.node}
        </EtUiProvider>
      </div>
    </div>
  );
}
