import { Eterc } from "@/engine/controller";
import { features } from "@/engine/features";
import { get_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import { load_public_form, submit_public_form } from "@/modules/cms/cms-forms";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import {
  complete_upload,
  init_upload,
} from "@/modules/media/upload-service";

function query_value(name: string): string {
  const value = get_context().query[name];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function body(): Record<string, unknown> {
  const context = get_context();
  if (
    context.json &&
    typeof context.json === "object" &&
    !Array.isArray(context.json)
  ) {
    return context.json as Record<string, unknown>;
  }
  if (context.formData) {
    return Object.fromEntries(context.formData.entries()) as Record<
      string,
      unknown
    >;
  }
  return {};
}

function client_ip(): string {
  const context = get_context();
  return (
    context.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    context.headers.get("x-real-ip") ||
    ""
  );
}

export default class Public_forms extends Eterc {
  private public_principal(): CmsPrincipal {
    return {
      kind: "api_key",
      user_id: 0,
      portal_user_id: null,
      user_email: "",
      user_username: "public-form",
      api_key_id: null,
      label: "Public form",
      role: {
        id: 0,
        user_level_id: 0,
        name: "Public form",
        slug: "public-form",
        description: "",
        app_access: false,
        api_access: false,
        admin_access: false,
        is_system: true,
        parent_role_id: null,
        created_at: 0,
        updated_at: 0,
      },
    };
  }

  async show() {
    if (!features.forms()) throw new EtHttpError(404, "Forms are disabled.");
    const token = query_value("token");
    const loaded = await load_public_form(token);
    return this.templates.view("public_forms/show", {
      token,
      form: loaded.form,
      collection_label: loaded.collection_label,
      fields: loaded.fields,
    });
  }

  async submit() {
    if (!features.forms()) throw new EtHttpError(404, "Forms are disabled.");
    const payload = body();
    const token = String(payload.token ?? "");
    const values =
      payload.values && typeof payload.values === "object"
        ? (payload.values as Record<string, unknown>)
        : {};
    const record = await submit_public_form({
      token,
      values,
      ip: client_ip(),
    });
    if (Object.keys(record).length === 0) {
      throw new EtHttpError(500, "The submission was saved but could not be read.");
    }
    return { ok: true, id: record.id ?? null };
  }

  async asset_init() {
    const payload = body();
    const token = String(payload.token ?? "");
    const loaded = await load_public_form(token);
    const kind = String(payload.kind ?? "file") === "image" ? "image" : "file";
    return await init_upload({
      principal: this.public_principal(),
      kind,
      filename: String(payload.name ?? ""),
      content_type: String(payload.content_type ?? ""),
      size: Number(payload.size ?? 0),
      folder: `public-forms/${loaded.form.id}`,
      visibility: "private",
      publicUpload: true,
    });
  }

  async asset_complete() {
    const payload = body();
    const token = String(payload.token ?? "");
    await load_public_form(token);
    return await complete_upload({
      principal: this.public_principal(),
      asset_id: String(payload.asset_id ?? ""),
      publicUpload: true,
    });
  }
}
