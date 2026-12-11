import type { ComponentType, ReactNode } from "react";
import type {
  AppQueryResult,
  CmsApp,
  CmsAppPage,
} from "@/modules/cms/cms-apps";
import type { CmsPrincipal } from "@/modules/cms/cms-types";

export interface ExtensionContext {
  principal: CmsPrincipal;
  app: CmsApp;
  page: CmsAppPage;
  data: Record<string, unknown>;
  queries: Record<string, AppQueryResult>;
  scope: Record<string, unknown>;
}

export interface AppPageExtension {
  key: string;
  name: string;
  component: ComponentType<ExtensionContext>;
}

export interface AppWidgetRenderInput {
  props: Record<string, unknown>;
  scope: Record<string, unknown>;
  principal: CmsPrincipal;
  queries: Record<string, AppQueryResult>;
}

export interface AppWidgetExtension {
  type: string;
  name: string;
  render: (input: AppWidgetRenderInput) => ReactNode;
}

export type AppHookName =
  | "app.pageLoad"
  | "app.actionRun"
  | "record.beforeCreate"
  | "record.afterCreate"
  | "record.beforeUpdate"
  | "record.afterUpdate"
  | "record.beforeDelete"
  | "record.afterDelete";

type AppHookHandler = (
  context: Record<string, unknown>
) => void | Promise<void>;

const pageExtensions = new Map<string, AppPageExtension>();
const widgetExtensions = new Map<string, AppWidgetExtension>();
const hooks = new Map<AppHookName, AppHookHandler[]>();

export function registerAppPage(extension: AppPageExtension): void {
  const key = extension.key.trim();
  if (!key) throw new Error("An app page extension needs a key.");
  pageExtensions.set(key, { ...extension, key });
}

export function getAppPageExtension(
  key: string | null | undefined
): AppPageExtension | undefined {
  return key ? pageExtensions.get(key.trim()) : undefined;
}

export function listAppPageExtensions(): AppPageExtension[] {
  return [...pageExtensions.values()];
}

export function registerAppWidget(extension: AppWidgetExtension): void {
  const type = extension.type.trim();
  if (!type) throw new Error("An app widget extension needs a type.");
  widgetExtensions.set(type, { ...extension, type });
}

export function getAppWidgetExtension(
  type: string
): AppWidgetExtension | undefined {
  return widgetExtensions.get(type);
}

export function listAppWidgetExtensions(): AppWidgetExtension[] {
  return [...widgetExtensions.values()];
}

export function registerHook(name: AppHookName, handler: AppHookHandler): void {
  const list = hooks.get(name) ?? [];
  list.push(handler);
  hooks.set(name, list);
}

export async function runHooks(
  name: AppHookName,
  context: Record<string, unknown>
): Promise<void> {
  const list = hooks.get(name) ?? [];
  for (const handler of list) {
    await handler(context);
  }
}
