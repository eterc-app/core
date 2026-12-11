import type { ReactNode } from "react";
import { connection } from "next/server";
import { build_request } from "@/engine/dispatch";
import { run_with_context } from "@/engine/request-context";
import { resolve_principal } from "@/modules/cms/cms-access";
import { get_cms_project_settings } from "@/modules/cms/cms-project";
import { AdminShell } from "@/templates/AdminShell";

// The shell resolves the signed-in principal before the page runs, so this
// segment must render per request rather than during prerendering.
export const instant = false;

// The shell sits above the catch-all segment so the sidebar, top bar, and their
// state stay mounted while the page swaps between admin working areas. Keeping
// it inside `[[...segments]]` made Next treat it as part of the changed dynamic
// segment and remount it on every navigation.
export default async function ShellLayout({ children }: { children: ReactNode }) {
  await connection();
  const project = get_cms_project_settings();
  let principal: Awaited<ReturnType<typeof resolve_principal>> | undefined;
  try {
    const request = await build_request({
      segments: [],
      canSetCookies: false,
    });
    principal = await run_with_context(request, () =>
      resolve_principal({ requireApiAccess: false })
    );
  } catch {
    principal = undefined;
  }

  const accountName =
    principal?.user_username || principal?.user_email || "Administrator";
  const accountEmail =
    principal?.user_email || principal?.label || "Eterc account";

  return (
    <AdminShell
      projectName={project.name}
      projectDescriptor={project.descriptor}
      accountName={accountName}
      accountEmail={accountEmail}
    >
      {children}
    </AdminShell>
  );
}
