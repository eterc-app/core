import type { EtViewComponent } from "@/engine/views-registry";
import ContentManager from "./content";
import DataStudio from "./data";
import AccessStudio from "./access";
import Profile from "./profile";
import ProjectSettings from "./settings";
import Appearance from "./appearance";
import RecycleBinPage from "./recycle_bin";
import AppsBuilder from "./apps";
import ReportsBuilder from "./reports";
import PrintFormatsBuilder from "./print_formats";
import WebsiteBuilder from "./website";
import TemplatesGallery from "./templates";
import AuditBackup from "./audit";
import FormsBuilder from "./forms";
import Translations from "./translations";
import SsoPage from "./sso";

export const views: Record<string, EtViewComponent> = {
  "cms_admin/content": ContentManager,
  "cms_admin/data": DataStudio,
  "cms_admin/access": AccessStudio,
  "cms_admin/profile": Profile,
  "cms_admin/settings": ProjectSettings,
  "cms_admin/appearance": Appearance,
  "cms_admin/recycle_bin": RecycleBinPage,
  "cms_admin/apps": AppsBuilder,
  "cms_admin/reports": ReportsBuilder,
  "cms_admin/print_formats": PrintFormatsBuilder,
  "cms_admin/website": WebsiteBuilder,
  "cms_admin/templates": TemplatesGallery,
  "cms_admin/audit": AuditBackup,
  "cms_admin/forms": FormsBuilder,
  "cms_admin/translations": Translations,
  "cms_admin/sso": SsoPage,
};
