import {
  add_flow_run_step,
  create_flow_run,
  finish_flow_run,
  get_flow_run,
  get_flow_with_operations,
  set_flow_run_running,
  set_flow_run_waiting,
  touch_flow_run,
} from "./flow-store";
import {
  build_flow_context,
  sync_context_outputs,
} from "./flow-context";
import {
  FlowError,
  FlowRejectError,
  flow_error_message,
} from "./flow-errors";
import { run_operation } from "./operations";
import {
  cancel_flow_tasks,
  create_flow_wait_state,
  get_pending_wait_state,
  mark_wait_state_resumed,
} from "./flow-tasks";
import type {
  FlowOperationRecord,
  FlowPrincipal,
  FlowRecord,
  FlowRunResult,
  FlowRunStatus,
  FlowRunStepRecord,
  FlowTriggerPayload,
  FlowWithOperations,
} from "./flow-types";

const MAX_STEPS = 100;

export interface RunFlowOptions {
  flow: FlowRecord;
  trigger: FlowTriggerPayload;
  principal: FlowPrincipal;
  parent_run_id?: string | null;
  depth?: number;
  allow_inactive?: boolean;
  timeout_ms?: number;
}

function find_root(operations: FlowOperationRecord[], explicit: string | null): string | null {
  if (explicit) return explicit;
  const targeted = new Set(
    operations.flatMap((operation) =>
      [operation.resolve, operation.reject].filter((value): value is string => Boolean(value))
    )
  );
  return (
    operations.find((operation) => !targeted.has(operation.id))?.id ??
    operations[0]?.id ??
    null
  );
}

function timeout_from_env(): number {
  const parsed = Number(process.env.FLOW_RUN_TIMEOUT_MS);
  return Number.isFinite(parsed) && parsed >= 1_000 ? parsed : 30_000;
}

interface ExecuteGraphInput {
  runId: string;
  flow: FlowWithOperations;
  trigger: FlowTriggerPayload;
  principal: FlowPrincipal;
  parentRunId: string | null;
  depth: number;
  timeout: number;
  outputs: Record<string, unknown>;
  startOperation: string | null;
  startPath: FlowRunStepRecord["path"];
  sortStart: number;
  extraContext?: Record<string, unknown>;
  last?: unknown;
}

interface ExecuteGraphResult {
  status: FlowRunStatus;
  result: unknown;
  outputs: Record<string, unknown>;
  error: string | null;
  steps: FlowRunStepRecord[];
  waiting: boolean;
  startedAt: number;
}

