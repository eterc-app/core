import { admin_login_path } from "@/engine/config";
import { Eterc } from "@/engine/controller";
import QRCode from "qrcode";
import { csrf_check, csrf_token } from "@/engine/csrf";
import { post, uploaded_file } from "@/engine/post";
import { set_flashdata } from "@/engine/Flashdata";
import { get_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import { redirect, site_url } from "@/engine/Url";
import {
  create_api_key,
  create_role,
  create_self_api_key,
  delete_api_key,
  delete_role,
  get_access_overview,
  get_profile_overview,
  list_permissions,
  list_roles,
  list_users,
  replace_permissions,
  require_admin_user,
  require_human_user,
  revoke_api_key,
  revoke_self_api_key,
  set_user_role,
  update_role,
} from "@/modules/cms/cms-access";
import {
  delete_recycle_bin_entry,
  list_recycle_bin,
  list_record_revisions,
  restore_recycle_bin,
} from "@/modules/cms/cms-record-audit";
import {
  delete_saved_view,
  list_saved_views,
  save_saved_view,
  type SavedViewVisibility,
} from "@/modules/cms/cms-saved-views";
import { import_sheet, parse_workbook } from "@/modules/cms/cms-excel";
import {
  cleanup_old_imports,
  load_import,
  mark_import,
  save_import,
} from "@/modules/cms/cms-import-store";
import {
  list_junction_ids,
  save_junction_ids,
} from "@/modules/cms/cms-relations";
import {
  create_app,
  create_app_menu_item,
  create_app_page,
  create_app_query,
  create_app_share,
  create_app_version,
  delete_app,
  delete_app_menu_item,
  delete_app_page,
  delete_app_query,
  delete_app_share,
  count_app_pages,
  delete_app_version,
  export_app,
  get_app,
  get_app_by_slug,
  get_app_query,
  import_app,
  list_app_access,
  list_app_menu,
  list_app_page_revisions,
  list_app_pages,
  list_app_queries,
  app_share_view_counts,
  list_app_share_sessions,
  list_app_share_views,
  list_app_shares,
  list_app_versions,
  list_apps_for_principal,
  restore_app_page_revision,
  restore_app_version,
  revoke_app_share,
  revoke_app_share_session,
  rotate_app_share,
  run_app_query,
  save_app_access,
  set_app_page_status,
  update_app,
  update_app_menu_item,
  update_app_page,
  update_app_query,
  type AppAudience,
  type AppManifest,
  type AppPageType,
  type AppQueryType,
} from "@/modules/cms/cms-apps";
import {
  create_app_datasource,
  delete_app_datasource,
  list_app_datasource_secrets,
  list_app_datasources,
  reencrypt_app_datasource_secrets,
  restore_app_datasource_secret,
  rotate_app_datasource_secret,
  update_app_datasource,
} from "@/modules/cms/cms-datasources";
import {
  audit_summary,
  build_workspace_export,
  list_audit_entries,
  prune_audit_log,
} from "@/modules/cms/cms-audit";
import { restore_workspace } from "@/modules/cms/cms-workspace-restore";
import { generate_app_draft } from "@/modules/app_runtime/ai-app-generator";
import { validate_app_settings } from "@/modules/app_runtime/app-settings";
import { APP_WIDGET_TYPES } from "@/modules/app_runtime/widget-manifest";
import { getAppWidgetExtension } from "@/modules/app_runtime/extensions";
import { hasCapability } from "@/modules/app_runtime/capabilities";
import { listCapabilities } from "@/modules/app_runtime/capabilities";
import { run_capability } from "@/modules/app_runtime/capabilities";
import { merge_commerce_sources } from "@/modules/app_runtime/commerce/profile";
import { validate_commerce_profile } from "@/modules/app_runtime/profile/validator";
import {
  get_public_sso_settings,
  save_sso_settings,
} from "@/modules/public_share/sso-store";
import {
  delete_app_logic,
  list_app_logic,
  run_app_logic_body,
  save_app_logic,
} from "@/modules/cms/cms-app-logic";
import {
  delete_translation,
  list_translations,
  save_translation,
} from "@/modules/i18n/translations";
import {
  create_public_form,
  delete_public_form,
  get_public_form,
  list_form_submissions,
  list_public_forms,
  rotate_public_form_token,
  update_form_submission_status,
  update_public_form,
} from "@/modules/cms/cms-forms";
import { generate_collection_types } from "@/modules/cms/cms-typegen";
import {
  create_report,
  delete_report,
  get_report,
  list_reports,
  run_report,
  update_report,
  REPORT_AGGREGATES,
  REPORT_TYPES,
  type ReportAggregate,
  type ReportType,
} from "@/modules/reports/report-store";
import {
  create_print_format,
  delete_print_format,
  get_print_format,
  list_print_formats,
  update_print_format,
} from "@/modules/reports/print-store";
import {
  create_site_page,
  delete_site_page,
  get_site_page,
  list_site_pages,
  list_site_revisions,
  publish_site_page,
  restore_site_revision,
  save_site_settings,
  unpublish_site_page,
  update_site_page,
  get_site_settings,
  create_site_preview_token,
  get_site_page_by_path,
} from "@/modules/site/site-store";
import {
  legacy_blocks_to_puck,
  normalize_site_document,
} from "@/modules/site/puck/data";
import {
  starter_navigation,
  starter_site_pages,
} from "@/modules/site/puck/starter-site";
import { install_template, uninstall_template, diff_template } from "@/modules/templates/installer";
import {
  get_template,
  TEMPLATE_MANIFESTS,
} from "@/modules/templates/manifests";
import {
  create_portal_invite,
  create_portal_session,
  delete_portal_app_access,
  delete_portal_principal_link,
  delete_portal_user,
  get_portal_user,
  list_portal_app_access,
  list_portal_invites,
  list_portal_principal_links,
  list_portal_sessions,
  list_portal_users,
  revoke_all_portal_sessions,
  revoke_portal_invite,
  revoke_portal_session,
  save_portal_app_access,
  save_portal_principal_link,
  set_portal_user_status,
  update_portal_user,
  type PortalUser,
} from "@/modules/portal/portal-auth";
import {
  get_public_runtime_config,
  save_cms_settings,
} from "@/modules/cms/cms-runtime";
import {
  get_cms_project_settings,
  save_cms_project_settings,
} from "@/modules/cms/cms-project";
import {
  add_field,
  reorder_fields,
  create_collection,
  create_starter_collection,
  delete_collection,
  delete_field,
  get_collection,
  get_record,
  list_collections,
  list_records,
  reorder_records,
  run_cms_transaction,
  update_collection,
  update_field,
} from "@/modules/cms/cms-store";
import {
  admin_write_trust,
  run_with_write_trust,
} from "@/modules/cms/cms-managed";
import {
  create_record_with_flows,
  delete_record_with_flows,
  update_record_with_flows,
} from "@/modules/flows/flow-event-hooks";
import {
  bootstrap_database,
  refresh_cms_schema,
  scan_database_schema,
} from "@/modules/cms/cms-schema";
import type {
  CmsCollectionOrderingMode,
  CmsCollectionSort,
  CmsField,
  CmsFieldCondition,
  CmsFieldDisplayOptions,
  CmsFieldInput,
  CmsFieldRuleGroup,
  CmsOptionalFieldsConfig,
  CmsPermissionInput,
  CmsPrincipal,
} from "@/modules/cms/cms-types";

function context() {
  return get_context();
}

function query_string(name: string): string | undefined {
  const value = context().query[name];
  return Array.isArray(value) ? value[0] : value;
}

function body(): Record<string, unknown> {
  const json = context().json;
  if (json && typeof json === "object" && !Array.isArray(json)) {
    return json as Record<string, unknown>;
  }
  const formData = context().formData;
  if (formData) return Object.fromEntries(formData.entries()) as Record<string, unknown>;
  return {};
}

function number_value(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function bool_value(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true") return true;
  if (value === 0 || value === "0" || value === "false") return false;
  return fallback;
}

function text_value(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function string_array(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  return [];
}

function ordering_mode_value(value: unknown): CmsCollectionOrderingMode | undefined {
  if (value === undefined) return undefined;
  if (value === "default" || value === "manual" || value === "fields") {
    return value;
  }
  throw new EtHttpError(400, "Choose a valid collection ordering mode.");
}

function default_order_value(value: unknown): CmsCollectionSort[] | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) return value as CmsCollectionSort[];
  throw new EtHttpError(400, "Default ordering must be a list of fields.");
}

/** Preserve UUID/text primary keys while keeping numeric keys numeric. */
function record_id_value(value: unknown): string | number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) throw new EtHttpError(400, "A record id is required.");
  return text;
}

