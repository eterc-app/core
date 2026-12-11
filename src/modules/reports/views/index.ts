import type { EtViewComponent } from "@/engine/views-registry";
import PrintShow from "./show";

export const views: Record<string, EtViewComponent> = {
  "print/show": PrintShow,
};
