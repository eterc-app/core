import type { MetadataRoute } from "next";
import { get_cms_project_settings } from "@/modules/cms/cms-project";
import { list_site_pages } from "@/modules/site/site-store";

function base_url(): string {
  const project = get_cms_project_settings();
  return (project.url || "http://localhost:3000").replace(/\/$/, "");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = base_url();
  const now = Math.floor(Date.now() / 1000);
  const pages = (await list_site_pages()).filter(
    (page) =>
      page.status === "published" ||
      (page.status === "scheduled" &&
        page.publish_at !== null &&
        page.publish_at <= now)
  );
  return pages.map((page) => ({
    url: `${base}/site${page.path === "/" ? "" : page.path}`,
    lastModified: new Date(page.updated_at * 1000),
    changeFrequency: "weekly",
    priority: page.path === "/" ? 1 : 0.7,
  }));
}
