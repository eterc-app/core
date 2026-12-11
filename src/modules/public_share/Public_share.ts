import crypto from "node:crypto";
import { Eterc } from "@/engine/controller";
import { get_context } from "@/engine/request-context";
import { EtHttpError, EtRedirectSignal } from "@/engine/signals";
import {
  assert_app_share_rate_limit,
  get_app_share_session,
  record_app_share_view,
  resolve_app_share,
  share_allows_identity,
  type CmsAppPage,
} from "@/modules/cms/cms-apps";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import { write_audit_event } from "@/modules/cms/cms-audit-event";
import { create_binding_scope } from "@/modules/app_runtime/bindings";
import { run_app_logic_definitions } from "@/modules/cms/cms-app-logic";
import { load_public_page_data } from "@/modules/app_runtime/page-data";
import { normalize_widgets } from "@/modules/app_runtime/widgets";
import { APP_SHARE_SSO_COOKIE } from "./share-sso";

function query_value(name: string): string {
  const value = get_context().query[name];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function client_ip(): string {
  const context = get_context();
  return (
    context.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    context.headers.get("x-real-ip") ||
    ""
  );
}

function token_subject(token: string): string {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex")
    .slice(0, 24);
}

function public_principal(): CmsPrincipal {
  return {
    kind: "api_key",
    user_id: 0,
    portal_user_id: null,
    user_email: "",
    user_username: "public-share",
    api_key_id: null,
    label: "Public share",
    role: {
      id: 0,
      user_level_id: 0,
      name: "Public share",
      slug: "public-share",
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

function sanitize_widgets(value: unknown): unknown[] {
  const widgets = normalize_widgets(value);
  return widgets.map((widget) => {
    const props = { ...widget.props };
    if (widget.type === "button" || widget.type === "card") {
      props.href = "";
    }
    if (
      (widget.type === "grid" ||
        widget.type === "overlay" ||
        widget.type === "container") &&
      Array.isArray(props.widgets)
    ) {
      props.widgets = sanitize_widgets(props.widgets);
    }
    return {
      ...widget,
      props,
      roles: [],
      events: {},
      visibility: null,
    };
  });
}

export default class Public_share extends Eterc {
  async show() {
    const token = query_value("token");
    const ip = client_ip();
    const userAgent = get_context().headers.get("user-agent") ?? "";
    let resolved: Awaited<ReturnType<typeof resolve_app_share>>;
    try {
      resolved = await resolve_app_share(token);
    } catch (error) {
      await write_audit_event({
        actorKind: "public",
        action: "app_share.denied",
        subject: token_subject(token),
        detail: error instanceof Error ? error.message : "Share denied",
        ip,
      });
      throw error;
    }

    const share = resolved.share;
    try {
      await assert_app_share_rate_limit(share.id, ip);
    } catch (error) {
      await record_app_share_view({
        share,
        status: "rate_limited",
        ip,
        userAgent,
      });
      await write_audit_event({
        actorKind: "public",
        action: "app_share.rate_limited",
        subject: share.id,
        detail: share.page_slug,
        ip,
      });
      throw error;
    }

    let subject = "";
    let identityLabel = "";
    const needs_sso =
      share.access_mode === "sso" ||
      share.sso_groups.length > 0 ||
      share.sso_domains.length > 0;
    if (needs_sso) {
      const sessionId = get_context().cookies[APP_SHARE_SSO_COOKIE] ?? "";
      const session = sessionId ? await get_app_share_session(sessionId) : null;
      if (!session || session.share_id !== share.id) {
        await record_app_share_view({
          share,
          status: "sso_required",
          ip,
          userAgent,
        });
        await write_audit_event({
          actorKind: "public",
          action: "app_share.sso_required",
          subject: share.id,
          detail: share.page_slug,
          ip,
        });
        throw new EtRedirectSignal(
          `/api/auth/sso/start?share=${encodeURIComponent(token)}&return=${encodeURIComponent(
            `/share/${token}`
          )}`
        );
      }
      const allowed = share_allows_identity(share, {
        email: session.email,
        groups: session.groups,
      });
      if (!allowed.ok) {
        await record_app_share_view({
          share,
          status: "sso_denied",
          ip,
          userAgent,
          subject: session.email || session.subject,
        });
        await write_audit_event({
          actorKind: "public",
          action: "app_share.sso_denied",
          subject: share.id,
          detail: allowed.reason,
          ip,
        });
        throw new EtHttpError(403, allowed.reason);
      }
      subject = session.email || session.subject;
      identityLabel = session.email || session.name || session.subject;
    }

    await record_app_share_view({
      share,
      status: "ok",
      ip,
      userAgent,
      subject,
    });
    await write_audit_event({
      actorKind: "public",
      action: "app_share.view",
      subject: share.id,
      detail: share.page_slug,
      ip,
    });

    const page: CmsAppPage = {
      ...resolved.page,
      settings: {
        ...resolved.page.settings,
        actions: [],
        widgets: sanitize_widgets(resolved.page.settings.widgets),
      },
    };
    const pages = [page];
    const principal = public_principal();
    const data = await load_public_page_data({
      page,
      query: get_context().query,
      publicFields: share.public_fields,
      pages,
    });
    data.token = token;
    data.share_access_mode = share.access_mode;
    data.share_identity = identityLabel;
    const baseScope = create_binding_scope({
      principal,
      app: resolved.app,
      page,
      params: get_context().query,
      data,
    });
    const logic = await run_app_logic_definitions({
      appId: resolved.app.id,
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
      app: resolved.app,
      page,
      params: get_context().query,
      data,
      logic,
    });
    return this.templates.view("public_share/show", {
      token,
      app: resolved.app,
      page,
      data,
      principal,
    });
  }
}
