import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { create_test_database } from "../helpers/test-db";

const db = create_test_database("ai-chat");

let store: typeof import("@/modules/cms/cms-store");
let installer: typeof import("@/modules/templates/installer");
let aiChatTemplate: typeof import("@/modules/templates/manifests/ai-chat").aiChatTemplate;
let capabilities: typeof import("@/modules/app_runtime/capabilities");
let provider: typeof import("@/engine/active/ai-provider").activeAiProvider;

let principal: import("@/modules/cms/cms-types").CmsPrincipal;

beforeAll(async () => {
  store = await import("@/modules/cms/cms-store");
  installer = await import("@/modules/templates/installer");
  aiChatTemplate = (await import("@/modules/templates/manifests/ai-chat"))
    .aiChatTemplate;
  capabilities = await import("@/modules/app_runtime/capabilities");
  provider = (await import("@/engine/active/ai-provider")).activeAiProvider;

  await (await import("@/modules/cms/cms-schema")).ensure_cms_schema();
  await installer.install_template({
    manifest: aiChatTemplate,
    userId: 1,
    sampleData: true,
  });

  principal = {
    kind: "user",
    user_id: 1,
    user_email: "admin@example.com",
    user_username: "admin",
    api_key_id: null,
    label: "Admin",
    role: {
      id: 1,
      user_level_id: 1,
      name: "Admin",
      slug: "admin",
      description: "",
      app_access: true,
      api_access: true,
      admin_access: true,
      is_system: true,
      parent_role_id: null,
      created_at: 0,
      updated_at: 0,
    },
  };
}, 120_000);

afterAll(() => {
  db.cleanup();
});

describe("AI chat pack", () => {
  test("capabilities and managed collections are installed", async () => {
    const ids = capabilities.listCapabilities("ai").map((entry) => entry.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "ai.thread.create",
        "ai.thread.rename",
        "ai.thread.archive",
        "ai.chat.send",
      ])
    );
    for (const name of ["ai_threads", "ai_messages", "ai_runs"]) {
      expect((await store.get_collection(name)).settings.managed).toBe(true);
    }
  });

  test("a thread can be created and renamed", async () => {
    const created = await capabilities.run_capability({
      id: "ai.thread.create",
      input: { title: "First thread" },
      principal,
      app: { id: "ai-chat", slug: "ai-chat" },
      page: { id: "chat", slug: "chat" },
    });
    const thread = created.data as Record<string, unknown>;
    expect(thread.title).toBe("First thread");
    const renamed = await capabilities.run_capability({
      id: "ai.thread.rename",
      input: { thread_id: thread.id, title: "Renamed thread" },
      principal,
      app: { id: "ai-chat", slug: "ai-chat" },
      page: { id: "chat", slug: "chat" },
    });
    expect((renamed.data as Record<string, unknown>).title).toBe(
      "Renamed thread"
    );
  });

  test("chat send persists the user message and a run", async () => {
    const created = await capabilities.run_capability({
      id: "ai.thread.create",
      input: { title: "Chat test" },
      principal,
      app: { id: "ai-chat", slug: "ai-chat" },
      page: { id: "chat", slug: "chat" },
    });
    const threadId = String((created.data as Record<string, unknown>).id);
    if (provider.isConfigured()) {
      const reply = await capabilities.run_capability({
        id: "ai.chat.send",
        input: { thread_id: threadId, content: "Hello" },
        principal,
        app: { id: "ai-chat", slug: "ai-chat" },
        page: { id: "chat", slug: "chat" },
      });
      expect((reply.data as { reply: string }).reply.length).toBeGreaterThan(0);
    } else {
      await expect(
        capabilities.run_capability({
          id: "ai.chat.send",
          input: { thread_id: threadId, content: "Hello" },
          principal,
          app: { id: "ai-chat", slug: "ai-chat" },
          page: { id: "chat", slug: "chat" },
        })
      ).rejects.toThrow(/No AI provider/i);
    }

    const messages = await store.list_records("ai_messages", {
      filter: { thread_id: { _eq: threadId } },
      limit: 10,
      page: 1,
    });
    expect(messages.rows.some((row) => row.role === "user")).toBe(true);
    const runs = await store.list_records("ai_runs", {
      filter: { thread_id: { _eq: threadId } },
      limit: 10,
      page: 1,
    });
    expect(runs.total).toBe(1);
    expect(["success", "error"]).toContain(String(runs.rows[0]?.status));
  });

  test("generic thread writes are rejected", async () => {
    await expect(
      store.create_record("ai_threads", { title: "Direct", status: "active" })
    ).rejects.toThrow(/managed/i);
  });

  test("knowledge is chunked and searchable", async () => {
    const ingested = await capabilities.run_capability({
      id: "ai.knowledge.ingest",
      input: {
        source_name: "Handbook",
        title: "Refund policy",
        content:
          "Refunds are accepted within 30 days. Bring the receipt to the counter.",
        chunk_size: 200,
      },
      principal,
      app: { id: "ai-chat", slug: "ai-chat" },
      page: { id: "knowledge", slug: "knowledge" },
    });
    expect((ingested.data as { chunks: number }).chunks).toBeGreaterThan(0);
    const search = await capabilities.run_capability({
      id: "ai.knowledge.search",
      input: { query: "Refunds" },
      principal,
      app: { id: "ai-chat", slug: "ai-chat" },
      page: { id: "knowledge", slug: "knowledge" },
    });
    const results = (search.data as { results: Array<Record<string, unknown>> })
      .results;
    expect(results.length).toBeGreaterThan(0);
    expect(String(results[0]?.content)).toContain("Refunds");
  });

  test("an allow-listed tool runs and is recorded", async () => {
    const agent = (
      await store.list_records("ai_agents", { limit: 1, page: 1 })
    ).rows[0];
    if (!agent) throw new Error("Sample agent missing.");
    await store.update_record("ai_agents", agent.id as number, {
      tools: JSON.stringify(["calculator"]),
    });
    const result = await capabilities.run_capability({
      id: "ai.tool.run",
      input: {
        agent_id: agent.id,
        name: "calculator",
        input: { a: 4, b: 6, op: "*" },
      },
      principal,
      app: { id: "ai-chat", slug: "ai-chat" },
      page: { id: "chat", slug: "chat" },
    });
    expect((result.data as { result: number }).result).toBe(24);
    const calls = await store.list_records("ai_tool_calls", {
      filter: { name: { _eq: "calculator" } },
      limit: 10,
      page: 1,
    });
    expect(calls.total).toBe(1);
  });
});
