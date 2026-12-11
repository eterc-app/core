import { Eterc } from "@/engine/controller";
import { features } from "@/engine/features";
import { get_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import { resolve_principal } from "@/modules/cms/cms-access";
import {
  get_site_settings,
  load_published_site_page,
  load_site_collection_records,
  load_site_dynamic_detail,
  load_site_preview_page,
  site_theme_css,
} from "./site-store";

function query_value(name: string): string {
  const value = get_context().query[name];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default class Site extends Eterc {
  async show() {
    if (!features.siteBuilder()) {
      throw new EtHttpError(404, "The website builder is disabled.");
    }
    const raw = query_value("path");
    const path = raw ? `/${raw.replace(/^\/+/, "")}` : "/";
    let preview = false;
    if (query_value("preview") === "1") {
      try {
        const principal = await resolve_principal({ requireApiAccess: false });
        preview = principal.role.admin_access;
      } catch {
        preview = false;
      }
    }
    const page = await load_published_site_page(path, { preview });
    let locale = "";
    let localizedPage = page;
    if (!localizedPage) {
      const segments = path.split("/").filter(Boolean);
      const candidate = segments[0] ?? "";
      if (/^[a-z]{2}(-[A-Za-z]{2})?$/.test(candidate)) {
        const basePath = `/${segments.slice(1).join("/")}`;
        const basePage = await load_published_site_page(basePath, { preview });
        if (basePage) {
          locale = candidate;
          localizedPage = basePage;
        }
      }
    }
    if (!localizedPage) {
      const previewToken = query_value("preview_token");
      const previewPage = previewToken
        ? await load_site_preview_page(previewToken)
        : null;
      if (previewPage) {
        const settings = await get_site_settings();
        return this.templates.view("site/show", {
          page: previewPage,
          settings,
          blocks: previewPage.blocks,
          theme_css: site_theme_css(settings.theme),
          preview: true,
          locale: "",
          dynamic_mode: "",
          dynamic_record: null,
          dynamic_records: [],
          display_field: "",
        });
      }
      const dynamic = await load_site_dynamic_detail(path);
      if (!dynamic) {
        throw new EtHttpError(404, "Page not found.");
      }
      const settings = await get_site_settings();
      const publicFields = Array.isArray(dynamic.page.settings.public_fields)
        ? dynamic.page.settings.public_fields
        : [];
      return this.templates.view("site/show", {
        page: dynamic.page,
        settings,
        blocks: dynamic.page.blocks,
        theme_css: site_theme_css(settings.theme),
        preview,
        locale: "",
        dynamic_mode: "detail",
        dynamic_record: dynamic.record,
        dynamic_records: [],
        display_field: String(
          dynamic.page.settings.display_field ?? publicFields[0] ?? ""
        ),
      });
    }
    const settings = await get_site_settings();
    const dynamicMode = String(localizedPage.settings.dynamic_mode ?? "");
    const dynamicRecords =
      dynamicMode === "list"
        ? await load_site_collection_records(localizedPage)
        : [];
    const publicFields = Array.isArray(localizedPage.settings.public_fields)
      ? localizedPage.settings.public_fields
      : [];
    return this.templates.view("site/show", {
      page: localizedPage,
      settings,
      blocks: localizedPage.blocks,
      theme_css: site_theme_css(settings.theme),
      preview,
      locale:
        locale || String(localizedPage.settings.locale ?? ""),
      dynamic_mode: dynamicMode,
      dynamic_record: null,
      dynamic_records: dynamicRecords,
      display_field: String(
        localizedPage.settings.display_field ?? publicFields[0] ?? ""
      ),
    });
  }
}
