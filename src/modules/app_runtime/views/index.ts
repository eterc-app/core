import type { EtViewComponent } from "@/engine/views-registry";
import Empty from "./empty";
import Launcher from "./launcher";
import RuntimePage from "./page";

export const views: Record<string, EtViewComponent> = {
  "app_runtime/empty": Empty,
  "app_runtime/launcher": Launcher,
  "app_runtime/page": RuntimePage,
};