async function execute_graph(input: ExecuteGraphInput): Promise<ExecuteGraphResult> {
  const startedAt = Date.now();
  const outputs = { ...input.outputs };
  const steps: FlowRunStepRecord[] = [];
  const context = build_flow_context({
    trigger: input.trigger,
    principal: input.principal,
    flow: input.flow,
    outputs,
  });
  if (Object.keys(outputs).length > 0) {
    for (const [key, value] of Object.entries(outputs)) {
      context[key] = value;
    }
    sync_context_outputs(context, outputs);
  }
  context.$last = input.last ?? input.trigger.payload ?? input.trigger.body ?? input.trigger ?? null;
  Object.assign(context, input.extraContext ?? {});

  let status: FlowRunStatus = "success";
  let errorMessage: string | null = null;
  let current = input.startOperation;
  let path: FlowRunStepRecord["path"] = input.startPath;
  let sort = input.sortStart;
  let executed = 0;
  let sawReject = false;
  let waiting = false;

  if (!current) {
    status = "error";
    errorMessage = "This flow has no operations to run.";
  }

  try {
    while (current && executed < MAX_STEPS) {
      if (Date.now() - startedAt > input.timeout) {
        status = "timeout";
        errorMessage = "The flow exceeded its time limit.";
        break;
      }
      const operation = input.flow.operations.find((entry) => entry.id === current);
      if (!operation) {
        status = "error";
        errorMessage = "The flow references an operation that no longer exists.";
        break;
      }

      const stepStarted = Date.now();
      let stepStatus: FlowRunStepRecord["status"] = "success";
      let stepOutput: unknown = null;
      let stepError: string | null = null;
      let next: "resolve" | "reject" = "resolve";
      let step_failed = false;
      let waitRequest: Awaited<ReturnType<typeof run_operation>>["wait"];

      try {
        const result = await run_operation(operation.type, operation.options, context, {
          flow: input.flow,
          operation,
          run_id: input.runId,
          depth: input.depth,
          parent_run_id: input.parentRunId,
          principal: input.principal,
        });
        stepOutput = result.output ?? null;
        waitRequest = result.wait;
        if (result.next === "reject") {
          next = "reject";
          stepStatus = "rejected";
          sawReject = true;
        }
        outputs[operation.key] = stepOutput;
        context[operation.key] = stepOutput;
        sync_context_outputs(context, outputs);
      } catch (error) {
        stepError = flow_error_message(error);
        stepOutput = {
          error: stepError,
          code: error instanceof FlowError ? error.code : undefined,
        };
        stepStatus = error instanceof FlowRejectError ? "rejected" : "error";
        sawReject = true;
        if (error instanceof FlowRejectError) {
          next = "reject";
        } else if (operation.reject) {
          next = "reject";
        } else {
          status = "error";
          errorMessage = `${operation.name}: ${stepError}`;
          step_failed = true;
        }
      }

      const stepFinished = Date.now();
      const step = await add_flow_run_step(input.runId, {
        operation_id: operation.id,
        key: operation.key,
        type: operation.type,
        path,
        status: stepStatus,
        started_at: stepStarted,
        finished_at: stepFinished,
        duration_ms: stepFinished - stepStarted,
        input: operation.options,
        output: stepOutput,
        error: stepError,
        sort,
      });
      steps.push(step);
      sort += 1;
      executed += 1;

      if (step_failed) break;

      if (waitRequest && stepStatus === "success") {
        await create_flow_wait_state({
          runId: input.runId,
          flowId: input.flow.id,
          operationId: operation.id,
          operationKey: operation.key,
          nextResolve: waitRequest.next_resolve ?? (next === "reject" ? null : operation.resolve),
          nextReject: waitRequest.next_reject ?? operation.reject,
          outputs,
          last: context.$last ?? null,
          trigger: input.trigger as Record<string, unknown>,
          path,
          resumeAt: waitRequest.resume_at ?? null,
        });
        status = "waiting";
        waiting = true;
        break;
      }

      const nextId = next === "reject" ? operation.reject : operation.resolve;
      if (!nextId) {
        if (next === "reject") {
          status = "rejected";
          if (!errorMessage) {
            errorMessage =
              stepError ??
              (stepStatus === "rejected"
                ? `${operation.name} rejected the flow.`
                : null);
          }
        }
        current = null;
        break;
      }
      path = next;
      current = nextId;
    }

    if (executed >= MAX_STEPS && current) {
      status = "error";
      errorMessage = "The flow exceeded the maximum number of steps.";
    }
    if (status === "success" && sawReject) status = "rejected";
  } catch (error) {
    status = "error";
    errorMessage = flow_error_message(error);
  }

  return {
    status,
    result: context.$last ?? null,
    outputs,
    error: errorMessage,
    steps,
    waiting,
    startedAt,
  };
}

/**
 * Execute one flow graph and persist a readable run log.
 *
 * Errors are recorded instead of thrown so callers (webhook, manual, scheduler)
 * can decide how to respond. Configuration errors before a run starts still
 * throw.
 */
export async function run_flow(options: RunFlowOptions): Promise<FlowRunResult> {
  const loaded = await get_flow_with_operations(options.flow.id);
  if (!loaded) throw new Error("Flow not found.");
  if (loaded.status !== "active" && !options.allow_inactive) {
    throw new Error(`The flow '${loaded.name}' is not active.`);
  }

  const depth = options.depth ?? 0;
  if (depth > 5) throw new Error("Flows can be nested at most five levels deep.");

  const timeout = options.timeout_ms ?? timeout_from_env();
  const runId = await create_flow_run({
    flow: loaded,
    trigger: options.trigger.type,
    principal: options.principal,
    payload: options.trigger,
    parent_run_id: options.parent_run_id ?? null,
  });

  const execution = await execute_graph({
    runId,
    flow: loaded,
    trigger: options.trigger,
    principal: options.principal,
    parentRunId: options.parent_run_id ?? null,
    depth,
    timeout,
    outputs: {},
    startOperation: find_root(loaded.operations, loaded.operation),
    startPath: "root",
    sortStart: 0,
  });

  const duration = execution.waiting ? 0 : Date.now() - execution.startedAt;
  const result: FlowRunResult = {
    run_id: runId,
    flow_id: loaded.id,
    status: execution.status,
    result: execution.result,
    outputs: execution.outputs,
    error: execution.error
      ? {
          message: execution.error,
          code: execution.status === "rejected" ? "FLOW_REJECT" : undefined,
        }
      : null,
    duration_ms: duration,
    steps: execution.steps,
  };

  if (execution.waiting) {
    await set_flow_run_waiting(runId);
    await touch_flow_run(runId);
    return result;
  }

  await finish_flow_run(runId, {
    status: execution.status,
    output: {
      result: result.result,
      outputs: execution.outputs,
      error: execution.error,
    },
    error: execution.error,
    duration_ms: duration,
  });
  await touch_flow_run(runId);
  return result;
}

