import { admin_login_path } from "@/engine/config";
import { Eterc } from "@/engine/controller";
import { features } from "@/engine/features";
import "@/extensions";
import { csrf_check, csrf_token } from "@/engine/csrf";
import { get_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import { redirect } from "@/engine/Url";
import {
  assert_field_access,
  apply_presets,
  assert_rule_group,
  authorize,
  filter_fields,
  get_role_by_id,
  list_roles,
  require_human_user,
  row_matches_rule_group,
  rule_group_to_filter,
} from "@/modules/cms/cms-access";
import {
  assert_app_access,
  filter_app_pages_by_grant,
  get_app_by_slug,
  get_app_page,
  list_app_menu,
  list_app_pages,
  list_app_queries,
  list_apps_for_principal,
  page_allowed_by_grant,
  run_app_query,
  run_page_queries,
} from "@/modules/cms/cms-apps";
import {
  get_collection,
  get_record,
  list_records,
  run_cms_transaction,
} from "@/modules/cms/cms-store";
import {
  create_record_with_flows,
  delete_record_with_flows,
  update_record_with_flows,
} from "@/modules/flows/flow-event-hooks";
import {
  list_junction_ids,
  save_junction_ids,
} from "@/modules/cms/cms-relations";
import {
  admin_write_trust,
  assert_managed_write,
  run_with_write_trust,
} from "@/modules/cms/cms-managed";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import { add_comment, list_comments } from "@/modules/flows/flow-tasks";
import {
  decide_task,
  get_task_detail,
  list_tasks_for_principal,
} from "@/modules/flows/flow-approval";
import { commerce_register_state } from "./commerce/register";
import { merge_commerce_sources } from "./commerce/profile";
import { resolve_app_settings } from "./app-settings";
import { run_capability } from "./capabilities";
import { listCapabilities } from "./capabilities";
import { run_page_action } from "./action-runner";
import { create_binding_scope } from "./bindings";
import { runHooks } from "./extensions";
import { load_widget_reports, normalize_widgets } from "./widgets";
import { load_app_page_data, visible_app_menu } from "./page-data";
import { run_app_logic_definitions } from "@/modules/cms/cms-app-logic";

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

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function record_key(value: unknown): string | number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const textValue = String(value ?? "").trim();
  if (!textValue) throw new EtHttpError(400, "A record key is required.");
  return textValue;
}

export default class App_runtime extends Eterc {
  private async principal(): Promise<CmsPrincipal> {
    try {
      return await require_human_user({ requireAppAccess: true });
    } catch (error) {
      if (error instanceof EtHttpError && error.status === 401) {
        redirect(admin_login_path());
      }
      throw error;
    }
  }

  private visible_menu(
    menu: Awaited<ReturnType<typeof list_app_menu>>,
    principal: CmsPrincipal
  ) {
    return menu.filter(
      (item) =>
        principal.role.admin_access ||
        item.roles.length === 0 ||
        item.roles.includes(principal.role.slug) ||
        item.roles.includes(String(principal.role.id))
    );
  }

