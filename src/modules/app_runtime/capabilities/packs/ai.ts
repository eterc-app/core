import { z } from "zod";
import { EtHttpError } from "@/engine/signals";
import { activeAiProvider } from "@/engine/active/ai-provider";
import { authorize } from "@/modules/cms/cms-access";
import {
  create_record,
  get_record,
  list_records,
  update_record,
} from "@/modules/cms/cms-store";
import { registerCapability } from "../registry";

function estimate_tokens(value: unknown): number {
  return Math.max(1, Math.ceil(String(value ?? "").length / 4));
}

function parse_json_array(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((entry) => String(entry));
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map((entry) => String(entry));
    } catch {
      return [];
    }
  }
  return [];
}

function safe_tool(name: string, input: Record<string, unknown>): unknown {
  if (name === "current_time") {
    return { now: new Date().toISOString() };
  }
  if (name === "calculator") {
    const a = Number(input.a ?? input.left ?? 0);
    const b = Number(input.b ?? input.right ?? 0);
    const op = String(input.op ?? input.operator ?? "+");
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      throw new EtHttpError(400, "Calculator operands must be numbers.");
    }
    if (op === "+") return { result: a + b };
    if (op === "-") return { result: a - b };
    if (op === "*") return { result: a * b };
    if (op === "/") {
      if (b === 0) throw new EtHttpError(400, "Cannot divide by zero.");
      return { result: a / b };
    }
    throw new EtHttpError(400, "Calculator supports +, -, * and /.");
  }
  throw new EtHttpError(400, `Tool '${name}' is not available.`);
}

const identifier = z.union([z.string().min(1), z.number()]);

const thread_create_input = z.object({
  agent_id: identifier.nullish(),
  title: z.string().optional(),
});

registerCapability({
  id: "ai.thread.create",
  title: "Create a chat thread",
  description: "Create a thread owned by the signed-in user.",
  pack: "ai",
  input: thread_create_input,
  output: z.record(z.string(), z.unknown()),
  collections: ["ai_threads"],
  writes: true,
  transaction: false,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "ai_threads", "create");
    return await create_record(
      "ai_threads",
      {
        agent_id: input.agent_id ? String(input.agent_id) : null,
        owner_id: ctx.principal.user_id,
        title: input.title?.trim() || "New chat",
        status: "active",
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
  },
});

const thread_rename_input = z.object({
  thread_id: identifier,
  title: z.string().min(1),
});

registerCapability({
  id: "ai.thread.rename",
  title: "Rename a chat thread",
  pack: "ai",
  input: thread_rename_input,
  output: z.record(z.string(), z.unknown()),
  collections: ["ai_threads"],
  writes: true,
  transaction: false,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "ai_threads", "update");
    return await update_record(
      "ai_threads",
      input.thread_id,
      { title: input.title.trim() },
      ctx.principal.user_id,
      { client: ctx.client }
    );
  },
});

const thread_archive_input = z.object({
  thread_id: identifier,
});

registerCapability({
  id: "ai.thread.archive",
  title: "Archive a chat thread",
  pack: "ai",
  input: thread_archive_input,
  output: z.record(z.string(), z.unknown()),
  collections: ["ai_threads"],
  writes: true,
  transaction: false,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "ai_threads", "update");
    return await update_record(
      "ai_threads",
      input.thread_id,
      { status: "archived" },
      ctx.principal.user_id,
      { client: ctx.client }
    );
  },
});

const chat_send_input = z.object({
  thread_id: identifier,
  content: z.string().min(1),
});

const chat_send_output = z.object({
  thread_id: z.string(),
  reply: z.string(),
  run_id: z.string(),
  model: z.string(),
});

