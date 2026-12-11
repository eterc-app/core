"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/ConfirmDialog";
import { PageActions } from "@/components/app/PageActions";
import {
  PageActionsPortal,
  useSetNavbarMeta,
} from "@/components/app/PageActionsSlot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { EtViewProps } from "@/engine/views-registry";
import { cms_call } from "./ui";

interface AuditEntry {
  id: string;
  actor_kind: string;
  actor_id: number | null;
  action: string;
  subject: string | null;
  detail: string | null;
  ip: string | null;
  created_at: number;
}

interface AuditState {
  summary: {
    audit_entries: number;
    revisions: number;
    recycle_bin: number;
    imports: number;
  };
  entries: AuditEntry[];
}

function format_date(value: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value * 1000));
}

export default function AuditBackup(_props: EtViewProps) {
  const { confirm, dialog: confirm_dialog } = useConfirm();
  const [state, setState] = useState<AuditState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [includeRecords, setIncludeRecords] = useState(false);
  const [recordLimit, setRecordLimit] = useState("1000");
  const [restoreJson, setRestoreJson] = useState("");
  const [restoreRecords, setRestoreRecords] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const loaded = await cms_call<AuditState>("audit_state");
      setState(loaded);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load the audit log."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const download = useCallback(async () => {
    setBusy(true);
    try {
      const snapshot = await cms_call<Record<string, unknown>>("backup_export", {
        include_records: includeRecords,
        record_limit: Number(recordLimit) || 1000,
      });
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `eterc-workspace-${new Date()
        .toISOString()
        .slice(0, 19)
        .replaceAll(":", "-")}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("Workspace export downloaded.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not export the workspace."
      );
    } finally {
      setBusy(false);
    }
  }, [includeRecords, recordLimit]);

  const restore = useCallback(async () => {
    let workspace: unknown;
    try {
      workspace = JSON.parse(restoreJson);
    } catch {
      toast.error("The workspace backup is not valid JSON.");
      return;
    }
    const approved = await confirm({
      title: "Restore workspace?",
      description: "Existing metadata is merged, not replaced.",
      confirmLabel: "Restore",
    });
    if (!approved) return;
    setBusy(true);
    try {
      const result = await cms_call<{
        collections_created: string[];
        roles_created: string[];
        apps_created: string[];
        records_created: number;
      }>("workspace_restore", {
        workspace,
        import_records: restoreRecords,
      });
      toast.success(
        `Restored ${result.collections_created.length} collections, ${result.roles_created.length} roles and ${result.apps_created.length} apps.`
      );
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not restore the workspace."
      );
    } finally {
      setBusy(false);
    }
  }, [confirm, load, restoreJson, restoreRecords]);

  const downloadTypes = useCallback(async () => {
    setBusy(true);
    try {
      const result = await cms_call<{ types: string }>("types_export");
      const blob = new Blob([result.types ?? ""], { type: "text/typescript" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "cms-types.ts";
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("TypeScript types downloaded.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not generate types."
      );
    } finally {
      setBusy(false);
    }
  }, []);

  useSetNavbarMeta(
    useMemo(
      () => ({
        rightSidebarPanel: {
          title: "Export",
          icon: <Download className="size-4" />,
          active: true,
          onOpen: () => {},
          onClose: () => {},
          content: (
            <div className="app-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={includeRecords}
                  onChange={(event) => setIncludeRecords(event.target.checked)}
                  className="size-4 rounded border-border"
                />
                Include records
              </label>
              {includeRecords ? (
                <div className="grid gap-3">
                  <Label htmlFor="panel-record-limit">
                    Record limit per collection
                  </Label>
                  <Input
                    id="panel-record-limit"
                    type="number"
                    value={recordLimit}
                    onChange={(event) => setRecordLimit(event.target.value)}
                  />
                </div>
              ) : null}
              <Button
                className="w-full justify-start"
                onClick={() => void download()}
                disabled={busy}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Download className="size-4" />
                )}
                JSON
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => void downloadTypes()}
                disabled={busy}
              >
                <Download className="size-4" />
                Types
              </Button>
            </div>
          ),
        },
      }),
      [busy, download, downloadTypes, includeRecords, recordLimit]
    )
  );

  return (
    <div className="app-page">
      {confirm_dialog}
      <PageActionsPortal>
        <PageActions
          items={[
            {
              label: "Refresh",
              icon: <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} />,
              disabled: loading,
              onSelect: () => void load(),
            },
          ]}
        />
      </PageActionsPortal>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Audit events", state?.summary.audit_entries ?? 0],
          ["Record revisions", state?.summary.revisions ?? 0],
          ["Recycle bin", state?.summary.recycle_bin ?? 0],
          ["Imports", state?.summary.imports ?? 0],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-background p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {label}
            </p>
            <p className="mt-2 text-2xl font-semibold">{String(value)}</p>
          </div>
        ))}
      </section>

      <section className="space-y-3 bg-background p-4">
        <h2 className="text-sm font-semibold">Restore workspace</h2>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={restoreRecords}
              onChange={(event) => setRestoreRecords(event.target.checked)}
              className="size-4 rounded border-border"
            />
            Import records into empty collections
          </label>
          <Button onClick={() => void restore()} disabled={busy || !restoreJson.trim()}>
            Restore
          </Button>
        </div>
        <Textarea
          rows={8}
          value={restoreJson}
          onChange={(event) => setRestoreJson(event.target.value)}
          className="font-mono text-xs"
          placeholder='{"version":1,"collections":[],"roles":[],"app_manifests":[]...}'
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Recent security events</h2>
        <div className="overflow-hidden bg-background">
          {loading ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">
              <Loader2 className="mr-2 inline size-4 animate-spin" />
              Loading audit log…
            </p>
          ) : (state?.entries ?? []).length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">
              No audit events yet.
            </p>
          ) : (
            state?.entries.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3 text-sm last:border-b-0"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="rounded-md text-xs">
                      {entry.action}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {entry.actor_kind}
                      {entry.actor_id ? ` #${entry.actor_id}` : ""}
                    </span>
                  </div>
                  {entry.subject ? (
                    <p className="mt-1 break-words">{entry.subject}</p>
                  ) : null}
                  {entry.detail ? (
                    <p className="mt-1 break-words text-xs text-muted-foreground">
                      {entry.detail}
                    </p>
                  ) : null}
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <p>{format_date(entry.created_at)}</p>
                  {entry.ip ? <p className="font-mono">{entry.ip}</p> : null}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
