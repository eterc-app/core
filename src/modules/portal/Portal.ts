import { csrf_check, csrf_token } from "@/engine/csrf";
import { features } from "@/engine/features";
import { Eterc } from "@/engine/controller";
import "@/extensions";
import { ENV, TRUST_PROXY } from "@/engine/config";
import { get_cms_project_settings } from "@/modules/cms/cms-project";
import { get_login_access_state } from "@/modules/login/login-settings";
import { portal_labels } from "@/modules/i18n/translations";
import { get_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import { redirect, site_url, public_url } from "@/engine/Url";
import { password_breach_error } from "@/engine/password-policy";
import { send_email } from "@/modules/eterc_email";
import { send_login_notice } from "@/modules/account-notices";
import {
  assert_field_access,
  apply_presets,
  assert_rule_group,
  authorize,
  filter_fields,
  row_matches_rule_group,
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
} from "@/modules/cms/cms-store";
import {
  create_record_with_flows,
  update_record_with_flows,
} from "@/modules/flows/flow-event-hooks";
import {
  decide_task,
  get_task_detail,
  list_tasks_for_principal,
  notifications_for_principal,
  read_all_notifications,
  read_notification,
} from "@/modules/flows/flow-approval";
import { add_comment, list_comments } from "@/modules/flows/flow-tasks";
import { load_app_page_data, visible_app_menu } from "@/modules/app_runtime/page-data";
import { create_binding_scope } from "@/modules/app_runtime/bindings";
import { run_app_logic_definitions } from "@/modules/cms/cms-app-logic";
import { run_page_action } from "@/modules/app_runtime/action-runner";
import { runHooks } from "@/modules/app_runtime/extensions";
import {
  load_widget_reports,
  normalize_widgets,
} from "@/modules/app_runtime/widgets";
import type { CmsApp } from "@/modules/cms/cms-apps";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import {
  accept_portal_invite,
  change_portal_password,
  create_portal_password_reset,
  create_portal_session,
  destroy_portal_session,
  get_portal_session,
  get_portal_user,
  list_portal_principal_links,
  list_portal_sessions,
  load_portal_invite,
  load_portal_password_reset,
  portal_can_access_app,
  portal_principal,
  reset_portal_password,
  resolve_portal_app_session,
  verify_portal_login,
  type PortalSession,
} from "./portal-auth";

function query_value(name: string): string {
  const value = get_context().query[name];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function post(name: string): string {
  const context = get_context();
  const value = context.formData?.get(name);
  return typeof value === "string" ? value : "";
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
  if (!TRUST_PROXY) return "";
  const headers = get_context().headers;
  const forwarded = headers.get("x-forwarded-for") ?? "";
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? "";
}

function safe_next(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//")) return "";
  return value;
}

export default class Portal extends Eterc {
  private async app_session(
    appSlug: string
  ): Promise<{ app: CmsApp; session: PortalSession }> {
    const session = await get_portal_session();
    if (!session) throw new EtHttpError(401, "Sign in to open this portal.");
    const app = await get_app_by_slug(appSlug);
    if (!(await portal_can_access_app(app, session))) {
      throw new EtHttpError(403, "You do not have access to this portal.");
    }
    const appSession = await resolve_portal_app_session(app.id);
    if (!appSession) {
      throw new EtHttpError(403, "You do not have access to this portal.");
    }
    return { app, session: appSession };
  }

  private async login_view(options: {
    app?: CmsApp | null;
    next?: string;
    message?: string;
    email?: string;
  }) {
    const labels = await portal_labels(get_cms_project_settings().language);
    return this.templates.view("portal/login", {
      app: options.app ?? null,
      next: options.next ?? "",
      message: options.message ?? "",
      email: options.email ?? "",
      signup: get_login_access_state().sign_up,
      labels,
    });
  }

  async index() {
    if (!features.portals()) throw new EtHttpError(404, "Portals are disabled.");
    const session = await get_portal_session();
    if (!session) {
      const messages: Record<string, string> = {
        active: "Email verified. Sign in to continue.",
        pending:
          "Email verified. An administrator must approve your account before you can sign in.",
        invalid: "That verification link is invalid or has already been used.",
      };
      const status = query_value("status");
      return await this.login_view({
        next: safe_next(query_value("next")),
        message: messages[status] ?? "",
      });
    }
    const apps = await list_apps_for_principal(portal_principal(session));
    if (apps.length === 1) redirect(`/portal/${apps[0]!.slug}`);
    if (apps.length === 0) {
      return this.templates.view("portal/launcher", {
        apps,
        principal: portal_principal(session),
      });
    }
    return this.templates.view("portal/launcher", {
      apps,
      principal: portal_principal(session),
    });
  }

  async show() {
    if (!features.portals()) throw new EtHttpError(404, "Portals are disabled.");
    const parts = query_value("path").split("/").filter(Boolean);
    const first = parts[0] ?? "";
    const session = await get_portal_session();

    if (first === "logout") {
      await destroy_portal_session();
      redirect("/portal");
    }
    if (first === "forgot") {
      return this.templates.view("portal/forgot", { sent: false });
    }
    if (first === "reset") {
      const token = parts[1] ?? "";
      try {
        const reset = await load_portal_password_reset(token);
        return this.templates.view("portal/reset", {
          token,
          email: reset.email,
        });
      } catch (error) {
        return this.templates.view("portal/forgot", {
          sent: true,
          message:
            error instanceof Error ? error.message : "This link is not valid.",
        });
      }
    }
    if (first === "accept") {
      const token = parts[1] ?? "";
      try {
        const loaded = await load_portal_invite(token);
        return this.templates.view("portal/accept", {
          token,
          email: loaded.user.email,
          name: loaded.user.name,
        });
      } catch (error) {
        return this.templates.view("portal/login", {
          app: null,
          message:
            error instanceof Error
              ? error.message
              : "This invitation is not valid.",
        });
      }
    }
    if (first === "profile") {
      if (!session) redirect("/portal");
      const links = await list_portal_principal_links("portal", session.user.id);
      const sessions = await list_portal_sessions(session.user.id);
      const apps = await list_apps_for_principal(portal_principal(session));
      return this.templates.view("portal/profile", {
        user: await get_portal_user(session.user.id),
        links,
        sessions,
        apps,
        message: query_value("changed") ? "Password updated." : "",
      });
    }
    if (first === "tasks") {
      if (!session) redirect("/portal");
      const principal = portal_principal(session);
      const requested = parts[1] ?? query_value("task");
      let selected: Awaited<ReturnType<typeof get_task_detail>> | null = null;
      if (requested) {
        try {
          selected = await get_task_detail(principal, requested);
        } catch {
          selected = null;
        }
      }
      const notifications = await notifications_for_principal(principal);
      return this.templates.view("tasks/index", {
        principal,
        csrf_token: csrf_token(),
        apiBase: "/api/xhr/portal",
        csrfToken: csrf_token(),
        initialTasks: await list_tasks_for_principal(principal, "open"),
        initialNotifications: notifications.items,
        initialSelected: selected?.task ?? null,
        initialComments: selected?.comments ?? [],
        initialTab:
          query_value("tab") === "notifications" ? "notifications" : "tasks",
        selected_task_id: requested,
      });
    }
    if (first === "login") {
      const appSlug = query_value("app");
      let app: CmsApp | null = null;
      if (appSlug) {
        try {
          app = await get_app_by_slug(appSlug);
        } catch {
          app = null;
        }
      }
      if (session) {
        redirect(app ? `/portal/${app.slug}` : "/portal");
      }
      return await this.login_view({
        app,
        next: safe_next(query_value("next")),
        message: query_value("reset") ? "Password updated. Sign in again." : "",
      });
    }

    const appSlug = first;
    if (!appSlug) {
      if (!session) return await this.login_view({ next: safe_next(query_value("next")) });
      const apps = await list_apps_for_principal(portal_principal(session));
      if (apps.length === 1) redirect(`/portal/${apps[0]!.slug}`);
      return this.templates.view("portal/launcher", {
        apps,
        principal: portal_principal(session),
      });
    }

    let app: CmsApp;
    try {
      app = await get_app_by_slug(appSlug);
    } catch {
      throw new EtHttpError(404, "Portal not found.");
    }
    if (!session) {
      return await this.login_view({ app, next: `/portal/${app.slug}` });
    }
    if (!(await portal_can_access_app(app, session))) {
      throw new EtHttpError(403, "You do not have access to this portal.");
    }
    const appSession = await resolve_portal_app_session(app.id);
    if (!appSession) throw new EtHttpError(403, "You do not have access to this portal.");
    const principal = portal_principal(appSession, app.id);
    const grant = await assert_app_access(app, principal);
    const pages = filter_app_pages_by_grant(
      await list_app_pages(app.id, true, "portal"),
      grant
    );
    if (pages.length === 0) {
      return this.templates.view("portal/empty", { app });
    }
    const requested = parts.slice(1).join("/");
    const page = requested
      ? pages.find((entry) => entry.slug === requested)
      : pages[0];
    if (!page) throw new EtHttpError(404, "Portal page not found.");
    const menu = visible_app_menu(
      await list_app_menu(app.id),
      pages,
      principal,
      "portal"
    );
    const data = await load_app_page_data({
      principal,
      pages,
      page,
      query: get_context().query,
      audience: "portal",
      includeCollections: false,
    });
    const queries = await run_page_queries({
      appId: app.id,
      pageId: page.id,
      principal,
      scope: create_binding_scope({
        principal,
        app,
        page,
        params: get_context().query,
        data,
      }),
    });
    data.queries = queries;
    data.widget_reports = await load_widget_reports(
      normalize_widgets(page.settings.widgets),
      principal
    );
    const baseScope = create_binding_scope({
      principal,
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
      principal,
      app,
      page,
      params: get_context().query,
      data,
      queries,
      logic,
    });
    await runHooks("app.pageLoad", {
      principal,
      app,
      page,
      data,
      queries,
      scope: data.bindings,
    });
    data.csrf_token = csrf_token();
    const notificationCounts = await notifications_for_principal(principal);
    return this.templates.view("portal/page", {
      app,
      pages,
      menu,
      page,
      data,
      principal,
      notifications: { unread: notificationCounts.unread },
    });
  }

  private async assert_password_not_breached(password: string): Promise<void> {
    const error = await password_breach_error(password);
    if (error !== null) {
      throw new EtHttpError(400, error);
    }
  }

  async auth_login() {
    const email = post("email");
    const password = post("password");
    const appSlug = post("app");
    const next = safe_next(post("next"));
    const user = await verify_portal_login(email, password, {
      ip: client_ip(),
    });
    await create_portal_session(user.id, {
      appId: null,
      ip: client_ip(),
      userAgent: get_context().headers.get("user-agent") ?? "",
    });
    void send_login_notice({
      email: user.email,
      ip: client_ip(),
      userAgent: get_context().headers.get("user-agent") ?? "",
      resetUrl: public_url("portal/forgot"),
    }).catch(() => {
      // Notices never affect sign-in.
    });
    if (next) redirect(next);
    if (appSlug) {
      const app = await get_app_by_slug(appSlug);
      const session = await get_portal_session();
      if (session && (await portal_can_access_app(app, session))) {
        redirect(`/portal/${app.slug}`);
      }
      redirect("/portal");
    }
    redirect("/portal");
  }

  async auth_logout() {
    await destroy_portal_session();
    redirect("/portal");
  }

  async auth_accept() {
    const token = post("token");
    const password = post("password");
    const confirm = post("confirm_password");
    if (password !== confirm) {
      throw new EtHttpError(400, "The passwords do not match.");
    }
    await this.assert_password_not_breached(password);
    const user = await accept_portal_invite(token, {
      name: post("name"),
      password,
    });
    await create_portal_session(user.id, {
      ip: client_ip(),
      userAgent: get_context().headers.get("user-agent") ?? "",
    });
    redirect("/portal");
  }

  async auth_forgot() {
    const email = post("email").trim();
    if (!email) throw new EtHttpError(400, "Enter your email address.");
    const reset = await create_portal_password_reset(email);
    const resetUrl = reset.token
      ? public_url(`portal/reset/${reset.token}`)
      : null;
    if (resetUrl !== null) {
      await send_email(
        email,
        "Reset your portal password",
        `<p>Use this link to choose a new password:</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>This link expires in one hour.</p>`
      );
    }
    return this.templates.view("portal/forgot", {
      sent: true,
      reset_url: ENV === "dev" && resetUrl ? resetUrl : "",
    });
  }

  async auth_reset() {
    const token = post("token");
    const password = post("password");
    const confirm = post("confirm_password");
    if (password !== confirm) {
      throw new EtHttpError(400, "The passwords do not match.");
    }
    await this.assert_password_not_breached(password);
    await reset_portal_password(token, password);
    redirect("/portal?reset=1");
  }

  async auth_change_password() {
    const session = await get_portal_session();
    if (!session) redirect("/portal");
    const password = post("password");
    if (password !== post("confirm_password")) {
      throw new EtHttpError(400, "The passwords do not match.");
    }
    await this.assert_password_not_breached(password);
    await change_portal_password(
      session.user.id,
      post("current_password"),
      password
    );
    await create_portal_session(session.user.id, {
      ip: client_ip(),
      userAgent: get_context().headers.get("user-agent") ?? "",
    });
    redirect("/portal/profile?changed=1");
  }

  async data_action_run() {
    const context = get_context();
    if (!csrf_check(context.headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const session = await get_portal_session();
    if (!session) throw new EtHttpError(401, "Sign in to run this action.");
    const payload = body();
    const appSlug = String(payload.app ?? "");
    let principal = portal_principal(session);
    if (appSlug) {
      const scope = await this.app_session(appSlug);
      principal = portal_principal(scope.session, scope.app.id);
    }
    return await run_page_action({
      principal,
      appSlug,
      pageSlug: String(payload.page ?? ""),
      actionId: String(payload.action_id ?? ""),
      flowId: String(payload.flow_id ?? ""),
      collection: String(payload.collection ?? "") || null,
      recordKey:
        payload.record_key === null || payload.record_key === undefined
          ? null
          : String(payload.record_key),
    });
  }

  async data_query_run() {
    const context = get_context();
    if (!csrf_check(context.headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const payload = body();
    const appSlug = String(payload.app ?? "");
    if (!appSlug) throw new EtHttpError(400, "An app is required.");
    const scope = await this.app_session(appSlug);
    const principal = portal_principal(scope.session, scope.app.id);
    const grant = await assert_app_access(scope.app, principal);
    const pageSlug = String(payload.page ?? "");
    if (pageSlug) {
      const page = await get_app_page(scope.app.id, pageSlug);
      if (!page_allowed_by_grant(page.id, grant)) {
        throw new EtHttpError(403, "You do not have access to this page.");
      }
    }
    const name = String(payload.query ?? "");
    const query = (await list_app_queries(scope.app.id)).find(
      (entry) => entry.name === name
    );
    if (!query) throw new EtHttpError(404, "App query not found.");
    const state =
      payload.state && typeof payload.state === "object" && !Array.isArray(payload.state)
        ? (payload.state as Record<string, unknown>)
        : {};
    return await run_app_query({ query, principal, scope: { state } });
  }

  async data_state() {
    const context = get_context();
    if (!csrf_check(context.headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const session = await get_portal_session();
    if (!session) throw new EtHttpError(401, "Sign in to open tasks.");
    const principal = portal_principal(session);
    return {
      tasks: await list_tasks_for_principal(principal, "open"),
      notifications: await notifications_for_principal(principal),
    };
  }

  async data_task_detail() {
    const context = get_context();
    if (!csrf_check(context.headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const session = await get_portal_session();
    if (!session) throw new EtHttpError(401, "Sign in to open tasks.");
    return await get_task_detail(
      portal_principal(session),
      String(body().task_id ?? "")
    );
  }

  async data_task_decide() {
    const context = get_context();
    if (!csrf_check(context.headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const session = await get_portal_session();
    if (!session) throw new EtHttpError(401, "Sign in to open tasks.");
    const payload = body();
    return await decide_task({
      principal: portal_principal(session),
      taskId: String(payload.task_id ?? ""),
      decision:
        String(payload.decision ?? "") === "rejected" ? "rejected" : "approved",
      comment: String(payload.comment ?? ""),
    });
  }

  async data_notification_read() {
    const context = get_context();
    if (!csrf_check(context.headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const session = await get_portal_session();
    if (!session) throw new EtHttpError(401, "Sign in to open tasks.");
    await read_notification(
      portal_principal(session),
      String(body().id ?? "")
    );
    return { ok: true };
  }

  async data_notifications_read_all() {
    const context = get_context();
    if (!csrf_check(context.headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const session = await get_portal_session();
    if (!session) throw new EtHttpError(401, "Sign in to open tasks.");
    await read_all_notifications(portal_principal(session));
    return { ok: true };
  }

  async data_comment_add() {
    const context = get_context();
    if (!csrf_check(context.headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const payload = body();
    const appSlug = String(payload.app ?? "");
    const appScope = appSlug ? await this.app_session(appSlug) : null;
    const session = appScope?.session ?? (await get_portal_session());
    if (!session) throw new EtHttpError(401, "Sign in to comment.");
    const principal = portal_principal(session, appScope?.app.id ?? null);
    const collection = String(payload.collection ?? "");
    const recordKey = String(payload.record_key ?? "");
    const taskId = String(payload.task_id ?? "") || null;
    if (taskId && (!collection || !recordKey)) {
      await get_task_detail(principal, taskId);
      return await add_comment({
        taskId,
        body: String(payload.body ?? ""),
        visibility: "portal",
        authorKind: "portal",
        authorId: session.user.id,
        authorName: session.user.name || session.user.email,
      });
    }
    if (!collection || !recordKey) {
      throw new EtHttpError(400, "A collection and record are required.");
    }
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
      taskId,
      collection,
      recordKey,
      body: String(payload.body ?? ""),
      visibility: "portal",
      authorKind: "portal",
      authorId: session.user.id,
      authorName: session.user.name || session.user.email,
    });
  }

  async data_comments() {
    const payload = body();
    const appSlug = String(payload.app ?? "");
    const appScope = appSlug ? await this.app_session(appSlug) : null;
    const session = appScope?.session ?? (await get_portal_session());
    if (!session) throw new EtHttpError(401, "Sign in to view comments.");
    const collection = String(payload.collection ?? "");
    const recordKey = String(payload.record_key ?? "");
    if (!collection || !recordKey) return [];
    const principal = portal_principal(session, appScope?.app.id ?? null);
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
      audience: "portal",
    });
  }

  async data_record_save() {
    const context = get_context();
    if (!csrf_check(context.headers.get("x-et-csrf") ?? "")) {
      throw new EtHttpError(403, "The security token is missing or invalid.");
    }
    const payload = body();
    const appSlug = String(payload.app ?? "");
    if (!appSlug) throw new EtHttpError(400, "An app is required.");
    const scope = await this.app_session(appSlug);
    const principal: CmsPrincipal = portal_principal(scope.session, scope.app.id);
    const grant = await assert_app_access(scope.app, principal);
    const pageSlug = String(payload.page ?? "");
    if (pageSlug) {
      const page = await get_app_page(scope.app.id, pageSlug);
      if (!page_allowed_by_grant(page.id, grant)) {
        throw new EtHttpError(403, "You do not have access to this page.");
      }
    }
    const collection = String(payload.collection ?? "");
    const values =
      payload.values && typeof payload.values === "object" && !Array.isArray(payload.values)
        ? (payload.values as Record<string, unknown>)
        : {};
    const id = payload.id;
    if (id !== undefined && id !== null && String(id) !== "") {
      const policy = await authorize(principal, collection, "update");
      const existing = await get_record(collection, String(id));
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
        String(id),
        values,
        null,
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
      null,
      principal,
      { allowSortOverride: true }
    );
    const primaryKey = (await get_collection(collection)).primary_key;
    return filter_fields(policy.fields, row, primaryKey);
  }
}