  private async app_child_context(payload: Record<string, unknown>) {
    const parentCollection = text(payload.parent_collection);
    const parentId = record_key(payload.parent_id);
    const fieldName = text(payload.field);
    const parent = await get_collection(parentCollection);
    const field = parent.fields.find(
      (entry) =>
        entry.name === fieldName &&
        (entry.interface === "child_records" ||
          entry.interface === "reverse_relation")
    );
    if (!field) {
      throw new EtHttpError(400, "The related-records field was not found.");
    }
    const childCollectionName = text(field.options?.collection);
    const parentField = text(
      field.options?.parentField ??
        field.options?.parent_field ??
        field.options?.foreignKey ??
        field.options?.foreign_key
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
    return { parentCollection, parentId, field, child, parentField };
  }

  private async app_junction_context(payload: Record<string, unknown>) {
    const parentCollection = text(payload.parent_collection);
    const parentId = record_key(payload.parent_id);
    const fieldName = text(payload.field);
    const parent = await get_collection(parentCollection);
    const field = parent.fields.find(
      (entry) =>
        entry.name === fieldName &&
        entry.interface === "many_to_many_junction"
    );
    if (!field) {
      throw new EtHttpError(400, "The junction relation field was not found.");
    }
    const targetCollection = text(
      field.options?.relatedCollection ?? field.options?.related_collection
    );
    if (!targetCollection) {
      throw new EtHttpError(400, "Configure the related collection first.");
    }
    return { parentCollection, parentId, field, targetCollection };
  }

  async data_reverse_relation_list() {
    const principal = await this.principal();
    const ctx = await this.app_child_context(body());
    await authorize(principal, ctx.parentCollection, "read");
    const policy = await authorize(principal, ctx.child.name, "read");
    const accessFilter = await rule_group_to_filter(
      policy.filter,
      principal,
      ctx.child.name
    );
    const result = await list_records(ctx.child.name, {
      filter: { [ctx.parentField]: { _eq: String(ctx.parentId) } },
      access_filter: accessFilter,
      page: 1,
      limit: 200,
    });
    const allowed = new Set(
      policy.fields.includes("*")
        ? ctx.child.fields.map((field) => field.name)
        : [ctx.child.primary_key, ...policy.fields]
    );
    return {
      rows: result.rows.map((row) =>
        filter_fields(policy.fields, row, ctx.child.primary_key)
      ),
      fields: ctx.child.fields.filter((field) => allowed.has(field.name)),
      total: result.total,
    };
  }

  async data_child_records_list() {
    const principal = await this.principal();
    const ctx = await this.app_child_context(body());
    await authorize(principal, ctx.parentCollection, "read");
    const policy = await authorize(principal, ctx.child.name, "read");
    const accessFilter = await rule_group_to_filter(
      policy.filter,
      principal,
      ctx.child.name
    );
    const result = await list_records(ctx.child.name, {
      filter: { [ctx.parentField]: { _eq: String(ctx.parentId) } },
      access_filter: accessFilter,
      page: 1,
      limit: 500,
    });
    const allowed = new Set(
      policy.fields.includes("*")
        ? ctx.child.fields.map((field) => field.name)
        : [ctx.child.primary_key, ...policy.fields]
    );
    return {
      rows: result.rows.map((row) =>
        filter_fields(policy.fields, row, ctx.child.primary_key)
      ),
      fields: ctx.child.fields.filter((field) => allowed.has(field.name)),
    };
  }

  async data_child_record_save() {
    const principal = await this.principal();
    const payload = body();
    const ctx = await this.app_child_context(payload);
    await authorize(principal, ctx.parentCollection, "read");
    const values = object(payload.values);
    delete values[ctx.parentField];
    const writableValues = { ...values };
    values[ctx.parentField] = ctx.parentId;
    const id = payload.id;
    if (id !== undefined && id !== null && id !== "") {
      const policy = await authorize(principal, ctx.child.name, "update");
      const existing = await get_record(ctx.child.name, record_key(id));
      if (
        String(existing[ctx.parentField] ?? "") !== String(ctx.parentId) ||
        !(await row_matches_rule_group(
          existing,
          policy.filter,
          principal,
          ctx.child.name
        ))
      ) {
        throw new EtHttpError(403, "This child record is outside your access.");
      }
      await assert_field_access(
        principal,
        ctx.child.name,
        "update",
        writableValues,
        policy
      );
      const merged = { ...existing, ...values };
      await assert_rule_group(
        merged,
        policy.filter,
        principal,
        ctx.child.name,
        "update"
      );
      await assert_rule_group(
        merged,
        policy.validation,
        principal,
        ctx.child.name,
        "field validation"
      );
      return await update_record_with_flows(
        ctx.child.name,
        record_key(id),
        values,
        principal.user_id,
        principal
      );
    }
    const policy = await authorize(principal, ctx.child.name, "create");
    await assert_field_access(
      principal,
      ctx.child.name,
      "create",
      writableValues,
      policy
    );
    const presetValues = await apply_presets(
      values,
      policy.presets,
      principal,
      ctx.child.name
    );
    await assert_rule_group(
      presetValues,
      policy.filter,
      principal,
      ctx.child.name,
      "create"
    );
    await assert_rule_group(
      presetValues,
      policy.validation,
      principal,
      ctx.child.name,
      "field validation"
    );
    return await create_record_with_flows(
      ctx.child.name,
      presetValues,
      principal.user_id,
      principal
    );
  }

  async data_child_record_delete() {
    const principal = await this.principal();
    const payload = body();
    const ctx = await this.app_child_context(payload);
    await authorize(principal, ctx.parentCollection, "read");
    const policy = await authorize(principal, ctx.child.name, "delete");
    const id = record_key(payload.id);
    const existing = await get_record(ctx.child.name, id);
    if (
      String(existing[ctx.parentField] ?? "") !== String(ctx.parentId) ||
      !(await row_matches_rule_group(
        existing,
        policy.filter,
        principal,
        ctx.child.name
      ))
    ) {
      throw new EtHttpError(403, "This child record is outside your access.");
    }
    await delete_record_with_flows(ctx.child.name, id, principal);
    return { deleted: true };
  }

  async data_relation_values() {
    const principal = await this.principal();
    const ctx = await this.app_junction_context(body());
    await authorize(principal, ctx.parentCollection, "read");
    return {
      ids: await list_junction_ids(
        ctx.parentCollection,
        ctx.field.name,
        ctx.parentId
      ),
    };
  }

  async data_relation_save() {
    const principal = await this.principal();
    const payload = body();
    const ctx = await this.app_junction_context(payload);
    await authorize(principal, ctx.parentCollection, "update");
    await authorize(principal, ctx.targetCollection, "read");
    const parent = await get_collection(ctx.parentCollection);
    const check_managed = () =>
      assert_managed_write(parent, "update", principal.user_id);
    if (principal.role.admin_access) {
      await run_with_write_trust(
        admin_write_trust(principal.user_id),
        check_managed
      );
    } else {
      await check_managed();
    }
    const ids = Array.isArray(payload.ids)
      ? payload.ids
          .filter(
            (entry): entry is string | number =>
              typeof entry === "string" || typeof entry === "number"
          )
          .map(String)
      : [];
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

  async data_query_run() {
    if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    const appSlug = text(payload.app);
    if (!appSlug) throw new EtHttpError(400, "An app is required.");
    const app = await get_app_by_slug(appSlug);
    const grant = await assert_app_access(app, principal);
    const pageSlug = text(payload.page);
    if (pageSlug) {
      const page = await get_app_page(app.id, pageSlug);
      if (!page_allowed_by_grant(page.id, grant)) {
        throw new EtHttpError(403, "You do not have access to this page.");
      }
    }
    const name = text(payload.query);
    const query = (await list_app_queries(app.id)).find(
      (entry) => entry.name === name
    );
    if (!query) throw new EtHttpError(404, "App query not found.");
    return await run_app_query({
      query,
      principal,
      scope: { state: object(payload.state) },
    });
  }

  async data_commerce_rows() {
    const principal = await this.principal();
    const payload = body();
    const appSlug = text(payload.app);
    if (!appSlug) throw new EtHttpError(400, "An app is required.");
    const app = await get_app_by_slug(appSlug);
    const grant = await assert_app_access(app, principal);
    const pageSlug = text(payload.page);
    if (pageSlug) {
      const page = await get_app_page(app.id, pageSlug);
      if (!page_allowed_by_grant(page.id, grant)) {
        throw new EtHttpError(403, "You do not have access to this page.");
      }
    }
    const collectionName = text(payload.collection);
    if (!collectionName) {
      throw new EtHttpError(400, "A collection is required.");
    }
    const policy = await authorize(principal, collectionName, "read");
    const accessFilter = await rule_group_to_filter(
      policy.filter,
      principal,
      collectionName
    );
    const collection = await get_collection(collectionName);
    const search = text(payload.search).trim();
    const requestedLimit = Number(payload.limit);
    const limit = Math.max(
      1,
      Math.min(200, Number.isFinite(requestedLimit) ? requestedLimit : 60)
    );
    const configuredFilter =
      payload.filter &&
      typeof payload.filter === "object" &&
      !Array.isArray(payload.filter)
        ? (payload.filter as Record<string, unknown>)
        : undefined;
    const sort =
      typeof payload.sort === "string" && payload.sort.trim()
        ? payload.sort.trim()
        : undefined;
    const direction = payload.direction === "asc" ? "asc" : "desc";
    const result = await list_records(collectionName, {
      page: 1,
      limit,
      search: search || undefined,
      filter: configuredFilter,
      sort,
      direction: sort ? direction : undefined,
      access_filter: accessFilter,
    });
    return {
      collection: {
        name: collection.name,
        label: collection.label || collection.name,
        primary_key: collection.primary_key,
        fields: collection.fields,
      },
      rows: result.rows.map((row) =>
        filter_fields(policy.fields, row, collection.primary_key)
      ),
      total: result.total,
    };
  }

  async data_capability_list() {
    const principal = await this.principal();
    const payload = body();
    await this.assert_app_page(principal, payload);
    return {
      capabilities: listCapabilities().map((capability) => ({
        id: capability.id,
        title: capability.title,
        description: capability.description ?? "",
        pack: capability.pack,
        collections: capability.collections,
        writes: capability.writes,
        roles: capability.roles ?? [],
        input_fields: capability.inputFields ?? [],
      })),
    };
  }

  async data_capability_run() {
    if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    const id = text(payload.capability ?? payload.id);
    if (!id) throw new EtHttpError(400, "A capability is required.");
    const app = await get_app_by_slug(text(payload.app));
    const grant = await assert_app_access(app, principal);
    const pageSlug = text(payload.page);
    if (!pageSlug) throw new EtHttpError(400, "A page is required.");
    const page = await get_app_page(app.id, pageSlug);
    if (!page_allowed_by_grant(page.id, grant)) {
      throw new EtHttpError(403, "You do not have access to this page.");
    }
    this.assert_page_capability(page.settings.capabilities, id);
    const result = await run_capability({
      id,
      input: payload.input ?? payload.values ?? {},
      principal,
      app: { id: app.id, slug: app.slug, name: app.name },
      page: { id: page.id, slug: page.slug, name: page.name },
      profile: this.capability_profile(
        app.settings,
        page.settings,
        payload,
        principal
      ),
    });
    return {
      status: "ok",
      data: result.data,
      message: null,
      request_id: result.request_id,
      capability: result.capability,
      duration_ms: result.duration_ms,
    };
  }

  private assert_page_capability(declared: unknown, id: string): void {
    if (!Array.isArray(declared) || declared.length === 0) return;
    const ids = declared.flatMap((entry) => {
      if (typeof entry === "string") return [entry];
      if (entry && typeof entry === "object" && !Array.isArray(entry)) {
        const value = (entry as Record<string, unknown>).id;
        return typeof value === "string" ? [value] : [];
      }
      return [];
    });
    if (!ids.includes(id)) {
      throw new EtHttpError(
        403,
        "This capability is not enabled for this page.",
        "POLICY"
      );
    }
  }

  private capability_profile(
    appSettings: Record<string, unknown>,
    pageSettings: Record<string, unknown>,
    payload: Record<string, unknown>,
    principal: CmsPrincipal
  ): unknown {
    const base = resolve_app_settings(appSettings);
    let override: unknown =
      pageSettings.profile ?? pageSettings.commerce_profile;
    // A runtime profile override is an administrative escape hatch. App pages
    // and packs declare their profile in page settings instead.
    if (principal.role.admin_access && payload.profile !== undefined) {
      override = payload.profile;
    } else if (
      principal.role.admin_access &&
      payload.config !== undefined
    ) {
      override = payload.config;
    }
    const merged = merge_commerce_sources(base.profile, override);
    if (!merged.currency) merged.currency = base.currency;
    return merged;
  }

  private async run_capability_for_payload(
    principal: CmsPrincipal,
    payload: Record<string, unknown>,
    id: string,
    input: Record<string, unknown>
  ): Promise<unknown> {
    const app = await get_app_by_slug(text(payload.app));
    const grant = await assert_app_access(app, principal);
    const pageSlug = text(payload.page);
    if (!pageSlug) throw new EtHttpError(400, "A page is required.");
    const page = await get_app_page(app.id, pageSlug);
    if (!page_allowed_by_grant(page.id, grant)) {
      throw new EtHttpError(403, "You do not have access to this page.");
    }
    this.assert_page_capability(page.settings.capabilities, id);
    const result = await run_capability({
      id,
      input,
      principal,
      app: { id: app.id, slug: app.slug, name: app.name },
      page: { id: page.id, slug: page.slug, name: page.name },
      profile: this.capability_profile(
        app.settings,
        page.settings,
        payload,
        principal
      ),
    });
    return result.data;
  }

  async data_checkout() {
    if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    const items = Array.isArray(payload.items)
      ? (payload.items as Array<Record<string, unknown>>).map((entry) => ({
          product_id: String(entry.product_id ?? entry.productId ?? ""),
          quantity: Number(entry.quantity ?? 0),
          discount: Number(entry.discount ?? 0),
        }))
      : [];
    return await this.run_capability_for_payload(
      principal,
      payload,
      "commerce.checkout",
      {
        items,
        customer_name: text(payload.customer_name),
        discount: Number(payload.discount ?? 0),
        paid:
          payload.paid === undefined ||
          payload.paid === null ||
          payload.paid === ""
            ? undefined
            : Number(payload.paid),
        payment_method: text(payload.payment_method) || "cash",
        payments: Array.isArray(payload.payments)
          ? (payload.payments as Array<Record<string, unknown>>).map(
              (entry) => ({
                method: text(entry.method),
                amount: Number(entry.amount ?? 0),
                reference: text(entry.reference),
              })
            )
          : undefined,
        cashier_name: text(payload.cashier_name) || principal.label,
        idempotency_key: text(payload.idempotency_key),
        session_id: payload.session_id ? String(payload.session_id) : null,
        register_id: payload.register_id ? String(payload.register_id) : null,
        store_id: payload.store_id ? String(payload.store_id) : null,
      }
    );
  }

  async data_register_state() {
    const principal = await this.principal();
    const payload = body();
    const app = await this.assert_app_page(principal, payload);
    const pageSlug = text(payload.page);
    const page = pageSlug ? await get_app_page(app.id, pageSlug) : null;
    return await commerce_register_state({
      principal,
      registerId: payload.register_id ? String(payload.register_id) : null,
      storeId: payload.store_id ? String(payload.store_id) : null,
      profile: this.capability_profile(
        app.settings,
        page?.settings ?? {},
        payload,
        principal
      ),
    });
  }

  async data_register_open() {
    if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    return await this.run_capability_for_payload(
      principal,
      payload,
      "commerce.register.open",
      {
        register_id: String(payload.register_id ?? ""),
        opening_cash: Number(payload.opening_cash ?? 0),
        cashier_name: text(payload.cashier_name) || principal.label,
      }
    );
  }

  async data_register_close() {
    if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    return await this.run_capability_for_payload(
      principal,
      payload,
      "commerce.register.close",
      {
        session_id: String(payload.session_id ?? ""),
        closing_cash: Number(payload.closing_cash ?? 0),
      }
    );
  }

  async data_cash_movement() {
    if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    return await this.run_capability_for_payload(
      principal,
      payload,
      "commerce.register.cash_movement",
      {
        session_id: String(payload.session_id ?? ""),
        type: text(payload.type) === "out" ? "out" : "in",
        amount: Number(payload.amount ?? 0),
        reason: text(payload.reason),
      }
    );
  }

  async data_return() {
    if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    return await this.run_capability_for_payload(
      principal,
      payload,
      "commerce.refund",
      {
        sale_id: String(payload.sale_id ?? ""),
        reason: text(payload.reason),
        refund_method: text(payload.refund_method) || "cash",
        lines: Array.isArray(payload.lines)
          ? (payload.lines as Array<Record<string, unknown>>).map((entry) => ({
              line_id: entry.line_id ?? entry.id ?? "",
              quantity: Number(entry.quantity ?? 0),
            }))
          : undefined,
      }
    );
  }

  private async assert_app_page(
    principal: CmsPrincipal,
    payload: Record<string, unknown>
  ) {
    const appSlug = text(payload.app);
    if (!appSlug) throw new EtHttpError(400, "An app is required.");
    const app = await get_app_by_slug(appSlug);
    const grant = await assert_app_access(app, principal);
    const pageSlug = text(payload.page);
    if (pageSlug) {
      const page = await get_app_page(app.id, pageSlug);
      if (!page_allowed_by_grant(page.id, grant)) {
        throw new EtHttpError(403, "You do not have access to this page.");
      }
    }
    return app;
  }

  async data_record_save() {
    const context = get_context();
    if (!csrf_check(context.headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    const appSlug = text(payload.app);
    if (!appSlug) {
      throw new EtHttpError(400, "An app is required.");
    }
    const app = await get_app_by_slug(appSlug);
    const grant = await assert_app_access(app, principal);
    const pageSlug = text(payload.page);
    if (pageSlug) {
      const page = await get_app_page(app.id, pageSlug);
      if (!page_allowed_by_grant(page.id, grant)) {
        throw new EtHttpError(403, "You do not have access to this page.");
      }
    }
    const collection = text(payload.collection);
    if (!collection) {
      throw new EtHttpError(400, "A collection is required.");
    }
    const values = object(payload.values);
    const id = payload.id;
    if (id !== undefined && id !== null && String(id) !== "") {
      const policy = await authorize(principal, collection, "update");
      const existing = await get_record(collection, record_key(id));
      if (
        !(await row_matches_rule_group(
          existing,
          policy.filter,
          principal,
          collection
        ))
      ) {
        throw new EtHttpError(403, "This record is outside your access policy.");
      }
      await assert_field_access(principal, collection, "update", values, policy);
      const merged = { ...existing, ...values };
      await assert_rule_group(merged, policy.filter, principal, collection, "update");
      await assert_rule_group(
        merged,
        policy.validation,
        principal,
        collection,
        "field validation"
      );
      const row = await update_record_with_flows(
        collection,
        record_key(id),
        values,
        principal.user_id,
        principal
      );
      const primaryKey = (await get_collection(collection)).primary_key;
      return filter_fields(policy.fields, row, primaryKey);
    }
    const policy = await authorize(principal, collection, "create");
    await assert_field_access(principal, collection, "create", values, policy);
    const presetValues = await apply_presets(
      values,
      policy.presets,
      principal,
      collection
    );
    await assert_rule_group(
      presetValues,
      policy.filter,
      principal,
      collection,
      "create"
    );
    await assert_rule_group(
      presetValues,
      policy.validation,
      principal,
      collection,
      "field validation"
    );
    const row = await create_record_with_flows(
      collection,
      presetValues,
      principal.user_id,
      principal,
      { allowSortOverride: true }
    );
    const primaryKey = (await get_collection(collection)).primary_key;
    return filter_fields(policy.fields, row, primaryKey);
  }

  async data_action_run() {
    if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    return await run_page_action({
      principal,
      appSlug: text(payload.app),
      pageSlug: text(payload.page),
      actionId: text(payload.action_id),
      flowId: text(payload.flow_id),
      collection: text(payload.collection) || null,
      recordKey:
        payload.record_key === null || payload.record_key === undefined
          ? null
          : String(payload.record_key),
    });
  }

  async data_task_list() {
    const principal = await this.principal();
    const payload = body();
    await this.assert_app_page(principal, payload);
    const requested = text(payload.status);
    const status =
      requested === "open" || requested === "all" || requested === "pending"
        ? (requested as "open" | "all" | "pending")
        : "pending";
    return {
      tasks: await list_tasks_for_principal(principal, status),
    };
  }

  async data_task_state() {
    const principal = await this.principal();
    const payload = body();
    await this.assert_app_page(principal, payload);
    const taskId = text(payload.task_id);
    if (!taskId) throw new EtHttpError(400, "A task is required.");
    return await get_task_detail(principal, taskId);
  }

  async data_task_decide() {
    if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    await this.assert_app_page(principal, payload);
    const taskId = text(payload.task_id);
    const decision = text(payload.decision);
    if (decision !== "approved" && decision !== "rejected") {
      throw new EtHttpError(400, "Choose approve or reject.");
    }
    return await decide_task({
      principal,
      taskId,
      decision,
      comment: text(payload.comment),
    });
  }

  async data_comments() {
    const principal = await this.principal();
    const payload = body();
    const collection = text(payload.collection);
    const recordKey = record_key(payload.record_key);
    const policy = await authorize(principal, collection, "read");
    const row = await get_record(collection, recordKey);
    if (
      !(await row_matches_rule_group(
        row,
        policy.filter,
        principal,
        collection
      ))
    ) {
      throw new EtHttpError(403, "This record is outside your access policy.");
    }
    return await list_comments({
      collection,
      recordKey,
      audience: "staff",
    });
  }

  async data_comment_add() {
    if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const principal = await this.principal();
    const payload = body();
    const collection = text(payload.collection);
    const recordKey = record_key(payload.record_key);
    const policy = await authorize(principal, collection, "read");
    const row = await get_record(collection, recordKey);
    if (
      !(await row_matches_rule_group(
        row,
        policy.filter,
        principal,
        collection
      ))
    ) {
      throw new EtHttpError(403, "This record is outside your access policy.");
    }
    return await add_comment({
      collection,
      recordKey,
      body: text(payload.body),
      visibility: text(payload.visibility) === "portal" ? "portal" : "internal",
      authorKind: "user",
      authorId: principal.user_id,
      authorName: principal.label,
    });
  }

  async index() {
    if (!features.apps()) throw new EtHttpError(404, "Apps are disabled.");
    const principal = await this.principal();
    const apps = await list_apps_for_principal(principal);
    return this.templates.view("app_runtime/launcher", {
      apps,
      principal,
    });
  }

  async data_relation_options() {
    const principal = await this.principal();
    const payload = body();
    const collectionName = String(payload.collection ?? "");
    const search = String(payload.search ?? "").trim();
    const limit = Math.max(
      1,
      Math.min(50, Number(payload.limit ?? 25) || 25)
    );
    const policy = await authorize(principal, collectionName, "read");
    const accessFilter = await rule_group_to_filter(
      policy.filter,
      principal,
      collectionName
    );
    const result = await list_records(collectionName, {
      page: 1,
      limit,
      search: search || undefined,
      access_filter: accessFilter,
    });
    const collection = await get_collection(collectionName);
    const allowed = new Set(
      policy.fields.includes("*")
        ? collection.fields.map((field) => field.name)
        : [collection.primary_key, ...policy.fields]
    );
    return {
      collection: {
        name: collection.name,
        label: collection.label,
        primary_key: collection.primary_key,
        display_template: collection.display_template,
        fields: collection.fields.filter((field) =>
          allowed.has(field.name)
        ),
      },
      rows: result.rows.map((row) =>
        filter_fields(policy.fields, row, collection.primary_key)
      ),
      total: result.total,
    };
  }

  async page() {
    if (!features.apps()) throw new EtHttpError(404, "Apps are disabled.");
    const principal = await this.principal();
    const appSlug = query_value("app");
    if (!appSlug) {
      redirect("app");
    }
    const app = await get_app_by_slug(appSlug);
    const previewRoleId = Number(query_value("view_as_role") || 0);
    let effective = principal;
    let previewRole = null;
    if (principal.role.admin_access && previewRoleId > 0) {
      const role = await get_role_by_id(previewRoleId);
      if (role) {
        effective = { ...principal, role };
        previewRole = role;
      }
    }
    const grant = await assert_app_access(app, effective);
    const previewPages = principal.role.admin_access && query_value("preview") === "1";
    const pages = filter_app_pages_by_grant(
      await list_app_pages(app.id, !previewPages, "staff"),
      grant
    );
    if (pages.length === 0) {
      const drafts = principal.role.admin_access
        ? filter_app_pages_by_grant(
            await list_app_pages(app.id, false, "staff"),
            grant
          )
        : [];
      return this.templates.view("app_runtime/empty", {
        app,
        principal: effective,
        pages: drafts,
        portal: principal.role.admin_access
          ? (await list_app_pages(app.id, true, "portal")).length > 0
          : false,
      });
    }
    const requested = query_value("page");
    const page = requested
      ? pages.find((entry) => entry.slug === requested)
      : pages[0];
    if (!page) throw new EtHttpError(404, "App page not found.");
    const menu = visible_app_menu(
      await list_app_menu(app.id),
      pages,
      effective,
      "staff"
    );
    const data = await load_app_page_data({
      principal: effective,
      pages,
      page,
      query: get_context().query,
      audience: "staff",
    });
    const queries = await run_page_queries({
      appId: app.id,
      pageId: page.id,
      principal: effective,
      scope: create_binding_scope({
        principal: effective,
        app,
        page,
        params: get_context().query,
        data,
      }),
    });
    data.queries = queries;
    data.widget_reports = await load_widget_reports(
      normalize_widgets(page.settings.widgets),
      effective
    );
    const baseScope = create_binding_scope({
      principal: effective,
      app,
      page,
      params: get_context().query,
      data,
      queries,
    });
    const logic = await run_app_logic_definitions({
      appId: app.id,
      input: {
        user: baseScope.user,
        portal: baseScope.portal,
        params: baseScope.params,
        page: baseScope.page,
        app: baseScope.app,
        data,
        rows: baseScope.rows,
        record: baseScope.record,
        queries: baseScope.queries,
      },
    });
    data.logic = logic;
    data.bindings = create_binding_scope({
      principal: effective,
      app,
      page,
      params: get_context().query,
      data,
      queries,
      logic,
    });
    await runHooks("app.pageLoad", {
      principal: effective,
      app,
      page,
      data,
      queries,
      scope: data.bindings,
    });
    data.csrf_token = csrf_token();

    return this.templates.view("app_runtime/page", {
      principal: effective,
      app,
      pages,
      menu,
      page,
      data,
      current_path: requested,
      preview: previewPages,
      preview_role: previewRole,
      preview_roles: principal.role.admin_access ? await list_roles() : [],
    });
  }
}
