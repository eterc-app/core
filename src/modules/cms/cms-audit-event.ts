import crypto from "node:crypto";
import { activeDbAdapter } from "@/engine/active/db-adapter";
import { prepareQuery } from "@/engine/db/sql";

export async function write_audit_event(input: {
  actorKind?: string;
  actorId?: number | null;
  action: string;
  subject?: string | null;
  detail?: string | null;
  ip?: string | null;
}): Promise<void> {
  const prepared = prepareQuery(
    `INSERT INTO cms_audit_log
       (id, actor_kind, actor_id, action, subject, detail, ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      input.actorKind ?? "system",
      input.actorId ?? null,
      input.action.slice(0, 120),
      input.subject?.slice(0, 255) ?? null,
      input.detail?.slice(0, 2000) ?? null,
      input.ip?.slice(0, 120) ?? null,
      Math.floor(Date.now() / 1000),
    ],
    activeDbAdapter.dialect
  );
  await activeDbAdapter.execute(
    prepared.sql,
    prepared.params as unknown[]
  );
}