registerCapability({
  id: "ai.chat.send",
  title: "Send a chat message",
  description:
    "Persist the user message, call the configured provider and persist the reply.",
  pack: "ai",
  inputFields: [
    { key: "thread_id", label: "Thread", type: "relation", required: true },
    { key: "content", label: "Message", type: "text", required: true },
  ],
  input: chat_send_input,
  output: chat_send_output,
  collections: ["ai_threads", "ai_messages", "ai_runs"],
  writes: true,
  transaction: false,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "ai_threads", "read");
    await authorize(ctx.principal, "ai_messages", "create");
    await authorize(ctx.principal, "ai_runs", "create");
    const thread = await get_record("ai_threads", input.thread_id);
    if (String(thread.status ?? "active") === "archived") {
      throw new EtHttpError(409, "This thread is archived.");
    }
    const agent = thread.agent_id
      ? await get_record("ai_agents", thread.agent_id as string | number)
      : null;
    if (agent) {
      const cap = Number(agent.monthly_token_cap ?? 0);
      if (cap > 0) {
        const monthStart = new Date();
        monthStart.setDate(1);
        monthStart.setHours(0, 0, 0, 0);
        const usage = await list_records("ai_runs", {
          filter: {
            _and: [
              { agent_id: { _eq: String(thread.agent_id) } },
              { status: { _eq: "success" } },
            ],
          },
          limit: 1000,
          page: 1,
        });
        const used = usage.rows.reduce(
          (sum, row) =>
            sum +
            Number(row.prompt_tokens ?? 0) +
            Number(row.completion_tokens ?? 0),
          0
        );
        if (used >= cap) {
          throw new EtHttpError(
            429,
            "This agent has reached its monthly token cap."
          );
        }
      }
    }
    let context = "";
    const citations: Array<Record<string, unknown>> = [];
    const sourceIds = parse_json_array(agent?.knowledge_source_ids);
    if (sourceIds.length > 0) {
      const chunks = await list_records("ai_chunks", {
        filter: { content: { _contains: input.content.slice(0, 80) } },
        limit: 5,
        page: 1,
      });
      for (const chunk of chunks.rows) {
        context += `\n${String(chunk.content ?? "")}`;
        citations.push({
          chunk_id: chunk.id,
          document_id: chunk.document_id,
        });
      }
    }
    const history = await list_records("ai_messages", {
      filter: { thread_id: { _eq: String(input.thread_id) } },
      limit: 50,
      page: 1,
      sort: "id",
      direction: "asc",
    });
    await create_record(
      "ai_messages",
      {
        thread_id: String(input.thread_id),
        role: "user",
        content: input.content,
        model: "",
        run_id: null,
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
    const started = Date.now();
    const run = await create_record(
      "ai_runs",
      {
        thread_id: String(input.thread_id),
        agent_id: thread.agent_id ? String(thread.agent_id) : null,
        provider: activeAiProvider.id,
        model: String(agent?.model ?? ""),
        status: "running",
        latency_ms: 0,
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
    try {
      const prompt = history.rows
        .filter((row) => String(row.role) !== "system")
        .map((row) => `${String(row.role)}: ${String(row.content ?? "")}`)
        .concat(`user: ${input.content}`)
        .join("\n");
      const result = await activeAiProvider.generateText({
        prompt,
        system: `${String(agent?.system_prompt ?? "")}${
          context ? `\n\nKnowledge:\n${context}` : ""
        }`,
      });
      const reply = await create_record(
        "ai_messages",
        {
          thread_id: String(input.thread_id),
          role: "assistant",
          content: result.text,
          model: result.model,
          run_id: String(run.id),
          citations: JSON.stringify(citations),
          tool_calls: "[]",
        },
        ctx.principal.user_id,
        { client: ctx.client }
      );
      await update_record(
        "ai_runs",
        run.id as string | number,
        {
          status: "success",
          model: result.model,
          latency_ms: Date.now() - started,
          prompt_tokens: estimate_tokens(prompt),
          completion_tokens: estimate_tokens(result.text),
        },
        ctx.principal.user_id,
        { client: ctx.client }
      );
      return {
        thread_id: String(input.thread_id),
        reply: String(reply.content ?? result.text),
        run_id: String(run.id),
        model: result.model,
      };
    } catch (error) {
      await update_record(
        "ai_runs",
        run.id as string | number,
        {
          status: "error",
          latency_ms: Date.now() - started,
        },
        ctx.principal.user_id,
        { client: ctx.client }
      ).catch(() => undefined);
      throw error;
    }
  },
});

const knowledge_ingest_input = z.object({
  source_id: identifier.nullish(),
  source_name: z.string().optional(),
  title: z.string().min(1),
  content: z.string().min(1),
  chunk_size: z.coerce.number().int().min(200).max(8000).optional(),
});

registerCapability({
  id: "ai.knowledge.ingest",
  title: "Ingest knowledge",
  description: "Create a source when needed, store a document and split it into chunks.",
  pack: "ai",
  input: knowledge_ingest_input,
  output: z.record(z.string(), z.unknown()),
  collections: ["ai_knowledge_sources", "ai_documents", "ai_chunks"],
  writes: true,
  transaction: true,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "ai_knowledge_sources", "create");
    await authorize(ctx.principal, "ai_documents", "create");
    await authorize(ctx.principal, "ai_chunks", "create");
    const source = input.source_id
      ? await get_record("ai_knowledge_sources", input.source_id)
      : await create_record(
          "ai_knowledge_sources",
          {
            name: input.source_name?.trim() || input.title,
            description: "",
            active: true,
          },
          ctx.principal.user_id,
          { client: ctx.client }
        );
    const document = await create_record(
      "ai_documents",
      {
        source_id: String(source.id),
        title: input.title,
        content: input.content,
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
    const size = input.chunk_size ?? 1200;
    const chunks: string[] = [];
    let offset = 0;
    while (offset < input.content.length) {
      chunks.push(input.content.slice(offset, offset + size));
      offset += size;
    }
    for (const [ordinal, chunk] of chunks.entries()) {
      await create_record(
        "ai_chunks",
        {
          document_id: String(document.id),
          content: chunk,
          tokens: estimate_tokens(chunk),
          ordinal,
        },
        ctx.principal.user_id,
        { client: ctx.client }
      );
    }
    return {
      source_id: String(source.id),
      document_id: String(document.id),
      chunks: chunks.length,
    };
  },
});

const knowledge_search_input = z.object({
  query: z.string().min(1),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

registerCapability({
  id: "ai.knowledge.search",
  title: "Search knowledge",
  description: "Search stored chunks by text and return citations.",
  pack: "ai",
  input: knowledge_search_input,
  output: z.object({
    results: z.array(z.record(z.string(), z.unknown())),
  }),
  collections: ["ai_chunks"],
  writes: false,
  transaction: false,
  audit: false,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "ai_chunks", "read");
    const rows = await list_records("ai_chunks", {
      filter: { content: { _contains: input.query } },
      limit: input.limit ?? 10,
      page: 1,
    });
    return { results: rows.rows };
  },
});

const tool_run_input = z.object({
  agent_id: identifier,
  run_id: identifier.nullish(),
  name: z.string().min(1),
  input: z.record(z.string(), z.unknown()).optional(),
});

registerCapability({
  id: "ai.tool.run",
  title: "Run an agent tool",
  description: "Run an allow-listed built-in tool and record the call.",
  pack: "ai",
  input: tool_run_input,
  output: z.record(z.string(), z.unknown()),
  collections: ["ai_agents", "ai_tool_calls"],
  writes: true,
  transaction: false,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "ai_agents", "read");
    await authorize(ctx.principal, "ai_tool_calls", "create");
    const agent = await get_record("ai_agents", input.agent_id);
    const allowed = parse_json_array(agent.tools);
    const safe = new Set(["calculator", "current_time"]);
    if (!safe.has(input.name) || (allowed.length > 0 && !allowed.includes(input.name))) {
      throw new EtHttpError(403, `Tool '${input.name}' is not enabled for this agent.`);
    }
    const payload = input.input ?? {};
    const output = safe_tool(input.name, payload) as Record<string, unknown>;
    const record = await create_record(
      "ai_tool_calls",
      {
        run_id: input.run_id ? String(input.run_id) : null,
        name: input.name,
        input: JSON.stringify(payload),
        output: JSON.stringify(output),
        status: "success",
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
    return { ...output, tool_call_id: String(record.id) };
  },
});

const chat_regenerate_input = z.object({
  thread_id: identifier,
});

registerCapability({
  id: "ai.chat.regenerate",
  title: "Regenerate the last reply",
  description: "Create a new assistant reply for the latest user message.",
  pack: "ai",
  input: chat_regenerate_input,
  output: z.record(z.string(), z.unknown()),
  collections: ["ai_messages", "ai_runs"],
  writes: true,
  transaction: false,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "ai_messages", "create");
    await authorize(ctx.principal, "ai_runs", "create");
    const thread = await get_record("ai_threads", input.thread_id);
    const agent = thread.agent_id
      ? await get_record("ai_agents", thread.agent_id as string | number)
      : null;
    const lastUser = await list_records("ai_messages", {
      filter: {
        _and: [
          { thread_id: { _eq: String(input.thread_id) } },
          { role: { _eq: "user" } },
        ],
      },
      limit: 1,
      page: 1,
      sort: "id",
      direction: "desc",
    });
    const prompt = String(lastUser.rows[0]?.content ?? "");
    if (!prompt) throw new EtHttpError(409, "This thread has no user message.");
    const started = Date.now();
    const run = await create_record(
      "ai_runs",
      {
        thread_id: String(input.thread_id),
        agent_id: thread.agent_id ? String(thread.agent_id) : null,
        provider: activeAiProvider.id,
        model: String(agent?.model ?? ""),
        status: "running",
        latency_ms: 0,
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
    const result = await activeAiProvider.generateText({
      prompt,
      system: String(agent?.system_prompt ?? ""),
    });
    const reply = await create_record(
      "ai_messages",
      {
        thread_id: String(input.thread_id),
        role: "assistant",
        content: result.text,
        model: result.model,
        run_id: String(run.id),
        citations: "[]",
        tool_calls: "[]",
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
    await update_record(
      "ai_runs",
      run.id as string | number,
      {
        status: "success",
        model: result.model,
        latency_ms: Date.now() - started,
        prompt_tokens: estimate_tokens(prompt),
        completion_tokens: estimate_tokens(result.text),
      },
      ctx.principal.user_id,
      { client: ctx.client }
    );
    return reply;
  },
});

const chat_stop_input = z.object({
  run_id: identifier,
});

registerCapability({
  id: "ai.chat.stop",
  title: "Stop an AI run",
  description: "Mark a run stopped so it no longer counts as active.",
  pack: "ai",
  input: chat_stop_input,
  output: z.record(z.string(), z.unknown()),
  collections: ["ai_runs"],
  writes: true,
  transaction: false,
  audit: true,
  run: async (ctx, input) => {
    await authorize(ctx.principal, "ai_runs", "update");
    return await update_record(
      "ai_runs",
      input.run_id,
      { status: "stopped" },
      ctx.principal.user_id,
      { client: ctx.client }
    );
  },
});
