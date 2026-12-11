import type { EtViewComponent } from "@/engine/views-registry";
import SiteShow from "./show";

export const views: Record<string, EtViewComponent> = {
  "site/show": SiteShow,
};
