import { activeAiProvider } from "@/engine/active/ai-provider";
import { EtHttpError } from "@/engine/signals";
import { validate_app_manifest, type ValidatedAppManifest } from "./app-schema";

const SYSTEM_PROMPT = `You are an Eterc app manifest generator.
Return ONLY valid JSON, no markdown fences, matching this shape:
{
  "schema_version": 1,
  "app": { "name": string, "slug": string, "description": string, "icon": string },
  "pages": [{ "name": string, "slug": string, "type": "list"|"detail"|"form"|"dashboard"|"custom", "collection": string|null, "audience": "staff"|"portal"|"public", "settings": object }],
  "menu": [{ "label": string, "page_slug": string }],
  "queries": [{ "name": string, "page_slug": string|null, "type": "collection"|"count"|"record", "config": object }]
}
Do not invent executable code. Page widgets may use types: heading, text, metric, query_metric, query_table, query_record, card, columns, container, grid, report, spacer, html.
Actions may use types: page, url, flow, create. Only reference collections, flows, widgets and actions that are explicitly requested or obviously necessary.
Do not include access rules unless role IDs are provided.`;

function extract_json(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? text).trim();
  try {
    return JSON.parse(candidate) as unknown;
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as unknown;
    }
    throw new EtHttpError(422, "The AI response was not valid JSON.");
  }
}

export async function generate_app_draft(input: {
  prompt: string;
}): Promise<{
  manifest: ValidatedAppManifest;
  model: string;
}> {
  const prompt = input.prompt.trim();
  if (!prompt) throw new EtHttpError(400, "Describe the app you want to build.");
  if (!activeAiProvider.isConfigured()) {
    throw new EtHttpError(
      503,
      "No AI provider is configured. Set AI_API_KEY (or OPENAI_API_KEY) and optionally AI_MODEL/AI_BASE_URL."
    );
  }
  const result = await activeAiProvider.generateText({
    system: SYSTEM_PROMPT,
    prompt,
  });
  const parsed = extract_json(result.text);
  const manifest = validate_app_manifest(parsed);
  return { manifest, model: result.model };
}
