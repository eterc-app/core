import type { EtViewComponent } from "@/engine/views-registry";
import Accept from "./accept";
import Empty from "./empty";
import Forgot from "./forgot";
import Launcher from "./launcher";
import Login from "./login";
import PortalPage from "./page";
import Profile from "./profile";
import Reset from "./reset";

export const views: Record<string, EtViewComponent> = {
  "portal/accept": Accept,
  "portal/empty": Empty,
  "portal/forgot": Forgot,
  "portal/launcher": Launcher,
  "portal/login": Login,
  "portal/page": PortalPage,
  "portal/profile": Profile,
  "portal/reset": Reset,
};