export interface ResumeFlowOptions {
  runId: string;
  decision: "approved" | "rejected";
  comment?: string;
  actor?: { kind: string; id: number | null; name: string } | null;
  taskId?: string | null;
}

/**
 * Resume a waiting run. Approval tasks and timers both use this path.
 */
export async function resume_flow_run(
  options: ResumeFlowOptions
): Promise<FlowRunResult> {
  const run = await get_flow_run(options.runId);
  if (!run) throw new Error("Flow run not found.");
  const flow = await get_flow_with_operations(run.flow_id);
  if (!flow) throw new Error("Flow not found.");
  const wait = await get_pending_wait_state(options.runId);
  if (!wait) throw new Error("This run is not waiting for a decision.");
  if (wait.resume_at !== null && wait.resume_at > Math.floor(Date.now() / 1000)) {
    throw new Error("This run is not due yet.");
  }

  await mark_wait_state_resumed(wait.id);
  await cancel_flow_tasks(options.runId);

  const next =
    options.decision === "rejected" ? wait.next_reject : wait.next_resolve;
  const approval = {
    decision: options.decision,
    comment: options.comment ?? "",
    task_id: options.taskId ?? null,
    actor: options.actor ?? null,
  };

  if (!next) {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const status: FlowRunStatus =
      options.decision === "rejected" ? "rejected" : "success";
    const error =
      options.decision === "rejected"
        ? options.comment || "The approval was rejected."
        : null;
    await finish_flow_run(options.runId, {
      status,
      output: {
        result: wait.last,
        outputs: wait.outputs,
        approval,
        error,
      },
      error,
      duration_ms: Math.max(
        0,
        (nowSeconds - (run.started_at ?? nowSeconds)) * 1000
      ),
    });
    await touch_flow_run(options.runId);
    return {
      run_id: options.runId,
      flow_id: run.flow_id,
      status,
      result: wait.last,
      outputs: wait.outputs,
      error: error ? { message: error, code: "FLOW_REJECT" } : null,
      duration_ms: 0,
      steps: [],
    };
  }

  await set_flow_run_running(options.runId);
  const timeout = timeout_from_env();
  const execution = await execute_graph({
    runId: options.runId,
    flow,
    trigger: wait.trigger_payload as FlowTriggerPayload,
    principal: run.principal,
    parentRunId: run.parent_run_id,
    depth: 0,
    timeout,
    outputs: wait.outputs,
    startOperation: next,
    startPath: options.decision === "rejected" ? "reject" : "resolve",
    sortStart: 1000,
    last: approval,
    extraContext: {
      $approval: approval,
      $wait: approval,
    },
  });

  const result: FlowRunResult = {
    run_id: options.runId,
    flow_id: run.flow_id,
    status: execution.status,
    result: execution.result,
    outputs: execution.outputs,
    error: execution.error
      ? {
          message: execution.error,
          code: execution.status === "rejected" ? "FLOW_REJECT" : undefined,
        }
      : null,
    duration_ms: 0,
    steps: execution.steps,
  };

  if (execution.waiting) {
    await set_flow_run_waiting(options.runId);
    return result;
  }

  await finish_flow_run(options.runId, {
    status: execution.status,
    output: {
      result: result.result,
      outputs: execution.outputs,
      error: execution.error,
      approval,
    },
    error: execution.error,
    duration_ms: 0,
  });
  await touch_flow_run(options.runId);
  return result;
}

/** Resume overdue timer waits. Called by the flow cron/worker. */
export async function resume_due_waits(limit = 25): Promise<number> {
  const { due_wait_states } = await import("./flow-tasks");
  const waits = await due_wait_states(limit);
  let resumed = 0;
  for (const wait of waits) {
    try {
      await resume_flow_run({
        runId: wait.run_id,
        decision: "approved",
        comment: "Timer elapsed.",
      });
      resumed += 1;
    } catch {
      /* retry on the next tick */
    }
  }
  return resumed;
}
