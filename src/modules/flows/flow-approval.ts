import { activeDbAdapter } from "@/engine/active/db-adapter";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import type { CmsPrincipal } from "@/modules/cms/cms-types";
import {
  add_comment,
  create_notification,
  get_flow_task,
  list_comments,
  list_flow_tasks,
  list_notifications,
  mark_all_notifications_read,
  mark_notification_read,
  resolve_flow_task,
  unread_notification_count,
  type FlowNotification,
  type FlowTask,
} from "./flow-tasks";
import { resume_flow_run } from "./flow-runner";
import type { FlowPrincipal } from "./flow-types";

type Row = Record<string, unknown>;

function now(): number {
  return Math.floor(Date.now() / 1000);
}

async function query_rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const prepared = prepareQuery(sql, params, activeDbAdapter.dialect);
  return activeDbAdapter.query<T>(prepared.sql, prepared.params as unknown[]);
}

async function execute(sql: string, params: unknown[] = []): Promise<void> {
  const prepared = prepareQuery(sql, params, activeDbAdapter.dialect);
  await activeDbAdapter.execute(prepared.sql, prepared.params as unknown[]);
}

function flow_principal(principal: CmsPrincipal): FlowPrincipal {
  return {
    kind: principal.kind === "portal" ? "user" : principal.kind,
    user_id: principal.user_id,
    role_id: principal.role.id,
    role_name: principal.role.name,
    admin: principal.role.admin_access,
    email: principal.user_email,
  };
}

export function task_is_visible(task: FlowTask, principal: CmsPrincipal): boolean {
  if (principal.role.admin_access) return true;
  if (task.assignee_kind === "user") {
    return principal.user_id !== null && task.assignee_id === principal.user_id;
  }
  if (task.assignee_kind === "role") {
    return task.assignee_role_id === principal.role.id;
  }
  if (task.assignee_kind === "portal") {
    return (
      principal.kind === "portal" &&
      principal.portal_user_id !== undefined &&
      principal.portal_user_id === task.assignee_id
    );
  }
  return false;
}

export async function list_tasks_for_principal(
  principal: CmsPrincipal,
  status: "pending" | "open" | "all" = "pending"
): Promise<FlowTask[]> {
  const tasks = await list_flow_tasks({
    status,
    principal: flow_principal(principal),
    limit: 200,
  });
  return tasks.filter((task) => task_is_visible(task, principal));
}

export async function get_task_detail(
  principal: CmsPrincipal,
  taskId: string
): Promise<{
  task: FlowTask;
  comments: Awaited<ReturnType<typeof list_comments>>;
}> {
  const task = await get_flow_task(taskId);
  if (!task_is_visible(task, principal)) {
    throw new EtHttpError(403, "This task is assigned to someone else.");
  }
  return {
    task,
    comments: await list_comments({ taskId: task.id, limit: 200 }),
  };
}

export async function decide_task(input: {
  principal: CmsPrincipal;
  taskId: string;
  decision: "approved" | "rejected";
  comment?: string;
}): Promise<{
  task: FlowTask;
  run_status: string;
  run_error: string | null;
}> {
  const task = await get_flow_task(input.taskId);
  if (!task_is_visible(task, input.principal)) {
    throw new EtHttpError(403, "This task is assigned to someone else.");
  }
  if (task.status !== "pending") {
    throw new EtHttpError(409, "This task has already been decided.");
  }
  const comment = input.comment?.trim() ?? "";
  if (comment) {
    await add_comment({
      taskId: task.id,
      body: comment,
      visibility: "internal",
      authorKind: input.principal.kind,
      authorId:
        input.principal.kind === "portal"
          ? input.principal.portal_user_id ?? null
          : input.principal.user_id,
      authorName: input.principal.label,
    });
  }
  const resolved = await resolve_flow_task({
    taskId: task.id,
    decision: input.decision,
    comment,
  });
  const actor = {
    kind: input.principal.kind,
    id:
      input.principal.kind === "portal"
        ? input.principal.portal_user_id ?? null
        : input.principal.user_id,
    name: input.principal.label,
  };
  let runStatus = "unknown";
  let runError: string | null = null;
  try {
    const run = await resume_flow_run({
      runId: task.run_id,
      decision: input.decision,
      comment,
      actor,
      taskId: task.id,
    });
    runStatus = run.status;
    runError = run.error?.message ?? null;
  } catch (error) {
    runStatus = "error";
    runError = error instanceof Error ? error.message : String(error);
  }

  if (task.created_by) {
    await create_notification({
      recipientKind: "user",
      recipientId: task.created_by,
      title: `Task ${input.decision}: ${task.title}`,
      body: comment || `The task was ${input.decision}.`,
      url: task.record_key && task.collection
        ? `/admin/content?collection=${encodeURIComponent(task.collection)}&record=${encodeURIComponent(task.record_key)}`
        : "/tasks",
      kind: input.decision === "approved" ? "success" : "warning",
      actorKind: input.principal.kind,
      actorId: actor.id,
    });
  }

  return { task: resolved, run_status: runStatus, run_error: runError };
}

