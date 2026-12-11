import { z } from "zod";
import { EtHttpError } from "@/engine/signals";

const pageSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  type: z.enum(["list", "detail", "form", "dashboard", "custom", "canvas"]),
  collection: z.string().nullable().optional(),
  audience: z.enum(["staff", "portal", "public"]).optional(),
  layout: z.record(z.string(), z.unknown()).optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
  status: z.string().optional(),
  sort: z.number().optional(),
});

const menuSchema = z.object({
  label: z.string().min(1),
  icon: z.string().nullable().optional(),
  page_slug: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
  sort: z.number().optional(),
  roles: z.array(z.string()).optional(),
  visible: z.boolean().optional(),
});

const querySchema = z.object({
  name: z.string().min(1),
  page_slug: z.string().nullable().optional(),
  type: z.enum(["collection", "count", "record", "http"]),
  config: z.record(z.string(), z.unknown()).optional(),
  run_on: z.string().optional(),
  roles: z.array(z.string()).optional(),
});

const logicSchema = z.object({
  name: z.string().min(1),
  body: z.string().min(1),
  enabled: z.boolean().optional(),
  sort: z.number().optional(),
});

export const appManifestSchema = z.object({
  schema_version: z.union([z.literal(1), z.literal(2)]),
  requires: z.array(z.string()).optional(),
  profiles: z.record(z.string(), z.unknown()).optional(),
  settings_schema: z.record(z.string(), z.unknown()).optional(),
  managed_collections: z.array(z.string()).optional(),
  actions: z.array(z.record(z.string(), z.unknown())).optional(),
  data_views: z.array(z.record(z.string(), z.unknown())).optional(),
  app: z.object({
    name: z.string().min(1),
    slug: z.string().min(1),
    description: z.string().optional(),
    icon: z.string().optional(),
    color: z.string().optional(),
    type: z.string().optional(),
    status: z.string().optional(),
    settings: z.record(z.string(), z.unknown()).optional(),
  }),
  pages: z.array(pageSchema),
  menu: z.array(menuSchema).optional(),
  access: z
    .array(
      z.object({
        role_id: z.number(),
        access: z.string(),
        page_slugs: z.array(z.string()).optional(),
      })
    )
    .optional(),
  queries: z.array(querySchema).optional(),
  logic: z.array(logicSchema).optional(),
});

export type ValidatedAppManifest = z.infer<typeof appManifestSchema>;

export function validate_app_manifest(value: unknown): ValidatedAppManifest {
  const parsed = appManifestSchema.safeParse(value);
  if (!parsed.success) {
    throw new EtHttpError(
      400,
      `Invalid app manifest: ${parsed.error.issues[0]?.message ?? "validation failed"}`
    );
  }
  return parsed.data;
}
