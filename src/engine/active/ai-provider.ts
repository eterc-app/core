import type {
  AiGenerateInput,
  AiGenerateResult,
  IAiProvider,
  ProviderHealth,
} from "../contracts/integrations";

export class DisabledAiProvider implements IAiProvider {
  readonly id = "none";

  isConfigured(): boolean {
    return false;
  }

  async generateText(_input: AiGenerateInput): Promise<AiGenerateResult> {
    throw new Error("No AI provider is configured.");
  }

  async healthCheck(): Promise<ProviderHealth> {
    return { ok: true, message: "AI is not configured." };
  }
}

interface ChatCompletionResponse {
  model?: string;
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
}

/**
 * Minimal OpenAI-compatible chat provider. Configure:
 *   AI_API_KEY / OPENAI_API_KEY
 *   AI_BASE_URL (default https://api.openai.com/v1)
 *   AI_MODEL (default gpt-4o-mini)
 */
export class OpenAiCompatibleProvider implements IAiProvider {
  readonly id = "openai-compatible";

  private apiKey(): string {
    return (
      process.env.AI_API_KEY ||
      process.env.OPENAI_API_KEY ||
      ""
    ).trim();
  }

  private baseUrl(): string {
    return (
      process.env.AI_BASE_URL ||
      process.env.OPENAI_BASE_URL ||
      "https://api.openai.com/v1"
    ).replace(/\/$/, "");
  }

  private model(): string {
    return process.env.AI_MODEL || "gpt-4o-mini";
  }

  isConfigured(): boolean {
    return this.apiKey().length > 0;
  }

  async generateText(input: AiGenerateInput): Promise<AiGenerateResult> {
    if (!this.isConfigured()) {
      throw new Error("No AI provider is configured.");
    }
    const response = await fetch(`${this.baseUrl()}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey()}`,
      },
      body: JSON.stringify({
        model: this.model(),
        temperature: 0.2,
        messages: [
          ...(input.system
            ? [{ role: "system" as const, content: input.system }]
            : []),
          { role: "user" as const, content: input.prompt },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const body = (await response.json().catch(() => null)) as
      | ChatCompletionResponse
      | null;
    if (!response.ok) {
      throw new Error(
        body?.error?.message || `The AI provider failed (HTTP ${response.status}).`
      );
    }
    const text = body?.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) throw new Error("The AI provider returned an empty response.");
    return { text, model: body?.model || this.model() };
  }

  async streamText(
    input: AiGenerateInput,
    onChunk: (delta: string) => void
  ): Promise<AiGenerateResult> {
    if (!this.isConfigured()) {
      throw new Error("No AI provider is configured.");
    }
    const response = await fetch(`${this.baseUrl()}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey()}`,
      },
      body: JSON.stringify({
        model: this.model(),
        temperature: 0.2,
        stream: true,
        messages: [
          ...(input.system
            ? [{ role: "system" as const, content: input.system }]
            : []),
          { role: "user" as const, content: input.prompt },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as
        | ChatCompletionResponse
        | null;
      throw new Error(
        body?.error?.message || `The AI provider failed (HTTP ${response.status}).`
      );
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error("The AI provider returned no stream.");
    const decoder = new TextDecoder();
    let buffer = "";
    let text = "";
    let model = this.model();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const event = JSON.parse(payload) as {
            model?: string;
            choices?: Array<{ delta?: { content?: string } }>;
          };
          if (event.model) model = event.model;
          const delta = event.choices?.[0]?.delta?.content;
          if (delta) {
            text += delta;
            onChunk(delta);
          }
        } catch {
          // Ignore malformed provider keep-alives.
        }
      }
    }
    if (!text.trim()) throw new Error("The AI provider returned an empty response.");
    return { text, model };
  }

  async healthCheck(): Promise<ProviderHealth> {
    return {
      ok: this.isConfigured(),
      message: this.isConfigured()
        ? `AI provider configured with ${this.model()}.`
        : "Set AI_API_KEY or OPENAI_API_KEY.",
    };
  }
}

export const activeAiProvider: IAiProvider =
  new OpenAiCompatibleProvider().isConfigured()
    ? new OpenAiCompatibleProvider()
    : new DisabledAiProvider();
