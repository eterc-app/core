import type { TemplateManifest } from "../installer";
import { schoolTemplate } from "./school";
import { posTemplate } from "./pos";
import { crmTemplate } from "./crm";
import { aiChatTemplate } from "./ai-chat";

export const TEMPLATE_MANIFESTS: TemplateManifest[] = [
  schoolTemplate,
  posTemplate,
  crmTemplate,
  aiChatTemplate,
];

export function get_template(id: string): TemplateManifest | null {
  return (
    TEMPLATE_MANIFESTS.find(
      (template) => template.id === id || template.name === id
    ) ?? null
  );
}

export { schoolTemplate, posTemplate, crmTemplate, aiChatTemplate };
