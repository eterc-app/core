import { NextRequest } from "next/server";
import { build_request } from "@/engine/dispatch";
import { run_with_context } from "@/engine/request-context";
import { csrf_check } from "@/engine/csrf";
import { EtHttpError } from "@/engine/signals";
import { activeAiProvider } from "@/engine/active/ai-provider";
import { require_human_user, authorize } from "@/modules/cms/cms-access";
import {
  assert_app_access,
  get_app_by_slug,
  get_app_page,
  page_allowed_by_grant,
} from "@/modules/cms/cms-apps";
import {
  create_record,
  get_record,
  list_records,
  update_record,
} from "@/modules/cms/cms-store";
import { run_with_write_trust } from "@/modules/cms/cms-managed";
import { write_audit_event } from "@/modules/cms/cms-audit-event";

function estimate_tokens(value: unknown): number {
  return Math.max(1, Math.ceil(String(value ?? "").length / 4));
}

function sse(payload: unknown): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const http = await build_request({
    segments: ["app_runtime", "stream"],
    json: body,
    isAjax: true,
    canSetCookies: false,
    method: "POST",
  });

  return await run_with_context(http, () => {
    const token = http.headers.get("x-et-csrf") ?? "";
    if (!csrf_check(token)) {
      return Response.json(
        { status: "error", message: "The security token is missing or invalid." },
        { status: 403 }
      );
    }
    const threadId = String(body.thread_id ?? "").trim();
    const content = String(body.content ?? "").trim();
    const pageSlug = String(body.page ?? "").trim();
    if (!threadId || !content) {
      return Response.json(
        { status: "error", message: "A thread and message are required." },
        { status: 400 }
      );
    }
    if (!activeAiProvider.isConfigured()) {
      return Response.json(
        { status: "error", message: "No AI provider is configured." },
        { status: 400 }
      );
    }

    return (async () => {
      const principal = await require_human_user({ requireAppAccess: true });
      const app = await get_app_by_slug(slug);
      const grant = await assert_app_access(app, principal);
      if (pageSlug) {
        const page = await get_app_page(app.id, pageSlug);
        if (!page_allowed_by_grant(page.id, grant)) {
          throw new EtHttpError(403, "You do not have access to this page.");
        }
      }
      await authorize(principal, "ai_threads", "read");
      await authorize(principal, "ai_messages", "create");
      await authorize(principal, "ai_runs", "create");
      const thread = await get_record("ai_threads", threadId);
      if (String(thread.status ?? "active") === "archived") {
        throw new EtHttpError(409, "This thread is archived.");
      }
      const agent = thread.agent_id
        ? await get_record("ai_agents", thread.agent_id as string | number)
        : null;
      const history = await list_records("ai_messages", {
        filter: { thread_id: { _eq: threadId } },
        limit: 50,
        page: 1,
        sort: "id",
        direction: "asc",
      });
      const prompt = history.rows
        .filter((row) => String(row.role) !== "system")
        .map((row) => `${String(row.role)}: ${String(row.content ?? "")}`)
        .concat(`user: ${content}`)
        .join("\n");
      const started = Date.now();
      let runId = "";
      await run_with_write_trust(
        { kind: "capability", capability: "ai.chat.send" },
        async () => {
          await create_record("ai_messages", {
            thread_id: threadId,
            role: "user",
            content,
            model: "",
            run_id: null,
          }, principal.user_id);
          const run = await create_record("ai_runs", {
            thread_id: threadId,
            agent_id: thread.agent_id ? String(thread.agent_id) : null,
            provider: activeAiProvider.id,
            model: String(agent?.model ?? ""),
            status: "running",
            latency_ms: 0,
          }, principal.user_id);
          runId = String(run.id);
        }
      );

      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const send = (payload: unknown) =>
            controller.enqueue(encoder.encode(sse(payload)));
          let text = "";
          let model = String(agent?.model ?? "");
          try {
            send({ run_id: runId, status: "started" });
            const streamFn = activeAiProvider.streamText?.bind(activeAiProvider);
            if (streamFn) {
              const result = await streamFn(
                {
                  prompt,
                  system: String(agent?.system_prompt ?? ""),
                },
                (delta) => {
                  text += delta;
                  send({ delta });
                }
              );
              text = result.text;
              model = result.model;
            } else {
              const result = await activeAiProvider.generateText({
                prompt,
                system: String(agent?.system_prompt ?? ""),
              });
              text = result.text;
              model = result.model;
              send({ delta: text });
            }
            let messageId = "";
            await run_with_write_trust(
              { kind: "capability", capability: "ai.chat.send" },
              async () => {
                const reply = await create_record("ai_messages", {
                  thread_id: threadId,
                  role: "assistant",
                  content: text,
                  model,
                  run_id: runId,
                  citations: "[]",
                  tool_calls: "[]",
                }, principal.user_id);
                messageId = String(reply.id);
                await update_record("ai_runs", runId, {
                  status: "success",
                  model,
                  latency_ms: Date.now() - started,
                  prompt_tokens: estimate_tokens(prompt),
                  completion_tokens: estimate_tokens(text),
                }, principal.user_id);
              }
            );
            send({ done: true, message_id: messageId, model });
            await write_audit_event({
              actorKind: principal.kind,
              actorId: principal.user_id,
              action: "capability.run",
              subject: "ai.chat.send",
              detail: JSON.stringify({
                app: app.slug,
                thread_id: threadId,
                run_id: runId,
                streamed: true,
              }),
            }).catch(() => undefined);
          } catch (error) {
            const message =
              error instanceof Error ? error.message : "The stream failed.";
            send({ error: message });
            await Promise.resolve(
              run_with_write_trust(
                { kind: "capability", capability: "ai.chat.send" },
                async () => {
                  await update_record("ai_runs", runId, {
                    status: "error",
                    latency_ms: Date.now() - started,
                  }, principal.user_id).catch(() => undefined);
                }
              )
            ).catch(() => undefined);
          } finally {
            controller.close();
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    })();
  });
}
