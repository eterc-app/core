import { randomUUID } from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import { prepareQuery } from "@/engine/db/sql";
import { EtHttpError } from "@/engine/signals";
import { ensure_flow_schema } from "./flow-schema";
import type { FlowPrincipal } from "./flow-types";

type Row = Record<string, unknown>;

export type FlowTaskStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "completed";

export type FlowTaskDecision = "approved" | "rejected";

export interface FlowTask {
  id: string;
  run_id: string;
  flow_id: string;
  operation_id: string | null;
  task_key: string;
  title: string;
  description: string;
  collection: string | null;
  record_key: string | null;
  assignee_kind: string;
  assignee_id: number | null;
  assignee_role_id: number | null;
  status: FlowTaskStatus;
  decision: string | null;
  comment: string | null;
  due_at: number | null;
  reminder_at: number | null;
  reminder_sent_at: number | null;
  escalated_at: number | null;
  created_by: number | null;
  created_at: number;
  updated_at: number;
  completed_at: number | null;
}

export interface FlowNotification {
  id: string;
  recipient_kind: string;
  recipient_id: number | null;
  role_id: number | null;
  title: string;
  body: string;
  url: string | null;
  kind: string;
  read_at: number | null;
  created_at: number;
}

export interface FlowComment {
  id: string;
  collection: string | null;
  record_key: string | null;
  task_id: string | null;
  body: string;
  visibility: string;
  author_kind: string;
  author_id: number | null;
  author_name: string;
  created_at: number;
  updated_at: number;
}

export interface FlowWaitState {
  id: string;
  run_id: string;
  flow_id: string;
  operation_id: string | null;
  operation_key: string;
  next_resolve: string | null;
  next_reject: string | null;
  outputs: Record<string, unknown>;
  last: unknown;
  trigger_payload: Record<string, unknown>;
  path: string;
  resume_at: number | null;
  created_at: number;
  resumed_at: number | null;
}

function now(): number {
  return Math.floor(Date.now() / 1000);
}

function parse(value: unknown, fallback: unknown): unknown {
  if (typeof value !== "string" || value.trim() === "") return fallback;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return fallback;
  }
}