function object_value(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function header_map(value: unknown): Record<string, string> {
  return Object.fromEntries(
    Object.entries(object_value(value))
      .filter(([key]) => key.trim().length > 0)
      .map(([key, entry]) => [key, text_value(entry)])
  );
}

function array_value<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/** Parse an API-key expiry from a date input or Unix-seconds value. */
function expiry_value(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.floor(value);
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Math.floor(new Date(value).getTime() / 1000);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Production CMS administration area.
 *
 * This module is the deployable content and access-management surface.
 */
export default class Cms_admin extends Eterc {
  private async principal(): Promise<CmsPrincipal> {
    try {
      return await require_admin_user();
    } catch (error) {
      if (error instanceof EtHttpError && error.status === 401) {
        set_flashdata("Please sign in with an administrator account.");
        redirect(admin_login_path());
      }
      throw error;
    }
  }

  private async app_principal(): Promise<CmsPrincipal> {
    try {
      return await require_human_user({ requireAppAccess: true });
    } catch (error) {
      if (error instanceof EtHttpError && error.status === 401) {
        set_flashdata("Please sign in to open your profile.");
        redirect(admin_login_path());
      }
      throw error;
    }
  }

  private origin(): string {
    try {
      return new URL(context().url).origin;
    } catch {
      return "";
    }
  }

  private async child_records_context(payload: Record<string, unknown>) {
    const parentCollection = text_value(payload.parent_collection);
    const parentId = record_id_value(payload.parent_id);
    const fieldName = text_value(payload.field);
    const collection = await get_collection(parentCollection);
    const field = collection.fields.find(
      (entry) => entry.name === fieldName && entry.interface === "child_records"
    );
    if (!field) {
      throw new EtHttpError(400, "The child-records field was not found.");
    }
    const childCollectionName = text_value(field.options?.collection);
    const parentField = text_value(
      field.options?.parentField ?? field.options?.parent_field
    );
    if (!childCollectionName || !parentField) {
      throw new EtHttpError(
        400,
        "Configure the child collection and parent field first."
      );
    }
    const child = await get_collection(childCollectionName);
    if (!child.fields.some((entry) => entry.name === parentField)) {
      throw new EtHttpError(
        400,
        `The child collection does not have a '${parentField}' field.`
      );
    }
    await get_record(parentCollection, parentId);
    return { parentCollection, parentId, field, child, parentField };
  }

  private async assert_child_parent(
    childCollection: string,
    id: string | number,
    parentField: string,
    parentId: string | number
  ): Promise<void> {
    const row = await get_record(childCollection, id);
    if (String(row[parentField] ?? "") !== String(parentId)) {
      throw new EtHttpError(
        403,
        "This child record does not belong to the selected parent."
      );
    }
  }

  private async reverse_relation_context(payload: Record<string, unknown>) {
    const parentCollection = text_value(payload.parent_collection);
    const parentId = record_id_value(payload.parent_id);
    const fieldName = text_value(payload.field);
    const collection = await get_collection(parentCollection);
    const field = collection.fields.find(
      (entry) => entry.name === fieldName && entry.interface === "reverse_relation"
    );
    if (!field) {
      throw new EtHttpError(400, "The reverse-relation field was not found.");
    }
    const childCollectionName = text_value(field.options?.collection);
    const foreignKey = text_value(
      field.options?.foreignKey ?? field.options?.foreign_key
    );
    if (!childCollectionName || !foreignKey) {
      throw new EtHttpError(
        400,
        "Configure the child collection and foreign key first."
      );
    }
    const child = await get_collection(childCollectionName);
    if (!child.fields.some((entry) => entry.name === foreignKey)) {
      throw new EtHttpError(
        400,
        `The child collection does not have a '${foreignKey}' field.`
      );
    }
    await get_record(parentCollection, parentId);
    return { parentCollection, parentId, field, child, foreignKey };
  }

  private async junction_context(payload: Record<string, unknown>) {
    const parentCollection = text_value(payload.parent_collection);
    const parentId = record_id_value(payload.parent_id);
    const fieldName = text_value(payload.field);
    const collection = await get_collection(parentCollection);
    const field = collection.fields.find(
      (entry) =>
        entry.name === fieldName && entry.interface === "many_to_many_junction"
    );
    if (!field) {
      throw new EtHttpError(400, "The junction relation field was not found.");
    }
    const targetCollection = text_value(
      field.options?.relatedCollection ?? field.options?.related_collection
    );
    if (!targetCollection) {
      throw new EtHttpError(400, "Configure the related collection first.");
    }
    await get_record(parentCollection, parentId);
    return { parentCollection, parentId, field, targetCollection };
  }

  private admin_view(
    viewFile: string,
    pageTitle: string,
    data: Record<string, unknown>
  ) {
    return this.templates.admin({
      viewModule: "cms_admin",
      viewFile,
      pageTitle,
      ...data,
    });
  }

  private async data_snapshot(
    collectionName?: string,
    page = 1,
    search = "",
    selectFirst = true,
    filter?: Record<string, unknown>,
    sort?: string,
    direction?: "asc" | "desc"
  ): Promise<Record<string, unknown>> {
    const collections = await list_collections({ include_hidden: true });
    const selected =
      collections.find((collection) => collection.name === collectionName) ??
      (selectFirst ? collections[0] : null) ??
      null;
    if (!selected) {
      return {
        collections,
        selected: null,
        fields: [],
        records: [],
        user_labels: {},
        total: 0,
        page: 1,
        pages: 1,
        limit: 20,
        search,
      };
    }
    const result = await list_records(selected.name, {
      page,
      limit: 20,
      search: search.trim() || undefined,
      filter,
      sort,
      direction,
    });
    const hasUserAuditField = selected.fields.some(
      (field) =>
        field.options?._eterc_system_field === "user_created" ||
        field.options?._eterc_system_field === "user_updated" ||
        field.name === "user_created" ||
        field.name === "user_updated"
    );
    const user_labels = hasUserAuditField
      ? Object.fromEntries(
          (await list_users())
            .filter((user) => user.eterc_user_id !== null)
            .map((user) => [
              String(user.eterc_user_id),
              user.username || user.email || `User #${user.eterc_user_id}`,
            ])
        )
      : {};
    return {
      collections,
      selected,
      fields: selected.fields,
      records: result.rows,
      user_labels,
      total: result.total,
      page: result.page,
      pages: result.pages,
      limit: result.limit,
      search,
    };
  }

  async index() {
    await this.principal();
    redirect("admin/data");
  }

  async content() {
    const principal = await this.principal();
    const snapshot = await this.data_snapshot(
      query_string("collection"),
      number_value(query_string("page"), 1),
      query_string("search") ?? ""
    );
    return this.admin_view("content", "Content", {
      principal,
      apiBase: `${this.origin()}/api/v1/cms`,
      ...snapshot,
      csrf_token: csrf_token(),
      media_upload_url: "/api/media/upload",
      media_api_root: "/api/xhr/media",
    });
  }

  async data() {
    const principal = await this.principal();
    const snapshot = await this.data_snapshot(
      query_string("collection"),
      1,
      "",
      false
    );
    return this.admin_view("data", "Data Studio", {
      principal,
      apiBase: `${this.origin()}/api/v1/cms`,
      ...snapshot,
      csrf_token: csrf_token(),
      media_upload_url: "/api/media/upload",
      media_api_root: "/api/xhr/media",
    });
  }

  async access() {
    const principal = await this.principal();
    return this.admin_view("access", "Access & API keys", {
      principal,
      overview: await get_access_overview(),
      runtime: get_public_runtime_config(),
    });
  }

  async settings() {
    const principal = await this.principal();
    const projectDefaults = {
      owner: principal.user_email,
      url: this.origin(),
    };
    return this.admin_view("settings", "Project settings", {
      principal,
      collections: await list_collections({ include_hidden: true }),
      runtime: get_public_runtime_config(),
      project: get_cms_project_settings(projectDefaults),
    });
  }

  async appearance() {
    const principal = await this.principal();
    return this.admin_view("appearance", "Appearance", { principal });
  }

  // -------------------------------------------------------------------------
  // Data Studio
  // -------------------------------------------------------------------------

  async data_state() {
    await this.principal();
    const payload = body();
    const filter =
      payload.filter && typeof payload.filter === "object" && !Array.isArray(payload.filter)
        ? (payload.filter as Record<string, unknown>)
        : undefined;
    const direction =
      payload.direction === "asc" || payload.direction === "desc"
        ? payload.direction
        : undefined;
    return this.data_snapshot(
      text_value(payload.collection) || undefined,
      Math.max(1, number_value(payload.page, 1)),
      text_value(payload.search),
      false,
      filter,
      text_value(payload.sort) || undefined,
      direction
    );
  }

  async data_collection_create() {
    await this.principal();
    const payload = body();
    return create_collection({
      name: text_value(payload.name),
      label: text_value(payload.label) || undefined,
      icon: text_value(payload.icon) || undefined,
      color: text_value(payload.color) || undefined,
      display_template: text_value(payload.display_template) || undefined,
      ordering_mode: ordering_mode_value(payload.ordering_mode),
      default_order: default_order_value(payload.default_order),
      note: text_value(payload.note) || undefined,
      singleton: bool_value(payload.singleton),
      hidden: bool_value(payload.hidden),
      primary_key: text_value(payload.primary_key) || undefined,
      primary_key_type:
        payload.primary_key_type === "uuid" ||
        payload.primary_key_type === "string" ||
        payload.primary_key_type === "bigInteger"
          ? payload.primary_key_type
          : "integer",
      fields: array_value<CmsFieldInput>(payload.fields),
      optional_fields:
        payload.optional_fields && typeof payload.optional_fields === "object"
          ? (payload.optional_fields as CmsOptionalFieldsConfig)
          : undefined,
    });
  }

  async data_collection_update() {
    await this.principal();
    const payload = body();
    const name = text_value(payload.name);
    return update_collection(name, {
      label: typeof payload.label === "string" ? payload.label : undefined,
      icon: typeof payload.icon === "string" ? payload.icon : undefined,
      color: typeof payload.color === "string" ? payload.color : undefined,
      display_template:
        typeof payload.display_template === "string"
          ? payload.display_template
          : undefined,
      ordering_mode: ordering_mode_value(payload.ordering_mode),
      default_order: default_order_value(payload.default_order),
      note: typeof payload.note === "string" ? payload.note : undefined,
      singleton:
        typeof payload.singleton === "boolean" ? payload.singleton : undefined,
      hidden: typeof payload.hidden === "boolean" ? payload.hidden : undefined,
    });
  }

  async data_collection_delete() {
    await this.principal();
    const payload = body();
    await delete_collection(text_value(payload.name));
    return { deleted: true };
  }

  async data_field_create() {
    await this.principal();
    const payload = body();
    return add_field(text_value(payload.collection), payload as unknown as CmsFieldInput);
  }

  async data_field_add() {
    await this.principal();
    const payload = body();
    return add_field(text_value(payload.collection), payload as unknown as CmsFieldInput);
  }

  async data_field_update() {
    await this.principal();
    const payload = body();
    return update_field(
      text_value(payload.collection),
      text_value(payload.field) || text_value(payload.name),
      {
        label: typeof payload.label === "string" ? payload.label : undefined,
        type: typeof payload.type === "string" ? (payload.type as CmsFieldInput["type"]) : undefined,
        interface:
          typeof payload.interface === "string"
            ? (payload.interface as CmsFieldInput["interface"])
            : undefined,
        options:
          payload.options && typeof payload.options === "object" && !Array.isArray(payload.options)
            ? (payload.options as Record<string, unknown>)
            : undefined,
        required: typeof payload.required === "boolean" ? payload.required : undefined,
        unique: typeof payload.unique === "boolean" ? payload.unique : undefined,
        hidden: typeof payload.hidden === "boolean" ? payload.hidden : undefined,
        readonly: typeof payload.readonly === "boolean" ? payload.readonly : undefined,
        clear_hidden_value_on_save:
          typeof payload.clear_hidden_value_on_save === "boolean"
            ? payload.clear_hidden_value_on_save
            : undefined,
        group:
          payload.group === null || typeof payload.group === "string"
            ? (payload.group as string | null)
            : undefined,
        validation: payload.validation === undefined
          ? undefined
          : (payload.validation as CmsFieldRuleGroup),
        validation_message: payload.validation_message === undefined
          ? undefined
          : (payload.validation_message as string),
        conditions: payload.conditions === undefined
          ? undefined
          : (payload.conditions as CmsFieldCondition[]),
        display_options: payload.display_options === undefined
          ? undefined
          : (payload.display_options as CmsFieldDisplayOptions),
      }
    );
  }

  async data_fields_reorder() {
    await this.principal();
    const payload = body();
    return reorder_fields(
      text_value(payload.collection),
      array_value<string>(payload.fields).map(String)
    );
  }

  async data_records_reorder() {
    const principal = await this.principal();
    const payload = body();
    const page = number_value(payload.page, 0);
    const recordIds = array_value<string | number>(payload.record_ids);
    if (recordIds.some((id) => typeof id !== "string" && typeof id !== "number")) {
      throw new EtHttpError(400, "The ordered record ids are invalid.");
    }
    const collection = text_value(payload.collection);
    const { limit } = await list_records(collection, { page, limit: 20 });
    await run_with_write_trust(admin_write_trust(principal.user_id), () =>
      reorder_records(collection, page, recordIds, limit)
    );
    return { reordered: true };
  }

  async data_field_delete() {
    await this.principal();
    const payload = body();
    await delete_field(
      text_value(payload.collection),
      text_value(payload.field) || text_value(payload.name)
    );
    return { deleted: true };
  }

  /**
   * Return a small page of items for relation, dropdown and builder pickers.
   * The admin UI uses this instead of exposing the private CMS API to the browser.
   */
  async data_relation_options() {
    await this.principal();
    const payload = body();
    const collectionName = text_value(payload.collection);
    if (!collectionName) {
      throw new EtHttpError(400, "Choose a related collection first.");
    }
    const collection = await get_collection(collectionName);
    const limit = Math.min(50, Math.max(1, number_value(payload.limit, 25)));
    const sortField = collection.fields.find(
      (field) =>
        field.options._eterc_system_field === "sort" ||
        (field.name === "sort" &&
          field.type === "integer" &&
          field.interface === "number")
    );
    const usesCollectionOrdering = collection.ordering_mode === "fields";
    const result = await list_records(collectionName, {
      page: 1,
      limit,
      search: text_value(payload.search) || undefined,
      sort: usesCollectionOrdering
        ? undefined
        : sortField?.name ?? collection.primary_key,
      direction: usesCollectionOrdering ? undefined : "asc",
    });
    return {
      collection: {
        name: collection.name,
        label: collection.label,
        primary_key: collection.primary_key,
        display_template: collection.display_template,
        fields: collection.fields.filter((field) => field.type !== "alias"),
      },
      rows: result.rows,
      total: result.total,
    };
  }

  async data_record_create() {
    const principal = await this.principal();
    const payload = body();
    return create_record_with_flows(
      text_value(payload.collection),
      object_value(payload.values),
      principal.user_id,
      principal
    );
  }

  async data_record_update() {
    const principal = await this.principal();
    const payload = body();
    return update_record_with_flows(
      text_value(payload.collection),
      record_id_value(payload.id),
      object_value(payload.values),
      principal.user_id,
      principal
    );
  }

  async data_record_delete() {
    const principal = await this.principal();
    const payload = body();
    await delete_record_with_flows(
      text_value(payload.collection),
      record_id_value(payload.id),
      principal
    );
    return { deleted: true };
  }

  async data_record_history() {
    await this.principal();
    const payload = body();
    return {
      revisions: await list_record_revisions(
        text_value(payload.collection),
        record_id_value(payload.id)
      ),
    };
  }

  async data_child_records_list() {
    await this.principal();
    const ctx = await this.child_records_context(body());
    const result = await list_records(ctx.child.name, {
      filter: { [ctx.parentField]: { _eq: String(ctx.parentId) } },
      page: 1,
      limit: 500,
    });
    return { rows: result.rows, fields: ctx.child.fields };
  }

  async data_child_record_save() {
    const principal = await this.principal();
    const payload = body();
    const ctx = await this.child_records_context(payload);
    const values = object_value(payload.values);
    delete values[ctx.parentField];
    values[ctx.parentField] = ctx.parentId;
    const id = payload.id;
    if (id !== undefined && id !== null && id !== "") {
      await this.assert_child_parent(
        ctx.child.name,
        record_id_value(id),
        ctx.parentField,
        ctx.parentId
      );
      return await update_record_with_flows(
        ctx.child.name,
        record_id_value(id),
        values,
        principal.user_id,
        principal
      );
    }
    return await create_record_with_flows(
      ctx.child.name,
      values,
      principal.user_id,
      principal
    );
  }

  async data_child_record_delete() {
    const principal = await this.principal();
    const payload = body();
    const ctx = await this.child_records_context(payload);
    const id = record_id_value(payload.id);
    await this.assert_child_parent(
      ctx.child.name,
      id,
      ctx.parentField,
      ctx.parentId
    );
    await delete_record_with_flows(ctx.child.name, id, principal);
    return { deleted: true };
  }

  async data_reverse_relation_list() {
    await this.principal();
    const ctx = await this.reverse_relation_context(body());
    const result = await list_records(ctx.child.name, {
      filter: { [ctx.foreignKey]: { _eq: String(ctx.parentId) } },
      page: 1,
      limit: 200,
    });
    return { rows: result.rows, fields: ctx.child.fields, total: result.total };
  }

  async data_relation_values() {
    await this.principal();
    const ctx = await this.junction_context(body());
    return {
      ids: await list_junction_ids(
        ctx.parentCollection,
        ctx.field.name,
        ctx.parentId
      ),
    };
  }

  async data_relation_save() {
    await this.principal();
    const payload = body();
    const ctx = await this.junction_context(payload);
    const ids = array_value<unknown>(payload.ids)
      .filter(
        (entry): entry is string | number =>
          typeof entry === "string" || typeof entry === "number"
      )
      .map(String);
    const saved = await run_cms_transaction(async (tx) =>
      save_junction_ids({
        sourceCollection: ctx.parentCollection,
        fieldName: ctx.field.name,
        sourceId: ctx.parentId,
        targetCollection: ctx.targetCollection,
        targetIds: ids,
        client: tx,
      })
    );
    return { ids: saved };
  }

  async data_records_export() {
    await this.principal();
    const payload = body();
    const collection = text_value(payload.collection);
    const search = text_value(payload.search);
    const filter = object_value(payload.filter);
    const sort = text_value(payload.sort) || undefined;
    const direction = payload.direction === "asc" ? "asc" : "desc";
    const cap = 50_000;
    const rows: Array<Record<string, unknown>> = [];
    let page = 1;
    let pages = 1;
    do {
      const result = await list_records(collection, {
        page,
        limit: 500,
        search: search.trim() || undefined,
        filter: Object.keys(filter).length > 0 ? filter : undefined,
        sort,
        direction,
      });
      rows.push(...result.rows);
      pages = result.pages;
      page += 1;
      if (rows.length >= cap) break;
    } while (page <= pages);
    return {
      rows: rows.slice(0, cap),
      total: rows.length,
      capped: rows.length >= cap,
    };
  }

  async data_records_bulk_update() {
    const principal = await this.principal();
    const payload = body();
    const collection = text_value(payload.collection);
    const ids = array_value<unknown>(payload.ids);
    const values = object_value(payload.values);
    if (ids.length === 0) {
      throw new EtHttpError(400, "Select at least one record.");
    }
    if (ids.length > 500) {
      throw new EtHttpError(400, "A bulk edit can update at most 500 records.");
    }
    if (Object.keys(values).length === 0) {
      throw new EtHttpError(400, "Choose at least one field to update.");
    }
    let updated = 0;
    for (const id of ids) {
      await update_record_with_flows(
        collection,
        record_id_value(id),
        values,
        principal.user_id,
        principal
      );
      updated += 1;
    }
    return { updated };
  }

  async data_views_list() {
    const principal = await this.principal();
    const payload = body();
    return {
      views: await list_saved_views(
        text_value(payload.collection),
        principal
      ),
    };
  }

  async data_view_save() {
    const principal = await this.principal();
    const payload = body();
    const visibility = text_value(payload.visibility) as SavedViewVisibility;
    const sort =
      payload.sort && typeof payload.sort === "object"
        ? (payload.sort as Record<string, unknown>)
        : null;
    return await save_saved_view(
      {
        id: text_value(payload.id) || undefined,
        app_id: text_value(payload.app_id) || null,
        collection: text_value(payload.collection),
        name: text_value(payload.name),
        filters: object_value(payload.filters),
        sort,
        columns: array_value<string>(payload.columns),
        layout: text_value(payload.layout) || "table",
        visibility,
        role_id:
          payload.role_id === null || payload.role_id === undefined
            ? null
            : number_value(payload.role_id),
      },
      principal
    );
  }

  async data_view_delete() {
    const principal = await this.principal();
    const payload = body();
    await delete_saved_view(text_value(payload.id), principal);
    return { deleted: true };
  }

  async apps() {
    await this.principal();
    return this.admin_view("apps", "Apps", { csrf_token: csrf_token() });
  }

  async sso() {
    await this.principal();
    return this.admin_view("sso", "SSO & public access", {
      csrf_token: csrf_token(),
      sso: await get_public_sso_settings(),
      shares: await this.public_share_overview(),
    });
  }

  async sso_state() {
    await this.principal();
    return {
      sso: await get_public_sso_settings(),
      shares: await this.public_share_overview(),
    };
  }

  async sso_settings_save() {
    const principal = await this.principal();
    const payload = body();
    return await save_sso_settings({
      issuer: text_value(payload.issuer),
      clientId: text_value(payload.client_id),
      clientSecret: text_value(payload.client_secret) || undefined,
      scopes: text_value(payload.scopes) || undefined,
      groupClaim: text_value(payload.group_claim) || undefined,
      enabled: payload.enabled === true,
      updatedBy: principal.user_id,
    });
  }

  private async public_share_overview() {
    const principal = await this.principal();
    const apps = await list_apps_for_principal(principal);
    const entries: Array<Record<string, unknown>> = [];
    for (const app of apps) {
      const shares = await list_app_shares(app.id);
      for (const share of shares) {
        entries.push({
          ...share,
          app_name: app.name,
          app_slug: app.slug,
          counts: await app_share_view_counts(share.id),
          sessions: await list_app_share_sessions(share.id, 20),
        });
      }
    }
    return entries;
  }

  async apps_state() {
    const principal = await this.principal();
    const apps = await list_apps_for_principal(principal);
    const pageCounts = await Promise.all(apps.map((app) => count_app_pages(app.id)));
    return {
      apps: apps.map((app, index) => ({
        ...app,
        page_count: pageCounts[index] ?? 0,
      })),
      collections: await list_collections({ include_hidden: false }),
      roles: await list_roles(),
    };
  }

  async app_state() {
    await this.principal();
    const payload = body();
    const appSlug = text_value(payload.slug);
    const app = await get_app_by_slug(appSlug);
    const pages = await list_app_pages(app.id);
    const revisions: Record<string, Awaited<ReturnType<typeof list_app_page_revisions>>> = {};
    for (const page of pages) {
      revisions[page.id] = await list_app_page_revisions(page.id);
    }
    return {
      app,
      pages,
      menu: await list_app_menu(app.id),
      access: await list_app_access(app.id),
      queries: await list_app_queries(app.id),
      revisions,
    };
  }

  async app_create() {
    const principal = await this.principal();
    const payload = body();
    return await create_app({
      name: text_value(payload.name),
      description: text_value(payload.description),
      icon: text_value(payload.icon) || "layout-grid",
      color: text_value(payload.color),
      createdBy: principal.user_id,
    });
  }

  async app_update() {
    await this.principal();
    const payload = body();
    const status = text_value(payload.status);
    return await update_app(text_value(payload.id), {
      name: text_value(payload.name) || undefined,
      description:
        payload.description === undefined
          ? undefined
          : text_value(payload.description),
      icon: text_value(payload.icon) || undefined,
      color: text_value(payload.color) || undefined,
      status:
        status === "active" || status === "inactive" ? status : undefined,
      settings:
        payload.settings === undefined
          ? undefined
          : object_value(payload.settings),
    });
  }

  async app_capability_catalog() {
    await this.principal();
    return {
      capabilities: listCapabilities().map((capability) => ({
        id: capability.id,
        title: capability.title,
        description: capability.description ?? "",
        pack: capability.pack,
        collections: capability.collections,
        writes: capability.writes,
        input_fields: capability.inputFields ?? [],
      })),
    };
  }

  async app_capability_test() {
    const principal = await this.principal();
    const payload = body();
    const appId = text_value(payload.id) || text_value(payload.app_id);
    if (!appId) throw new EtHttpError(400, "An app is required.");
    const capability = text_value(payload.capability);
    if (!capability) throw new EtHttpError(400, "A capability is required.");
    const app = await get_app(appId);
    const pages = await list_app_pages(app.id, true);
    const pageSlug = text_value(payload.page_slug);
    const page = pageSlug
      ? pages.find((entry) => entry.slug === pageSlug)
      : pages[0];
    if (!page) throw new EtHttpError(400, "This app has no page to test against.");
    const result = await run_capability({
      id: capability,
      input: object_value(payload.input),
      principal,
      app: { id: app.id, slug: app.slug, name: app.name },
      page: { id: page.id, slug: page.slug, name: page.name },
      profile: merge_commerce_sources(
        app.settings.profile,
        payload.profile
      ),
    });
    return {
      status: "ok",
      data: result.data,
      request_id: result.request_id,
      duration_ms: result.duration_ms,
    };
  }

  async app_profile_validate() {
    await this.principal();
    const payload = body();
    const appId = text_value(payload.app_id);
    const app = appId ? await get_app(appId) : null;
    const rawSettings =
      payload.settings === undefined
        ? app?.settings ?? {}
        : object_value(payload.settings);
    const settingsCheck = validate_app_settings(rawSettings);
    const profile =
      payload.profile !== undefined
        ? payload.profile
        : object_value(rawSettings.profile);
    const hasCommerceProfile =
      Object.keys(merge_commerce_sources(profile)).length > 0;
    const pages = app ? await list_app_pages(app.id, true) : [];
    const pageUsesCommerce = pages.some((page) => {
      const declared = page.settings.capabilities;
      return (
        Array.isArray(declared) &&
        declared.some((entry) => {
          const id =
            typeof entry === "string"
              ? entry
              : entry && typeof entry === "object"
                ? String((entry as { id?: unknown }).id ?? "")
                : "";
          return id.startsWith("commerce.");
        })
      );
    });
    if (!hasCommerceProfile && !pageUsesCommerce) {
      return {
        valid: settingsCheck.valid,
        settings_issues: settingsCheck.issues,
        issues: [],
        profile: {},
      };
    }
    const profileCheck = await validate_commerce_profile(profile, {
      fresh: true,
    });
    return {
      valid: settingsCheck.valid && profileCheck.valid,
      settings_issues: settingsCheck.issues,
      issues: profileCheck.issues,
      profile: profileCheck.profile,
    };
  }

  async app_validate() {
    await this.principal();
    const payload = body();
    const appId = text_value(payload.id) || text_value(payload.app_id);
    if (!appId) throw new EtHttpError(400, "An app is required.");
    const app = await get_app(appId);
    const pages = await list_app_pages(app.id, true);
    const issues: Array<{ path: string; message: string }> = [];
    for (const page of pages) {
      const widgets = Array.isArray(page.settings.widgets)
        ? page.settings.widgets
        : [];
      for (const [index, raw] of widgets.entries()) {
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
          issues.push({
            path: `${page.slug}.widgets.${index}`,
            message: "Widget is not an object.",
          });
          continue;
        }
        const type = String((raw as Record<string, unknown>).type ?? "");
        if (
          type &&
          !(APP_WIDGET_TYPES as readonly string[]).includes(type) &&
          !getAppWidgetExtension(type)
        ) {
          issues.push({
            path: `${page.slug}.widgets.${index}`,
            message: `Unknown widget type '${type}'.`,
          });
        }
      }
      const declared = page.settings.capabilities;
      if (Array.isArray(declared)) {
        for (const entry of declared) {
          const id =
            typeof entry === "string"
              ? entry
              : entry && typeof entry === "object"
                ? String((entry as { id?: unknown }).id ?? "")
                : "";
          if (id && !hasCapability(id)) {
            issues.push({
              path: `${page.slug}.capabilities`,
              message: `Unknown capability '${id}'.`,
            });
          }
        }
      }
      if (page.type === "form" && page.collection) {
        try {
          const collection = await get_collection(page.collection);
          if (collection.settings.managed) {
            issues.push({
              path: `${page.slug}`,
              message: `Generic form targets managed collection '${collection.name}'.`,
            });
          }
        } catch {
          issues.push({
            path: `${page.slug}`,
            message: `Collection '${page.collection}' was not found.`,
          });
        }
      }
    }
    const settings = validate_app_settings(app.settings);
    for (const issue of settings.issues) {
      issues.push({ path: `settings.${issue.path}`, message: issue.message });
    }
    const profile = merge_commerce_sources(app.settings.profile);
    const usesCommerce = Object.keys(profile).length > 0;
    if (usesCommerce) {
      const validation = await validate_commerce_profile(profile, {
        fresh: true,
      });
      for (const issue of validation.issues) {
        issues.push({ path: `profile.${issue.path}`, message: issue.message });
      }
    }
    return { valid: issues.length === 0, issues };
  }

  async app_delete() {
    await this.principal();
    const payload = body();
    await delete_app(text_value(payload.id));
    return { deleted: true };
  }

  async app_page_create() {
    const principal = await this.principal();
    const payload = body();
    const type = text_value(payload.type) as AppPageType;
    const audience = text_value(payload.audience);
    return await create_app_page({
      appId: text_value(payload.app_id),
      name: text_value(payload.name),
      type,
      collection: text_value(payload.collection) || null,
      audience:
        audience === "portal" || audience === "public" || audience === "staff"
          ? audience
          : "staff",
      layout: object_value(payload.layout),
      settings: object_value(payload.settings),
      createdBy: principal.user_id,
    });
  }

  async app_page_status() {
    await this.principal();
    const payload = body();
    const status = text_value(payload.status) === "published" ? "published" : "draft";
    return await set_app_page_status(text_value(payload.id), status);
  }

  async app_page_delete() {
    await this.principal();
    const payload = body();
    await delete_app_page(text_value(payload.id));
    return { deleted: true };
  }

  async app_menu_create() {
    await this.principal();
    const payload = body();
    return await create_app_menu_item({
      appId: text_value(payload.app_id),
      label: text_value(payload.label),
      pageId: text_value(payload.page_id) || null,
      url: text_value(payload.url) || null,
      roles: string_array(payload.roles),
    });
  }

  async app_menu_delete() {
    await this.principal();
    const payload = body();
    await delete_app_menu_item(text_value(payload.id));
    return { deleted: true };
  }

  async app_menu_update() {
    await this.principal();
    const payload = body();
    return await update_app_menu_item(text_value(payload.id), {
      label: text_value(payload.label) || undefined,
      pageId:
        payload.page_id === undefined
          ? undefined
          : text_value(payload.page_id) || null,
      url: payload.url === undefined ? undefined : text_value(payload.url) || null,
      icon: payload.icon === undefined ? undefined : text_value(payload.icon) || null,
      roles: payload.roles === undefined ? undefined : string_array(payload.roles),
      sort: payload.sort === undefined ? undefined : number_value(payload.sort),
      visible:
        payload.visible === undefined ? undefined : bool_value(payload.visible),
    });
  }

  async app_access_save() {
    await this.principal();
    const payload = body();
    const access = text_value(payload.access);
    const allowed = new Set(["none", "view", "edit", "manage"]);
    await save_app_access({
      appId: text_value(payload.app_id),
      roleId: number_value(payload.role_id),
      access: (allowed.has(access) ? access : "none") as
        | "none"
        | "view"
        | "edit"
        | "manage",
      pageIds: string_array(payload.page_ids),
    });
    return { saved: true };
  }

  async app_page_update() {
    await this.principal();
    const payload = body();
    const audience = text_value(payload.audience);
    const type = text_value(payload.type);
    return await update_app_page(text_value(payload.id), {
      name: text_value(payload.name) || undefined,
      audience:
        audience === "staff" || audience === "portal" || audience === "public"
          ? (audience as AppAudience)
          : undefined,
      type:
        type === "list" ||
        type === "detail" ||
        type === "form" ||
        type === "dashboard" ||
        type === "custom"
          ? (type as AppPageType)
          : undefined,
      collection:
        payload.collection === undefined
          ? undefined
          : text_value(payload.collection) || null,
      settings:
        payload.settings === undefined
          ? undefined
          : object_value(payload.settings),
    });
  }

  async app_query_create() {
    await this.principal();
    const payload = body();
    const type = text_value(payload.type) as AppQueryType;
    return await create_app_query({
      appId: text_value(payload.app_id),
      pageId: text_value(payload.page_id) || null,
      name: text_value(payload.name),
      type:
        type === "count" ||
        type === "record" ||
        type === "collection" ||
        type === "http"
          ? type
          : "collection",
      config: object_value(payload.config),
      runOn: text_value(payload.run_on) || "page_load",
      cacheTtl: Math.max(0, number_value(payload.cache_ttl)),
      roles: string_array(payload.roles),
    });
  }

  async app_query_update() {
    await this.principal();
    const payload = body();
    const type = text_value(payload.type) as AppQueryType;
    return await update_app_query(text_value(payload.id), {
      name: text_value(payload.name) || undefined,
      type:
        type === "count" ||
        type === "record" ||
        type === "collection" ||
        type === "http"
          ? type
          : undefined,
      config:
        payload.config === undefined ? undefined : object_value(payload.config),
      runOn: text_value(payload.run_on) || undefined,
      cacheTtl:
        payload.cache_ttl === undefined
          ? undefined
          : Math.max(0, number_value(payload.cache_ttl)),
      roles: payload.roles === undefined ? undefined : string_array(payload.roles),
      pageId:
        payload.page_id === undefined ? undefined : text_value(payload.page_id) || null,
    });
  }

  async app_query_delete() {
    await this.principal();
    await delete_app_query(text_value(body().id));
    return { deleted: true };
  }

  async app_query_run() {
    const principal = await this.principal();
    const query = await get_app_query(text_value(body().id));
    return await run_app_query({ query, principal });
  }

  async app_page_revisions() {
    await this.principal();
    return await list_app_page_revisions(text_value(body().id));
  }

  async app_page_restore() {
    await this.principal();
    return await restore_app_page_revision(text_value(body().id));
  }

  async app_export() {
    await this.principal();
    return await export_app(text_value(body().id));
  }

  async app_versions() {
    await this.principal();
    return {
      versions: await list_app_versions(text_value(body().id)),
    };
  }

  async app_version_create() {
    const principal = await this.principal();
    const payload = body();
    return await create_app_version(text_value(payload.id), {
      name: text_value(payload.name) || undefined,
      createdBy: principal.user_id,
    });
  }

  async app_version_restore() {
    const principal = await this.principal();
    return await restore_app_version(text_value(body().id), {
      userId: principal.user_id,
    });
  }

  async app_version_delete() {
    await this.principal();
    await delete_app_version(text_value(body().id));
    return { deleted: true };
  }

  async app_shares() {
    await this.principal();
    const payload = body();
    return {
      shares: await list_app_shares(
        text_value(payload.id),
        text_value(payload.page_id) || undefined
      ),
    };
  }

  async app_share_create() {
    const principal = await this.principal();
    const payload = body();
    return await create_app_share({
      appId: text_value(payload.id),
      pageId: text_value(payload.page_id),
      publicFields: string_array(payload.public_fields),
      expiresAt:
        payload.expires_at === undefined || payload.expires_at === null ||
        payload.expires_at === ""
          ? null
          : Math.max(0, number_value(payload.expires_at)),
      accessMode: payload.access_mode === "sso" ? "sso" : "token",
      ssoGroups: string_array(payload.sso_groups),
      ssoDomains: string_array(payload.sso_domains),
      createdBy: principal.user_id,
    });
  }

  async app_share_revoke() {
    const principal = await this.principal();
    await revoke_app_share(text_value(body().id), principal.user_id);
    return { revoked: true };
  }

  async app_share_rotate() {
    const principal = await this.principal();
    return await rotate_app_share(text_value(body().id), principal.user_id);
  }

  async app_share_delete() {
    const principal = await this.principal();
    await delete_app_share(text_value(body().id), principal.user_id);
    return { deleted: true };
  }

  async app_share_views() {
    await this.principal();
    const shareId = text_value(body().id);
    return {
      views: await list_app_share_views(shareId),
      counts: await app_share_view_counts(shareId),
      sessions: await list_app_share_sessions(shareId),
    };
  }

  async app_share_session_revoke() {
    await this.principal();
    await revoke_app_share_session(text_value(body().id));
    return { revoked: true };
  }

  async app_logic_list() {
    await this.principal();
    return {
      logic: await list_app_logic(text_value(body().id)),
    };
  }

  async app_logic_save() {
    await this.principal();
    const payload = body();
    return await save_app_logic({
      appId: text_value(payload.id),
      id: text_value(payload.logic_id) || undefined,
      name: text_value(payload.name),
      body: text_value(payload.body),
      enabled: payload.enabled !== false,
      sort: number_value(payload.sort, 0),
    });
  }

  async app_logic_delete() {
    await this.principal();
    const payload = body();
    await delete_app_logic(text_value(payload.id), text_value(payload.logic_id));
    return { deleted: true };
  }

  async app_logic_test() {
    await this.principal();
    const payload = body();
    const result = run_app_logic_body(
      text_value(payload.body),
      object_value(payload.input)
    );
    return { result };
  }

  async app_datasources() {
    await this.principal();
    return {
      datasources: await list_app_datasources(text_value(body().id)),
    };
  }

  async app_datasource_create() {
    const principal = await this.principal();
    const payload = body();
    return await create_app_datasource({
      appId: text_value(payload.id),
      name: text_value(payload.name),
      baseUrl: text_value(payload.base_url),
      allowedHosts: string_array(payload.allowed_hosts),
      headers: header_map(payload.headers),
      createdBy: principal.user_id,
    });
  }

  async app_datasource_update() {
    const principal = await this.principal();
    const payload = body();
    return await update_app_datasource(
      text_value(payload.id),
      {
        name: text_value(payload.name) || undefined,
        baseUrl:
          payload.base_url === undefined
            ? undefined
            : text_value(payload.base_url),
        allowedHosts:
          payload.allowed_hosts === undefined
            ? undefined
            : string_array(payload.allowed_hosts),
        headers:
          payload.headers === undefined
            ? undefined
            : header_map(payload.headers),
      },
      principal.user_id
    );
  }

  async app_datasource_rotate() {
    const principal = await this.principal();
    const payload = body();
    return await rotate_app_datasource_secret(
      text_value(payload.id),
      header_map(payload.headers),
      principal.user_id
    );
  }

  async app_datasource_versions() {
    await this.principal();
    return {
      versions: await list_app_datasource_secrets(text_value(body().id)),
    };
  }

  async app_datasource_reencrypt() {
    const principal = await this.principal();
    return await reencrypt_app_datasource_secrets(principal.user_id);
  }

  async app_datasource_restore() {
    const principal = await this.principal();
    const payload = body();
    return await restore_app_datasource_secret(
      text_value(payload.id),
      text_value(payload.version_id),
      principal.user_id
    );
  }

  async app_datasource_delete() {
    const principal = await this.principal();
    await delete_app_datasource(text_value(body().id), principal.user_id);
    return { deleted: true };
  }

  async app_import() {
    const principal = await this.principal();
    const payload = body();
    return await import_app(payload.manifest as AppManifest, {
      userId: principal.user_id,
      name: text_value(payload.name) || undefined,
      slug: text_value(payload.slug) || undefined,
    });
  }

  async ai_app_draft() {
    await this.principal();
    return await generate_app_draft({
      prompt: text_value(body().prompt),
    });
  }

  async portal_state() {
    await this.principal();
    const payload = body();
    const appSlug = text_value(payload.slug);
    const app = appSlug ? await get_app_by_slug(appSlug) : null;
    const users = await list_portal_users();
    const accessByUser = new Map<
      number,
      Awaited<ReturnType<typeof list_portal_app_access>>
    >();
    for (const user of users) {
      accessByUser.set(user.id, await list_portal_app_access(user.id));
    }
    const linksByUser = new Map<
      number,
      Awaited<ReturnType<typeof list_portal_principal_links>>
    >();
    for (const user of users) {
      linksByUser.set(
        user.id,
        await list_portal_principal_links("portal", user.id)
      );
    }
    return {
      app,
      users,
      invites: await list_portal_invites(),
      sessions: await list_portal_sessions(),
      access: Object.fromEntries(accessByUser),
      links: Object.fromEntries(linksByUser),
      roles: await list_roles(),
      collections: await list_collections({ include_hidden: false }),
      apps: await list_apps_for_principal(await this.principal()),
    };
  }

  async portal_invite_create() {
    const principal = await this.principal();
    const payload = body();
    const requestedApps = string_array(payload.app_ids);
    const appIds: string[] = [];
    for (const requested of requestedApps) {
      try {
        appIds.push((await get_app_by_slug(requested)).id);
      } catch {
        appIds.push(requested);
      }
    }
    const created = await create_portal_invite({
      email: text_value(payload.email),
      name: text_value(payload.name) || undefined,
      roleId: number_value(payload.role_id),
      appIds,
      createdBy: principal.user_id,
    });
    const path = `/portal/accept/${created.token}`;
    return {
      invite: created.invite,
      user: created.user,
      path,
      url: `${this.origin()}${path}`,
    };
  }

  async portal_invite_revoke() {
    await this.principal();
    await revoke_portal_invite(text_value(body().id));
    return { revoked: true };
  }

  async portal_user_update() {
    await this.principal();
    const payload = body();
    const status = text_value(payload.status);
    return await update_portal_user(number_value(payload.id), {
      name: text_value(payload.name) || undefined,
      roleId:
        payload.role_id === undefined || payload.role_id === ""
          ? undefined
          : number_value(payload.role_id),
      status:
        status === "active" || status === "disabled" || status === "invited"
          ? status
          : undefined,
    });
  }

  async portal_user_status() {
    await this.principal();
    const payload = body();
    return await set_portal_user_status(
      number_value(payload.id),
      text_value(payload.status) === "active" ? "active" : "disabled"
    );
  }

  async portal_user_delete() {
    await this.principal();
    await delete_portal_user(number_value(body().id));
    return { deleted: true };
  }

  async portal_user_reset_sessions() {
    await this.principal();
    await revoke_all_portal_sessions(number_value(body().id));
    return { revoked: true };
  }

  async portal_session_revoke() {
    await this.principal();
    await revoke_portal_session(text_value(body().id));
    return { revoked: true };
  }

  async portal_app_access_save() {
    await this.principal();
    const payload = body();
    const userId = number_value(payload.user_id);
    const appId = text_value(payload.app_id);
    if (text_value(payload.access) === "none") {
      await delete_portal_app_access(userId, appId);
      return { deleted: true };
    }
    await save_portal_app_access({
      userId,
      appId,
      roleId: number_value(payload.role_id),
      access: "view",
    });
    return { saved: true };
  }

  async portal_link_save() {
    await this.principal();
    const payload = body();
    await save_portal_principal_link({
      principalKind: "portal",
      principalId: number_value(payload.user_id),
      collection: text_value(payload.collection),
      recordKey: text_value(payload.record_key),
    });
    return { saved: true };
  }

  async portal_link_delete() {
    await this.principal();
    await delete_portal_principal_link(number_value(body().id));
    return { deleted: true };
  }

  async portal_impersonate() {
    await this.principal();
    const user = await get_portal_user(number_value(body().id));
    await create_portal_session(user.id);
    return { url: "/portal" };
  }

  async reports() {
    await this.principal();
    return this.admin_view("reports", "Reports", { csrf_token: csrf_token() });
  }

  async reports_state() {
    await this.principal();
    return {
      reports: await list_reports(),
      collections: await list_collections({ include_hidden: false }),
      types: REPORT_TYPES,
      aggregates: REPORT_AGGREGATES,
    };
  }

  async report_create() {
    await this.principal();
    const payload = body();
    const type = text_value(payload.type) as ReportType;
    return await create_report({
      name: text_value(payload.name),
      slug: text_value(payload.slug) || undefined,
      collection: text_value(payload.collection),
      type: REPORT_TYPES.includes(type) ? type : "table",
      config: object_value(payload.config) as never,
      roles: string_array(payload.roles),
      status: text_value(payload.status) || "active",
    });
  }

  async report_update() {
    await this.principal();
    const payload = body();
    const type = text_value(payload.type) as ReportType;
    const aggregate = text_value(payload.aggregate) as ReportAggregate;
    const config = object_value(payload.config);
    if (payload.aggregate !== undefined) {
      config.aggregate = REPORT_AGGREGATES.includes(aggregate)
        ? aggregate
        : "count";
    }
    return await update_report(text_value(payload.id), {
      name: text_value(payload.name) || undefined,
      slug: text_value(payload.slug) || undefined,
      collection: text_value(payload.collection) || undefined,
      type: REPORT_TYPES.includes(type) ? type : undefined,
      config: config as never,
      roles: payload.roles === undefined ? undefined : string_array(payload.roles),
      status: text_value(payload.status) || undefined,
    });
  }

  async report_delete() {
    await this.principal();
    await delete_report(text_value(body().id));
    return { deleted: true };
  }

  async report_run() {
    const principal = await this.principal();
    return await run_report({
      report: await get_report(text_value(body().id)),
      principal,
    });
  }

  async print_formats() {
    await this.principal();
    return this.admin_view("print_formats", "Print Formats", {
      csrf_token: csrf_token(),
    });
  }

  async print_formats_state() {
    await this.principal();
    return {
      formats: await list_print_formats(),
      collections: await list_collections({ include_hidden: false }),
    };
  }

  async print_format_create() {
    await this.principal();
    const payload = body();
    return await create_print_format({
      name: text_value(payload.name),
      slug: text_value(payload.slug) || undefined,
      collection: text_value(payload.collection),
      body: text_value(payload.body) || undefined,
      css: text_value(payload.css) || undefined,
      settings: object_value(payload.settings),
      status: text_value(payload.status) || "active",
    });
  }

  async print_format_update() {
    await this.principal();
    const payload = body();
    return await update_print_format(text_value(payload.id), {
      name: text_value(payload.name) || undefined,
      slug: text_value(payload.slug) || undefined,
      collection: text_value(payload.collection) || undefined,
      body: payload.body === undefined ? undefined : text_value(payload.body),
      css: payload.css === undefined ? undefined : text_value(payload.css),
      settings:
        payload.settings === undefined
          ? undefined
          : object_value(payload.settings),
      status: text_value(payload.status) || undefined,
    });
  }

  async print_format_delete() {
    await this.principal();
    await delete_print_format(text_value(body().id));
    return { deleted: true };
  }

  async print_format_preview() {
    const principal = await this.principal();
    const payload = body();
    const format = await get_print_format(text_value(payload.id));
    const collection = text_value(payload.collection) || format.collection;
    const key = text_value(payload.key);
    if (!key) throw new EtHttpError(400, "Enter a record key to preview.");
    return {
      path: `/print/${format.slug}/${collection}/${encodeURIComponent(key)}`,
    };
  }

  async website() {
    await this.principal();
    return this.admin_view("website", "Website", { csrf_token: csrf_token() });
  }

  async website_state() {
    await this.principal();
    const pages = await list_site_pages();
    return {
      pages,
      settings: await get_site_settings(),
      collections: await list_collections({ include_hidden: false }),
      revisions: pages[0]
        ? await list_site_revisions(pages[0].id)
        : [],
    };
  }

  async site_page_create() {
    const principal = await this.principal();
    const payload = body();
    return await create_site_page({
      title: text_value(payload.title),
      path: text_value(payload.path) || undefined,
      document:
        payload.document === undefined
          ? undefined
          : normalize_site_document(payload.document),
      blocks: payload.blocks as never,
      settings: object_value(payload.settings),
      seo: object_value(payload.seo),
      createdBy: principal.user_id,
    });
  }

  async site_page_update() {
    await this.principal();
    const payload = body();
    return await update_site_page(text_value(payload.id), {
      title: text_value(payload.title) || undefined,
      path: text_value(payload.path) || undefined,
      document:
        payload.document === undefined
          ? undefined
          : normalize_site_document(payload.document),
      blocks: payload.blocks as never,
      seo:
        payload.seo === undefined ? undefined : object_value(payload.seo),
      settings:
        payload.settings === undefined
          ? undefined
          : object_value(payload.settings),
      status: text_value(payload.status) || undefined,
      publishAt:
        payload.publish_at === undefined
          ? undefined
          : expiry_value(payload.publish_at),
    });
  }

  async site_page_convert_legacy() {
    await this.principal();
    const pages = await list_site_pages();
    let converted = 0;
    for (const page of pages) {
      if (page.document.engine !== "blocks") continue;
      await update_site_page(page.id, {
        document: legacy_blocks_to_puck(page.document.blocks),
      });
      converted += 1;
    }
    return { converted };
  }

  async site_seed_starter() {
    const principal = await this.principal();
    const payload = body();
    const siteName = text_value(payload.site_name) || "Website";
    const starter = starter_site_pages(siteName);
    const existing = new Set((await list_site_pages()).map((page) => page.path));
    const created: string[] = [];
    for (const page of starter) {
      if (existing.has(page.path)) continue;
      const createdPage = await create_site_page({
        title: page.title,
        path: page.path,
        document: page.document,
        seo: page.seo as unknown as Record<string, unknown>,
        settings: {},
        createdBy: principal.user_id,
      });
      await publish_site_page({
        id: createdPage.id,
        userId: principal.user_id,
      });
      created.push(page.title);
    }
    const current = await get_site_settings();
    await save_site_settings({
      siteName,
      logo: current.logo,
      theme: current.theme as unknown as Record<string, unknown>,
      navigation: starter_navigation(),
      footer: current.footer,
      seo: current.seo as unknown as Record<string, unknown>,
    });
    return {
      created,
      existing: starter
        .filter((page) => existing.has(page.path))
        .map((page) => page.title),
    };
  }

  async site_page_publish() {
    const principal = await this.principal();
    const payload = body();
    return await publish_site_page({
      id: text_value(payload.id),
      userId: principal.user_id,
      publishAt:
        payload.publish_at === undefined || payload.publish_at === null
          ? null
          : expiry_value(payload.publish_at),
    });
  }

  async site_page_unpublish() {
    await this.principal();
    return await unpublish_site_page(text_value(body().id));
  }

  async site_page_delete() {
    await this.principal();
    await delete_site_page(text_value(body().id));
    return { deleted: true };
  }

  async site_page_revisions() {
    await this.principal();
    return await list_site_revisions(text_value(body().id));
  }

  async site_preview_token() {
    const principal = await this.principal();
    const payload = body();
    const page = await get_site_page(text_value(payload.id));
    const token = await create_site_preview_token({
      pageId: page.id,
      userId: principal.user_id,
    });
    return {
      token: token.token,
      expires_at: token.expires_at,
      path: `/site${page.path === "/" ? "" : page.path}?preview_token=${encodeURIComponent(
        token.token
      )}`,
    };
  }

  async site_import_legacy() {
    const principal = await this.principal();
    const payload = body();
    const pages = Array.isArray(payload.pages) ? payload.pages : [];
    if (pages.length === 0) {
      throw new EtHttpError(400, "Provide a pages array to import.");
    }
    const created: string[] = [];
    const updated: string[] = [];
    for (const entry of pages) {
      const page = object_value(entry);
      const title = text_value(page.title || page.name);
      const path = text_value(page.path || page.slug || title);
      if (!title && !path) continue;
      const existing = path ? await get_site_page_by_path(path) : null;
      const document =
        page.document === undefined
          ? undefined
          : normalize_site_document(page.document);
      if (existing) {
        await update_site_page(existing.id, {
          title: title || existing.title,
          ...(document
            ? { document }
            : {
                blocks: (Array.isArray(page.blocks)
                  ? page.blocks
                  : existing.blocks) as never,
              }),
          seo: object_value(page.seo),
          settings: object_value(page.settings),
        });
        updated.push(existing.title);
      } else {
        const pageCreated = await create_site_page({
          title: title || path,
          path,
          ...(document
            ? { document }
            : { blocks: (Array.isArray(page.blocks) ? page.blocks : []) as never }),
          seo: object_value(page.seo),
          settings: object_value(page.settings),
          createdBy: principal.user_id,
        });
        created.push(pageCreated.title);
      }
    }
    return { created, updated };
  }

  async site_revision_restore() {
    const principal = await this.principal();
    return await restore_site_revision(text_value(body().id), principal.user_id);
  }

  async site_settings_save() {
    await this.principal();
    const payload = body();
    const theme = object_value(payload.theme);
    return await save_site_settings({
      siteName: text_value(payload.site_name),
      logo: text_value(payload.logo),
      theme,
      navigation: Array.isArray(payload.navigation)
        ? (payload.navigation as Array<{ label: string; href: string }>)
        : [],
      footer: object_value(payload.footer),
      seo: object_value(payload.seo),
    });
  }

  async app_templates() {
    await this.principal();
    return this.admin_view("templates", "Templates", {
      csrf_token: csrf_token(),
    });
  }

  async templates_state() {
    await this.principal();
    const collections = await list_collections({ include_hidden: true });
    const installed = new Set(collections.map((entry) => entry.name));
    return {
      templates: TEMPLATE_MANIFESTS.map((template) => ({
        id: template.id,
        name: template.name,
        description: template.description,
        category: template.category,
        version: template.version,
        icon: template.icon,
        collections: template.collections.length,
        apps: template.apps?.length ?? 0,
        reports: template.reports?.length ?? 0,
        prints: template.prints?.length ?? 0,
        installed:
          template.collections.length > 0 &&
          template.collections.every((collection) => installed.has(collection.name)),
        partial:
          template.collections.some((collection) => installed.has(collection.name)) &&
          !template.collections.every((collection) => installed.has(collection.name)),
      })),
    };
  }

  async template_install() {
    const principal = await this.principal();
    const payload = body();
    const template = get_template(text_value(payload.id));
    if (!template) throw new EtHttpError(404, "Template not found.");
    return await install_template({
      manifest: template,
      userId: principal.user_id,
      sampleData: bool_value(payload.sample_data, true),
    });
  }

  async template_export() {
    const template = get_template(text_value(body().id));
    if (!template) throw new EtHttpError(404, "Template not found.");
    return template;
  }

  async template_uninstall() {
    const template = get_template(text_value(body().id));
    if (!template) throw new EtHttpError(404, "Template not found.");
    return await uninstall_template(template);
  }

  async template_diff() {
    const template = get_template(text_value(body().id));
    if (!template) throw new EtHttpError(404, "Template not found.");
    return await diff_template(template);
  }

  async audit() {
    await this.principal();
    await prune_audit_log();
    return this.admin_view("audit", "Audit & backup", {
      csrf_token: csrf_token(),
    });
  }

  async audit_state() {
    await this.principal();
    return {
      summary: await audit_summary(),
      entries: await list_audit_entries(200),
    };
  }

  async backup_export() {
    const principal = await this.principal();
    const payload = body();
    return await build_workspace_export({
      principal,
      includeRecords: bool_value(payload.include_records, false),
      recordLimit: number_value(payload.record_limit, 1000),
    });
  }

  async types_export() {
    await this.principal();
    return {
      types: generate_collection_types(
        await list_collections({ include_hidden: true })
      ),
    };
  }

  async workspace_restore() {
    const principal = await this.principal();
    const payload = body();
    const workspace = object_value(payload.workspace ?? payload.backup);
    return await restore_workspace({
      payload: workspace,
      userId: principal.user_id,
      importRecords: bool_value(payload.import_records, false),
    });
  }

  async translations() {
    await this.principal();
    return this.admin_view("translations", "Translations", {
      csrf_token: csrf_token(),
    });
  }

  async translations_state() {
    await this.principal();
    const payload = body();
    return {
      translations: await list_translations(
        text_value(payload.locale) || undefined,
        "portal"
      ),
    };
  }

  async translation_save() {
    await this.principal();
    const payload = body();
    return await save_translation({
      locale: text_value(payload.locale) || "en",
      namespace: "portal",
      key: text_value(payload.key),
      value: text_value(payload.value),
    });
  }

  async translation_delete() {
    await this.principal();
    await delete_translation(text_value(body().id));
    return { deleted: true };
  }

  async data_form_create() {
    const principal = await this.principal();
    const payload = body();
    const collection = text_value(payload.collection);
    const created = await create_public_form({
      collection,
      name: text_value(payload.name) || undefined,
      userId: principal.user_id,
    });
    const path = `/f/${created.token}`;
    const url = `${this.origin()}${path}`;
    const qr = await QRCode.toDataURL(url, {
      width: 240,
      margin: 1,
    });
    return {
      form: created.form,
      token: created.token,
      path,
      url,
      qr,
    };
  }

  async forms() {
    await this.principal();
    return this.admin_view("forms", "Forms", { csrf_token: csrf_token() });
  }

  async forms_state() {
    await this.principal();
    return {
      forms: await list_public_forms(),
      collections: await list_collections({ include_hidden: true }),
    };
  }

  async form_submissions() {
    await this.principal();
    return await list_form_submissions(text_value(body().id));
  }

  async form_update() {
    await this.principal();
    const payload = body();
    return await update_public_form(text_value(payload.id), {
      name: text_value(payload.name) || undefined,
      fields: Array.isArray(payload.fields) ? string_array(payload.fields) : undefined,
      settings:
        payload.settings === undefined
          ? undefined
          : object_value(payload.settings),
      status: text_value(payload.status) || undefined,
    });
  }

  async form_delete() {
    await this.principal();
    await delete_public_form(text_value(body().id));
    return { deleted: true };
  }

  async form_rotate() {
    await this.principal();
    const rotated = await rotate_public_form_token(text_value(body().id));
    const path = `/f/${rotated.token}`;
    const url = `${this.origin()}${path}`;
    const qr = await QRCode.toDataURL(url, { width: 240, margin: 1 });
    return { ...rotated, path, url, qr };
  }

  async form_submission_status() {
    await this.principal();
    const payload = body();
    const status = text_value(payload.status);
    await update_form_submission_status(
      text_value(payload.id),
      status === "spam" ? "spam" : status === "reviewed" ? "reviewed" : "created"
    );
    return { saved: true };
  }

  async data_import_parse() {
    const principal = await this.principal();
    if (!csrf_check(String(post("csrf_token") ?? ""))) {
      throw new EtHttpError(403, "CSRF token validation failed");
    }
    const file = await uploaded_file("file");
    if (!file) {
      throw new EtHttpError(400, "Choose an .xlsx file to import.");
    }
    if (!file.bytes) {
      throw new EtHttpError(400, "The workbook could not be read.");
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new EtHttpError(413, "The workbook is larger than 10 MB.");
    }
    const collection = String(post("collection") ?? "").trim();
    if (!collection) {
      throw new EtHttpError(400, "Choose a collection before importing.");
    }
    await get_collection(collection);
    const parsed = await parse_workbook(file.bytes, file.originalName);
    await cleanup_old_imports();
    const importId = await save_import({
      collection,
      filename: file.originalName,
      sheets: parsed.sheets,
      userId: principal.user_id,
    });
    return {
      import_id: importId,
      filename: file.originalName,
      sheets: parsed.sheets.map((sheet) => ({
        name: sheet.name,
        headers: sheet.headers,
        total_rows: sheet.total_rows,
        stored_rows: sheet.rows.length,
        truncated: sheet.truncated,
        preview: sheet.rows.slice(0, 5),
      })),
    };
  }

  async data_import_run() {
    const principal = await this.principal();
    const payload = body();
    const importId = text_value(payload.import_id);
    const sheetName = text_value(payload.sheet);
    const mappingRaw = object_value(payload.mapping);
    const mapping: Record<string, string> = {};
    for (const [header, field] of Object.entries(mappingRaw)) {
      if (typeof field === "string" && field.trim() !== "") {
        mapping[header] = field.trim();
      }
    }
    const stored = await load_import(
      importId,
      principal.user_id,
      principal.role.admin_access
    );
    const sheet = stored.sheets.find((entry) => entry.name === sheetName);
    if (!sheet) throw new EtHttpError(400, "Choose a sheet to import.");
    const result = await run_with_write_trust(
      admin_write_trust(principal.user_id),
      () =>
        import_sheet({
          collection: stored.collection,
          sheet,
          mapping,
          dry_run: payload.dry_run === true,
          actorUserId: principal.user_id,
        })
    );
    if (!result.dry_run && result.imported > 0) {
      await mark_import(importId, "imported");
    }
    return result;
  }

  async recycle_bin() {
    await this.principal();
    return this.admin_view("recycle_bin", "Recycle Bin", {
      csrf_token: csrf_token(),
    });
  }

  async data_recycle_bin_list() {
    await this.principal();
    const payload = body();
    return {
      entries: await list_recycle_bin(
        100,
        text_value(payload.collection) || undefined
      ),
    };
  }

  async data_recycle_bin_restore() {
    const principal = await this.principal();
    const payload = body();
    return await restore_recycle_bin(
      text_value(payload.id),
      principal.user_id
    );
  }

  async data_recycle_bin_delete() {
    await this.principal();
    const payload = body();
    await delete_recycle_bin_entry(text_value(payload.id));
    return { deleted: true };
  }

  async data_bootstrap() {
    await this.principal();
    return create_starter_collection();
  }

  async data_bootstrap_scan() {
    await this.principal();
    return scan_database_schema();
  }

  async data_bootstrap_apply() {
    await this.principal();
    return bootstrap_database();
  }

  async data_refresh() {
    await this.principal();
    await refresh_cms_schema();
    const payload = body();
    return this.data_snapshot(
      text_value(payload.collection) || undefined,
      1,
      "",
      false
    );
  }

  // -------------------------------------------------------------------------
  // Access
  // -------------------------------------------------------------------------

  async access_state() {
    await this.principal();
    return {
      overview: await get_access_overview(),
      runtime: get_public_runtime_config(),
    };
  }

  async access_role_save() {
    await this.principal();
    const payload = body();
    const id = number_value(payload.id);
    const parentRoleId =
      payload.parent_role_id === null ||
      payload.parent_role_id === undefined ||
      payload.parent_role_id === ""
        ? null
        : number_value(payload.parent_role_id);
    const input = {
      name: text_value(payload.name),
      description: text_value(payload.description),
      app_access: bool_value(payload.app_access, true),
      api_access: bool_value(payload.api_access, true),
      admin_access: bool_value(payload.admin_access),
      parent_role_id: parentRoleId,
    };
    return id > 0 ? update_role(id, input) : create_role(input);
  }

  async access_role_delete() {
    await this.principal();
    await delete_role(number_value(body().id));
    return { deleted: true };
  }

  async access_permissions_save() {
    await this.principal();
    const payload = body();
    return replace_permissions(
      number_value(payload.role_id),
      array_value<CmsPermissionInput>(payload.permissions)
    );
  }

  async access_permissions_state() {
    await this.principal();
    return list_permissions(number_value(body().role_id));
  }

  async access_user_role() {
    await this.principal();
    const payload = body();
    return set_user_role(number_value(payload.user_id), number_value(payload.role_id));
  }

  async access_key_create() {
    await this.principal();
    const payload = body();
    const expiresAt = expiry_value(payload.expires_at);
    const rawUserId = payload.user_id;
    const userId =
      rawUserId === null || rawUserId === undefined || rawUserId === ""
        ? null
        : number_value(rawUserId);
    return create_api_key({
      name: text_value(payload.name),
      roleId: number_value(payload.role_id),
      userId,
      expiresAt,
    });
  }

  async access_key_revoke() {
    await this.principal();
    await revoke_api_key(number_value(body().id));
    return { revoked: true };
  }

  async access_key_delete() {
    await this.principal();
    await delete_api_key(number_value(body().id));
    return { deleted: true };
  }

  // -------------------------------------------------------------------------
  // Self-service profile
  // -------------------------------------------------------------------------

  async profile() {
    const principal = await this.app_principal();
    const overview = await get_profile_overview(principal);
    return this.admin_view("profile", "Profile & API keys", {
      overview,
      api_base: `${this.origin()}/api/v1/cms`,
      update_password_url: site_url(
        `eterc_administrators/update_password/${overview.account.id}`
      ),
    });
  }

  async profile_state() {
    const principal = await this.app_principal();
    return {
      overview: await get_profile_overview(principal),
      api_base: `${this.origin()}/api/v1/cms`,
    };
  }

  async profile_key_create() {
    const principal = await this.app_principal();
    const payload = body();
    return create_self_api_key(principal, {
      name: text_value(payload.name),
      expiresAt: expiry_value(payload.expires_at),
    });
  }

  async profile_key_revoke() {
    const principal = await this.app_principal();
    await revoke_self_api_key(principal, number_value(body().id));
    return { revoked: true };
  }

  // -------------------------------------------------------------------------
  // Project settings
  // -------------------------------------------------------------------------

  async settings_state() {
    const principal = await this.principal();
    const projectDefaults = {
      owner: principal.user_email,
      url: this.origin(),
    };
    return {
      runtime: get_public_runtime_config(),
      collections: await list_collections({ include_hidden: true }),
      project: get_cms_project_settings(projectDefaults),
    };
  }

  async settings_save() {
    const principal = await this.principal();
    const payload = body();
    const cms = object_value(payload.cms);
    const projectDefaults = {
      owner: principal.user_email,
      url: this.origin(),
    };
    save_cms_settings({
      max_page_size: Math.max(
        1,
        Math.min(500, number_value(cms.max_page_size, 200))
      ),
      seed_member_role: bool_value(cms.seed_member_role, true),
    });
    const projectInput = object_value(payload.project);
    const project =
      Object.keys(projectInput).length > 0
        ? save_cms_project_settings(projectInput, projectDefaults)
        : get_cms_project_settings(projectDefaults);
    return { runtime: get_public_runtime_config(), project };
  }

  async settings_bootstrap() {
    await this.principal();
    return create_starter_collection();
  }

  async settings_refresh() {
    await this.principal();
    await refresh_cms_schema();
    return { refreshed: true };
  }

  async api_reference() {
    redirect(site_url("api-reference"));
  }
}
