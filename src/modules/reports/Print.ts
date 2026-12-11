import { admin_login_path } from "@/engine/config";
import { Eterc } from "@/engine/controller";
import { get_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import { redirect } from "@/engine/Url";
import { resolve_principal } from "@/modules/cms/cms-access";
import {
  get_print_format_by_slug,
  render_print_document,
} from "./print-store";

function query_value(name: string): string {
  const value = get_context().query[name];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default class Print extends Eterc {
  async show() {
    let principal;
    try {
      principal = await resolve_principal({ requireApiAccess: false });
    } catch (error) {
      if (error instanceof EtHttpError && error.status === 401) {
        redirect(admin_login_path());
      }
      throw error;
    }
    if (principal.kind !== "user" && principal.kind !== "api_key") {
      throw new EtHttpError(403, "Sign in to print this document.");
    }
    const format = await get_print_format_by_slug(query_value("format"));
    const collection = query_value("collection");
    const key = query_value("key");
    if (!collection || !key) {
      throw new EtHttpError(400, "A collection and record key are required.");
    }
    let publicBaseUrl = "";
    try {
      publicBaseUrl = new URL(get_context().url).origin;
    } catch {
      publicBaseUrl = "";
    }
    const rendered = await render_print_document({
      format,
      collection,
      key,
      principal,
      publicBaseUrl,
    });
    return this.templates.view("print/show", {
      title: rendered.title,
      html: rendered.html,
      css: rendered.css,
      format,
      collection,
      record_key: key,
    });
  }
}
