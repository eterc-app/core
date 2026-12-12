import type { ControllerCtor } from "./controller";

// Side-effect import: registers the `eterc_security` sync service so
// controllers can use `this.eterc_security` (the admin auth guard).
import "@/modules/eterc_security";

export const controllerLoaders: Record<
  string,
  () => Promise<{ default: ControllerCtor }>
> = {
  welcome: () => import("@/modules/welcome/Welcome"),
  setup: () => import("@/modules/setup/Setup"),
  login: () => import("@/modules/login/Login"),
  signup: () => import("@/modules/signup/Signup"),
  system_api: () => import("@/modules/system_api/System_api"),
  cms_api: () => import("@/modules/cms_api/Cms_api"),
  cms_admin: () => import("@/modules/cms_admin/Cms_admin"),
  app_runtime: () => import("@/modules/app_runtime/App_runtime"),
  portal: () => import("@/modules/portal/Portal"),
  public_share: () => import("@/modules/public_share/Public_share"),
  tasks: () => import("@/modules/tasks/Tasks"),
  print: () => import("@/modules/reports/Print"),
  site: () => import("@/modules/site/Site"),
  public_forms: () => import("@/modules/public_forms/Public_forms"),
  flows_admin: () => import("@/modules/flows_admin/Flows_admin"),
  media: () => import("@/modules/media/Media"),
  pagination: () => import("@/modules/pagination/Pagination"),
  db: () => import("@/modules/db/Db"),
  eterc_administrators: () =>
    import("@/modules/eterc_administrators/Eterc_administrators"),
};