function object(value: unknown): Record<string, unknown> {
  const parsed = parse(value, {});
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

function number_or_null(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const prepared = prepareQuery(sql, params, activeDbAdapter.dialect);
  return activeDbAdapter.query<T>(prepared.sql, prepared.params as unknown[]);
}

async function run(sql: string, params: unknown[] = []): Promise<void> {
  const prepared = prepareQuery(sql, params, activeDbAdapter.dialect);
  await activeDbAdapter.execute(prepared.sql, prepared.params as unknown[]);
}

function task_from_row(row: Row): FlowTask {
  return {
    id: String(row.id),
    run_id: String(row.run_id),
    flow_id: String(row.flow_id),
    operation_id: row.operation_id ? String(row.operation_id) : null,
    task_key: String(row.task_key ?? ""),
    title: String(row.title ?? ""),
    description: String(row.description ?? ""),
    collection: row.collection ? String(row.collection) : null,
    record_key: row.record_key ? String(row.record_key) : null,
    assignee_kind: String(row.assignee_kind ?? "role"),
    assignee_id: number_or_null(row.assignee_id),
    assignee_role_id: number_or_null(row.assignee_role_id),
    status: String(row.status ?? "pending") as FlowTaskStatus,
    decision: row.decision ? String(row.decision) : null,
    comment: row.comment ? String(row.comment) : null,
    due_at: number_or_null(row.due_at),
    reminder_at: number_or_null(row.reminder_at),
    reminder_sent_at: number_or_null(row.reminder_sent_at),
    escalated_at: number_or_null(row.escalated_at),
    created_by: number_or_null(row.created_by),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
    completed_at: number_or_null(row.completed_at),
  };
}

function notification_from_row(row: Row): FlowNotification {
  return {
    id: String(row.id),
    recipient_kind: String(row.recipient_kind ?? "user"),
    recipient_id: number_or_null(row.recipient_id),
    role_id: number_or_null(row.role_id),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    url: row.url ? String(row.url) : null,
    kind: String(row.kind ?? "info"),
    read_at: number_or_null(row.read_at),
    created_at: Number(row.created_at ?? 0),
  };
}

function comment_from_row(row: Row): FlowComment {
  return {
    id: String(row.id),
    collection: row.collection ? String(row.collection) : null,
    record_key: row.record_key ? String(row.record_key) : null,
    task_id: row.task_id ? String(row.task_id) : null,
    body: String(row.body ?? ""),
    visibility: String(row.visibility ?? "internal"),
    author_kind: String(row.author_kind ?? "user"),
    author_id: number_or_null(row.author_id),
    author_name: String(row.author_name ?? ""),
    created_at: Number(row.created_at ?? 0),
    updated_at: Number(row.updated_at ?? 0),
  };
}

function wait_from_row(row: Row): FlowWaitState {
  return {
    id: String(row.id),
    run_id: String(row.run_id),
    flow_id: String(row.flow_id),
    operation_id: row.operation_id ? String(row.operation_id) : null,
    operation_key: String(row.operation_key ?? ""),
    next_resolve: row.next_resolve ? String(row.next_resolve) : null,
    next_reject: row.next_reject ? String(row.next_reject) : null,
    outputs: object(row.outputs),
    last: parse(row.last, null),
    trigger_payload: object(row.trigger_payload),
    path: String(row.path ?? "resolve"),
    resume_at: number_or_null(row.resume_at),
    created_at: Number(row.created_at ?? 0),
    resumed_at: number_or_null(row.resumed_at),
  };
}

export async function create_flow_wait_state(input: {
  runId: string;
  flowId: string;
  operationId: string | null;
  operationKey: string;
  nextResolve: string | null;
  nextReject: string | null;
  outputs: Record<string, unknown>;
  last: unknown;
  trigger: Record<string, unknown>;
  path: string;
  resumeAt: number | null;
}): Promise<FlowWaitState> {
  await ensure_flow_schema();
  const id = randomUUID();
  await run(
    `INSERT INTO cms_flow_wait_states
      (id, run_id, flow_id, operation_id, operation_key, next_resolve,
       next_reject, outputs, last, trigger_payload, path, resume_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.runId,
      input.flowId,
      input.operationId,
      input.operationKey,
      input.nextResolve,
      input.nextReject,
      JSON.stringify(input.outputs),
      JSON.stringify(input.last ?? null),
      JSON.stringify(input.trigger ?? {}),
      input.path,
      input.resumeAt,
      now(),
    ]
  );
  const loaded = await rows<Row>(
    `SELECT * FROM cms_flow_wait_states WHERE id = ? LIMIT 1`,
    [id]
  );
  return wait_from_row(loaded[0]!);
}

export async function get_pending_wait_state(
  runId: string
): Promise<FlowWaitState | null> {
  await ensure_flow_schema();
  const loaded = await rows<Row>(
    `SELECT * FROM cms_flow_wait_states
      WHERE run_id = ? AND resumed_at IS NULL
      ORDER BY created_at DESC LIMIT 1`,
    [runId]
  );
  return loaded[0] ? wait_from_row(loaded[0]) : null;
}

export async function mark_wait_state_resumed(id: string): Promise<void> {
  await run(
    `UPDATE cms_flow_wait_states SET resumed_at = ? WHERE id = ? AND resumed_at IS NULL`,
    [now(), id]
  );
}

export async function due_wait_states(
  limit = 50
): Promise<FlowWaitState[]> {
  await ensure_flow_schema();
  const loaded = await rows<Row>(
    `SELECT * FROM cms_flow_wait_states
      WHERE resumed_at IS NULL AND resume_at IS NOT NULL AND resume_at <= ?
      ORDER BY resume_at ASC LIMIT ?`,
    [now(), Math.max(1, Math.min(500, limit))]
  );
  return loaded.map(wait_from_row);
}

export async function create_flow_task(input: {
  runId: string;
  flowId: string;
  operationId: string | null;
  taskKey: string;
  title: string;
  description: string;
  collection: string | null;
  recordKey: string | null;
  assigneeKind: string;
  assigneeId: number | null;
  assigneeRoleId: number | null;
  dueAt: number | null;
  reminderAt: number | null;
  createdBy: number | null;
}): Promise<FlowTask> {
  await ensure_flow_schema();
  const id = randomUUID();
  await run(
    `INSERT INTO cms_flow_tasks
      (id, run_id, flow_id, operation_id, task_key, title, description,
       collection, record_key, assignee_kind, assignee_id, assignee_role_id,
       status, due_at, reminder_at, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`,
    [
      id,
      input.runId,
      input.flowId,
      input.operationId,
      input.taskKey,
      input.title,
      input.description,
      input.collection,
      input.recordKey,
      input.assigneeKind,
      input.assigneeId,
      input.assigneeRoleId,
      input.dueAt,
      input.reminderAt,
      input.createdBy,
      now(),
      now(),
    ]
  );
  await create_notification({
    recipientKind:
      input.assigneeKind === "role"
        ? "role"
        : input.assigneeKind === "portal"
          ? "portal"
          : "user",
    recipientId:
      input.assigneeKind === "role" ? null : input.assigneeId,
    roleId: input.assigneeKind === "role" ? input.assigneeRoleId : null,
    title: input.title,
    body: input.description,
    url: `/tasks?task=${id}`,
    kind: "task",
    actorKind: "system",
    actorId: input.createdBy,
  });
  const loaded = await rows<Row>(
    `SELECT * FROM cms_flow_tasks WHERE id = ? LIMIT 1`,
    [id]
  );
  return task_from_row(loaded[0]!);
}

export async function get_flow_task(id: string): Promise<FlowTask> {
  await ensure_flow_schema();
  const loaded = await rows<Row>(
    `SELECT * FROM cms_flow_tasks WHERE id = ? LIMIT 1`,
    [id]
  );
  if (!loaded[0]) throw new EtHttpError(404, "Task not found.");
  return task_from_row(loaded[0]);
}

export async function list_flow_tasks(input: {
  status?: FlowTaskStatus | "open" | "all";
  runId?: string;
  principal?: FlowPrincipal;
  limit?: number;
} = {}): Promise<FlowTask[]> {
  await ensure_flow_schema();
  const filters: string[] = [];
  const params: unknown[] = [];
  if (input.runId) {
    filters.push("run_id = ?");
    params.push(input.runId);
  }
  const status = input.status ?? "pending";
  if (status === "open") {
    filters.push("status IN ('pending', 'approved', 'rejected')");
  } else if (status !== "all") {
    filters.push("status = ?");
    params.push(status);
  }
  if (input.principal) {
    const principal = input.principal;
    if (principal.kind === "user" && principal.admin) {
      /* admins see everything */
    } else if (principal.kind === "user" && principal.user_id !== null) {
      filters.push(
        `(assignee_kind = 'user' AND assignee_id = ?) OR (assignee_kind = 'role' AND assignee_role_id = ?)`
      );
      params.push(principal.user_id, principal.role_id ?? 0);
    } else {
      filters.push("1 = 0");
    }
  }
  const limit = Math.max(1, Math.min(500, input.limit ?? 100));
  const loaded = await rows<Row>(
    `SELECT * FROM cms_flow_tasks
      ${filters.length ? `WHERE ${filters.join(" AND ")}` : ""}
      ORDER BY created_at DESC LIMIT ?`,
    [...params, limit]
  );
  return loaded.map(task_from_row);
}

export async function list_open_tasks_for_run(runId: string): Promise<FlowTask[]> {
  await ensure_flow_schema();
  const loaded = await rows<Row>(
    `SELECT * FROM cms_flow_tasks WHERE run_id = ? AND status = 'pending' ORDER BY created_at ASC`,
    [runId]
  );
  return loaded.map(task_from_row);
}

export async function resolve_flow_task(input: {
  taskId: string;
  decision: FlowTaskDecision;
  comment?: string;
}): Promise<FlowTask> {
  await ensure_flow_schema();
  const task = await get_flow_task(input.taskId);
  if (task.status !== "pending") {
    throw new EtHttpError(409, "This task has already been decided.");
  }
  await run(
    `UPDATE cms_flow_tasks
        SET status = ?, decision = ?, comment = ?, completed_at = ?, updated_at = ?
      WHERE id = ?`,
    [input.decision, input.decision, input.comment ?? null, now(), now(), task.id]
  );
  await run(
    `UPDATE cms_flow_tasks
        SET status = 'cancelled', updated_at = ?
      WHERE run_id = ? AND id <> ? AND status = 'pending'`,
    [now(), task.run_id, task.id]
  );
  return await get_flow_task(task.id);
}

export async function cancel_flow_tasks(runId: string): Promise<void> {
  await run(
    `UPDATE cms_flow_tasks SET status = 'cancelled', updated_at = ?
      WHERE run_id = ? AND status = 'pending'`,
    [now(), runId]
  );
}

export async function create_notification(input: {
  recipientKind: "user" | "portal" | "role";
  recipientId?: number | null;
  roleId?: number | null;
  title: string;
  body?: string;
  url?: string | null;
  kind?: string;
  actorKind?: string | null;
  actorId?: number | null;
}): Promise<void> {
  await ensure_flow_schema();
  await run(
    `INSERT INTO cms_notifications
      (id, recipient_kind, recipient_id, role_id, title, body, url, kind,
       actor_kind, actor_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      randomUUID(),
      input.recipientKind,
      input.recipientId ?? null,
      input.roleId ?? null,
      input.title,
      input.body ?? "",
      input.url ?? null,
      input.kind ?? "info",
      input.actorKind ?? null,
      input.actorId ?? null,
      now(),
    ]
  );
}

function notification_scope(principal: FlowPrincipal): {
  sql: string;
  params: unknown[];
} {
  if (principal.kind === "user" && principal.admin) {
    return { sql: "1 = 1", params: [] };
  }
  if (principal.kind === "user" && principal.user_id !== null) {
    return {
      sql: `((recipient_kind = 'user' AND recipient_id = ?) OR (recipient_kind = 'role' AND role_id = ?))`,
      params: [principal.user_id, principal.role_id ?? 0],
    };
  }
  return { sql: "1 = 0", params: [] };
}

export function portal_notification_scope(portalUserId: number): {
  sql: string;
  params: unknown[];
} {
  return {
    sql: `(recipient_kind = 'portal' AND recipient_id = ?)`,
    params: [portalUserId],
  };
}

export async function list_notifications(input: {
  principal?: FlowPrincipal;
  portalUserId?: number;
  unreadOnly?: boolean;
  limit?: number;
} = {}): Promise<FlowNotification[]> {
  await ensure_flow_schema();
  const scope = input.portalUserId
    ? portal_notification_scope(input.portalUserId)
    : input.principal
      ? notification_scope(input.principal)
      : { sql: "1 = 1", params: [] as unknown[] };
  const filters = [scope.sql];
  const params = [...scope.params];
  if (input.unreadOnly) filters.push("read_at IS NULL");
  const loaded = await rows<Row>(
    `SELECT * FROM cms_notifications
      WHERE ${filters.join(" AND ")}
      ORDER BY created_at DESC LIMIT ?`,
    [...params, Math.max(1, Math.min(200, input.limit ?? 50))]
  );
  return loaded.map(notification_from_row);
}

export async function unread_notification_count(input: {
  principal?: FlowPrincipal;
  portalUserId?: number;
}): Promise<number> {
  await ensure_flow_schema();
  const scope = input.portalUserId
    ? portal_notification_scope(input.portalUserId)
    : input.principal
      ? notification_scope(input.principal)
      : { sql: "1 = 1", params: [] as unknown[] };
  const loaded = await rows<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM cms_notifications
      WHERE ${scope.sql} AND read_at IS NULL`,
    scope.params
  );
  return Number(loaded[0]?.count ?? 0);
}

export async function mark_notification_read(input: {
  id: string;
  principal?: FlowPrincipal;
  portalUserId?: number;
}): Promise<void> {
  await ensure_flow_schema();
  const scope = input.portalUserId
    ? portal_notification_scope(input.portalUserId)
    : input.principal
      ? notification_scope(input.principal)
      : { sql: "1 = 1", params: [] as unknown[] };
  await run(
    `UPDATE cms_notifications SET read_at = ?
      WHERE id = ? AND ${scope.sql}`,
    [now(), input.id, ...scope.params]
  );
}

export async function mark_all_notifications_read(input: {
  principal?: FlowPrincipal;
  portalUserId?: number;
}): Promise<void> {
  await ensure_flow_schema();
  const scope = input.portalUserId
    ? portal_notification_scope(input.portalUserId)
    : input.principal
      ? notification_scope(input.principal)
      : { sql: "1 = 1", params: [] as unknown[] };
  await run(
    `UPDATE cms_notifications SET read_at = ?
      WHERE read_at IS NULL AND ${scope.sql}`,
    [now(), ...scope.params]
  );
}

export async function add_comment(input: {
  collection?: string | null;
  recordKey?: string | number | null;
  taskId?: string | null;
  body: string;
  visibility?: "internal" | "portal";
  authorKind: string;
  authorId: number | null;
  authorName: string;
}): Promise<FlowComment> {
  await ensure_flow_schema();
  const body = input.body.trim();
  if (!body) throw new EtHttpError(400, "Write a comment first.");
  if (body.length > 8000) {
    throw new EtHttpError(400, "The comment is too long.");
  }
  const id = randomUUID();
  await run(
    `INSERT INTO cms_comments
      (id, collection, record_key, task_id, body, visibility, author_kind,
       author_id, author_name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.collection ?? null,
      input.recordKey === null || input.recordKey === undefined
        ? null
        : String(input.recordKey),
      input.taskId ?? null,
      body,
      input.visibility ?? "internal",
      input.authorKind,
      input.authorId,
      input.authorName,
      now(),
      now(),
    ]
  );
  const loaded = await rows<Row>(`SELECT * FROM cms_comments WHERE id = ?`, [id]);
  return comment_from_row(loaded[0]!);
}

export async function list_comments(input: {
  collection?: string | null;
  recordKey?: string | number | null;
  taskId?: string | null;
  audience?: "staff" | "portal";
  limit?: number;
}): Promise<FlowComment[]> {
  await ensure_flow_schema();
  const filters: string[] = [];
  const params: unknown[] = [];
  if (input.taskId) {
    filters.push("task_id = ?");
    params.push(input.taskId);
  } else if (input.collection && input.recordKey !== undefined && input.recordKey !== null) {
    filters.push("collection = ? AND record_key = ?");
    params.push(input.collection, String(input.recordKey));
  } else {
    return [];
  }
  if (input.audience === "portal") filters.push("visibility = 'portal'");
  const loaded = await rows<Row>(
    `SELECT * FROM cms_comments
      WHERE ${filters.join(" AND ")}
      ORDER BY created_at ASC LIMIT ?`,
    [...params, Math.max(1, Math.min(500, input.limit ?? 200))]
  );
  return loaded.map(comment_from_row);
}