export async function notifications_for_principal(
  principal: CmsPrincipal,
  options: { unreadOnly?: boolean; limit?: number } = {}
): Promise<{ items: FlowNotification[]; unread: number }> {
  const portalUserId =
    principal.kind === "portal" ? principal.portal_user_id ?? undefined : undefined;
  return {
    items: await list_notifications({
      principal: portalUserId ? undefined : flow_principal(principal),
      portalUserId,
      unreadOnly: options.unreadOnly,
      limit: options.limit,
    }),
    unread: await unread_notification_count({
      principal: portalUserId ? undefined : flow_principal(principal),
      portalUserId,
    }),
  };
}

export async function read_notification(
  principal: CmsPrincipal,
  id: string
): Promise<void> {
  await mark_notification_read({
    id,
    principal:
      principal.kind === "portal" ? undefined : flow_principal(principal),
    portalUserId:
      principal.kind === "portal" ? principal.portal_user_id ?? undefined : undefined,
  });
}

export async function read_all_notifications(
  principal: CmsPrincipal
): Promise<void> {
  await mark_all_notifications_read({
    principal:
      principal.kind === "portal" ? undefined : flow_principal(principal),
    portalUserId:
      principal.kind === "portal" ? principal.portal_user_id ?? undefined : undefined,
  });
}

/** Send due reminders and flag overdue tasks. Safe to call from cron. */
export async function process_task_reminders(): Promise<{
  reminders: number;
  overdue: number;
}> {
  const at = now();
  const due = await query_rows<Row>(
    `SELECT * FROM cms_flow_tasks
      WHERE status = 'pending' AND reminder_at IS NOT NULL
        AND reminder_at <= ? AND reminder_sent_at IS NULL
      ORDER BY reminder_at ASC LIMIT 100`,
    [at]
  );
  for (const row of due) {
    const task = row;
    const kindValue = String(task.assignee_kind ?? "role");
    const recipientKind: "role" | "user" | "portal" =
      kindValue === "user" || kindValue === "portal" ? kindValue : "role";
    await create_notification({
      recipientKind,
      recipientId:
        String(task.assignee_kind) === "role"
          ? null
          : Number(task.assignee_id ?? 0) || null,
      roleId:
        String(task.assignee_kind) === "role"
          ? Number(task.assignee_role_id ?? 0) || null
          : null,
      title: `Reminder: ${String(task.title ?? "Task")}`,
      body: String(task.description ?? ""),
      url: `/tasks?task=${String(task.id)}`,
      kind: "warning",
    });
    await execute(
      `UPDATE cms_flow_tasks SET reminder_sent_at = ?, updated_at = ? WHERE id = ?`,
      [at, at, String(task.id)]
    );
  }

  const overdue = await query_rows<Row>(
    `SELECT * FROM cms_flow_tasks
      WHERE status = 'pending' AND due_at IS NOT NULL AND due_at <= ?
        AND escalated_at IS NULL
      ORDER BY due_at ASC LIMIT 100`,
    [at]
  );
  for (const row of overdue) {
    await create_notification({
      recipientKind: "role",
      recipientId: null,
      roleId: 1,
      title: `Overdue task: ${String(row.title ?? "Task")}`,
      body: String(row.description ?? ""),
      url: `/tasks?task=${String(row.id)}`,
      kind: "danger",
    });
    await execute(
      `UPDATE cms_flow_tasks SET escalated_at = ?, updated_at = ? WHERE id = ?`,
      [at, at, String(row.id)]
    );
  }

  return { reminders: due.length, overdue: overdue.length };
}
