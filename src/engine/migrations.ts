import { activeDbAdapter } from "@/engine/active/db-adapter";
import { ensure_cms_schema } from "@/modules/cms/cms-schema";
import { ensure_flow_schema } from "@/modules/flows/flow-schema";

export interface Migration {
  id: string;
  description: string;
  run: () => Promise<void>;
}

export const MIGRATIONS: Migration[] = [
  {
    id: "app-platform-v1",
    description: "Ensure CMS, app, report, site, portal and flow tables exist.",
    run: async () => {
      await ensure_cms_schema();
      await ensure_flow_schema();
    },
  },
];

async function applied(id: string): Promise<boolean> {
  const rows = await activeDbAdapter.query<{ id: string }>(
    "SELECT id FROM cms_migrations WHERE id = ? LIMIT 1",
    [id]
  );
  return rows.length > 0;
}

async function mark(id: string): Promise<void> {
  await activeDbAdapter.execute(
    "INSERT INTO cms_migrations (id, applied_at) VALUES (?, ?)",
    [id, Math.floor(Date.now() / 1000)]
  );
}

export async function run_migrations(): Promise<{
  applied: string[];
  skipped: string[];
}> {
  await ensure_cms_schema();
  const appliedIds: string[] = [];
  const skipped: string[] = [];
  for (const migration of MIGRATIONS) {
    if (await applied(migration.id)) {
      skipped.push(migration.id);
      continue;
    }
    await migration.run();
    await mark(migration.id);
    appliedIds.push(migration.id);
  }
  return { applied: appliedIds, skipped };
}
