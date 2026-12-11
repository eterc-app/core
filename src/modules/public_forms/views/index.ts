import type { EtViewComponent } from "@/engine/views-registry";
import PublicFormPage from "./show";

export const views: Record<string, EtViewComponent> = {
  "public_forms/show": PublicFormPage,
};
