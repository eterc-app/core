import { admin_login_path } from "@/engine/config";
import { Eterc } from "@/engine/controller";
import { csrf_check, csrf_token } from "@/engine/csrf";
import { get_context } from "@/engine/request-context";
import { EtHttpError } from "@/engine/signals";
import { redirect } from "@/engine/Url";
import { resolve_principal } from "@/modules/cms/cms-access";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import {
  decide_task,
  get_task_detail,
  list_tasks_for_principal,
  notifications_for_principal,
  read_all_notifications,
  read_notification,
} from "@/modules/flows/flow-approval";
import { add_comment, list_comments } from "@/modules/flows/flow-tasks";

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

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function assert_csrf(): void {
  if (!csrf_check(get_context().headers.get("x-et-csrf") ?? "")) {
    throw new EtHttpError(403, "The security token is missing or invalid.");
  }
}

function query_value(name: string): string {
  const value = get_context().query[name];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default class Tasks extends Eterc {
  private async principal(): Promise<CmsPrincipal> {
    try {
      const principal = await resolve_principal({ requireApiAccess: false });
      if (principal.kind !== "user") {
        throw new EtHttpError(403, "Sign in as a staff user to open tasks.");
      }
      return principal;
    } catch (error) {
      if (error instanceof EtHttpError && error.status === 401) {
        redirect(admin_login_path());
      }
      throw error;
    }
  }

  async index() {
    const principal = await this.principal();
    const requested = query_value("task");
    let selected: Awaited<ReturnType<typeof get_task_detail>> | null = null;
    if (requested) {
      try {
        selected = await get_task_detail(principal, requested);
      } catch {
        selected = null;
      }
    }
    return this.templates.view("tasks/index", {
      principal,
      csrf_token: csrf_token(),
      apiBase: "/api/xhr/tasks",
      csrfToken: csrf_token(),
      initialTasks: await list_tasks_for_principal(principal, "open"),
      initialNotifications: (
        await notifications_for_principal(principal)
      ).items,
      initialSelected: selected?.task ?? null,
      initialComments: selected?.comments ?? [],
      initialTab: query_value("tab") === "notifications" ? "notifications" : "tasks",
      selected_task_id: requested,
    });
  }

  async data_state() {
    assert_csrf();
    const principal = await this.principal();
    return {
      tasks: await list_tasks_for_principal(principal, "open"),
      notifications: await notifications_for_principal(principal),
    };
  }

  async data_task_detail() {
    assert_csrf();
    const principal = await this.principal();
    return await get_task_detail(principal, text(body().task_id));
  }

  async data_task_decide() {
    assert_csrf();
    const principal = await this.principal();
    const payload = body();
    return await decide_task({
      principal,
      taskId: text(payload.task_id),
      decision: text(payload.decision) === "rejected" ? "rejected" : "approved",
      comment: text(payload.comment),
    });
  }

  async data_notification_read() {
    assert_csrf();
    const principal = await this.principal();
    await read_notification(principal, text(body().id));
    return { ok: true };
  }

  async data_notifications_read_all() {
    assert_csrf();
    const principal = await this.principal();
    await read_all_notifications(principal);
    return { ok: true };
  }

  async data_comment_add() {
    assert_csrf();
    const principal = await this.principal();
    const payload = body();
    return await add_comment({
      taskId: text(payload.task_id) || null,
      collection: text(payload.collection) || null,
      recordKey: text(payload.record_key) || null,
      body: text(payload.body),
      visibility: text(payload.visibility) === "portal" ? "portal" : "internal",
      authorKind: "user",
      authorId: principal.user_id,
      authorName: principal.label,
    });
  }

  async data_comments() {
    assert_csrf();
    await this.principal();
    const payload = body();
    return await list_comments({
      taskId: text(payload.task_id) || null,
      collection: text(payload.collection) || null,
      recordKey: text(payload.record_key) || null,
      audience: "staff",
    });
  }
}
