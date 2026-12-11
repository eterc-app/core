"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { to_public_path } from "@/engine/url-aliases";
import { AdminTemplate } from "@/templates/AdminTemplate";

const ADMIN_PAGE_TITLES: Record<string, string> = {
  "/admin": "Data Model",
  "/admin/apps": "Apps",
  "/admin/appearance": "Appearance",
  "/admin/app-templates": "Templates",
  "/admin/audit": "Audit & backup",
  "/admin/content": "Content",
  "/admin/data": "Data Model",
  "/admin/flows": "Flows",
  "/admin/forms": "Forms",
  "/admin/media": "Media library",
  "/admin/print-formats": "Print formats",
  "/admin/profile": "Profile & API keys",
  "/admin/recycle-bin": "Recycle Bin",
  "/admin/reports": "Reports",
  "/admin/settings": "Settings",
  "/admin/translations": "Translations",
  "/admin/website": "Website",
  "/admin/access": "Access Policies",
  "/administrators": "User Roles",
  "/administrators/manage": "User Roles",
  "/administrators/create": "Create user",
};

function is_admin_path(pathname: string): boolean {
  return (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/administrators" ||
    pathname.startsWith("/administrators/") ||
    pathname === "/cms_admin" ||
    pathname.startsWith("/cms_admin/") ||
    pathname === "/flows_admin" ||
    pathname.startsWith("/flows_admin/") ||
    pathname === "/eterc_administrators" ||
    pathname.startsWith("/eterc_administrators/") ||
    pathname === "/media" ||
    pathname.startsWith("/media/") ||
    pathname === "/db" ||
    pathname.startsWith("/db/")
  );
}

function page_title(pathname: string): string {
  const title = ADMIN_PAGE_TITLES[pathname];
  if (title) return title;
  const last = pathname.split("/").filter(Boolean).at(-1) ?? "Workspace";
  return last
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function AdminShell({
  children,
  projectName,
  projectDescriptor,
  accountName,
  accountEmail,
}: {
  children: ReactNode;
  projectName: string;
  projectDescriptor: string;
  accountName: string;
  accountEmail: string;
}) {
  const pathname = usePathname();
  if (!is_admin_path(pathname)) return <>{children}</>;

  return (
    <AdminTemplate
      pageTitle={page_title(to_public_path(pathname))}
      projectName={projectName}
      projectDescriptor={projectDescriptor}
      accountName={accountName}
      accountEmail={accountEmail}
    >
      {children}
    </AdminTemplate>
  );
}
