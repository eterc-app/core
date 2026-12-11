import type { MetadataRoute } from "next";
import { get_cms_project_settings } from "@/modules/cms/cms-project";

export default function manifest(): MetadataRoute.Manifest {
  const project = get_cms_project_settings();
  return {
    name: project.name,
    short_name: project.name.slice(0, 30),
    description: project.descriptor,
    start_url: "/app",
    display: "standalone",
    background_color: "rgb(255, 255, 255)",
    theme_color: "rgb(17, 24, 39)",
    orientation: "any",
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
