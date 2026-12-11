import type { EtViewComponent } from "@/engine/views-registry";
import TaskInbox from "./index";

export const views: Record<string, EtViewComponent> = {
  "tasks/index": TaskInbox,
};
