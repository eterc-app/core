import type { MetadataRoute } from "next";
import { get_cms_project_settings } from "@/modules/cms/cms-project";

function base_url(): string {
  const project = get_cms_project_settings();
  return (project.url || "http://localhost:3000").replace(/\/$/, "");
}

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api",
        "/portal",
        "/print",
        "/app",
        "/tasks",
        "/login",
      ],
    },
    sitemap: `${base_url()}/sitemap.xml`,
  };
}
