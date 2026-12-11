"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/ConfirmDialog";
import { PageActions } from "@/components/app/PageActions";
import { PageActionsPortal } from "@/components/app/PageActionsSlot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EtViewProps } from "@/engine/views-registry";
import { EmptyState, cms_call, format_datetime } from "./ui";

interface RecycleBinEntry {
  id: string;
  collection: string;
  record_key: string;
  row_data: Record<string, unknown>;
  deleted_by: number | null;
  deleted_at: number;
}

interface RecycleBinResponse {
  entries: RecycleBinEntry[];
}

function preview(row: Record<string, unknown>): string {
  const entries = Object.entries(row).slice(0, 4);
  if (entries.length === 0) return "No data";
  return entries
    .map(([key, value]) => {
      const text =
        value === null || value === undefined
          ? "—"
          : typeof value === "object"
            ? JSON.stringify(value)
            : String(value);
      return `${key}: ${text.length > 48 ? `${text.slice(0, 48)}…` : text}`;
    })
    .join(" · ");
}

export default function RecycleBinPage(_props: EtViewProps) {
  const { confirm, dialog } = useConfirm();
  const [entries, setEntries] = useState<RecycleBinEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await cms_call<RecycleBinResponse>("data_recycle_bin_list");
      setEntries(Array.isArray(result.entries) ? result.entries : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load deleted records."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const restore = useCallback(
    async (entry: RecycleBinEntry) => {
      const approved = await confirm({
        title: "Restore this record?",
        description: `${entry.collection} #${entry.record_key} will be inserted back into the collection.`,
        confirmLabel: "Restore",
      });
      if (!approved) return;
      setBusy(entry.id);
      try {
        await cms_call("data_recycle_bin_restore", { id: entry.id });
        toast.success("Record restored.");
        await load();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not restore the record."
        );
      } finally {
        setBusy(null);
      }
    },
    [confirm, load]
  );

  const remove = useCallback(
    async (entry: RecycleBinEntry) => {
      const approved = await confirm({
        title: "Delete permanently?",
        description: "This deleted record cannot be recovered after permanent deletion.",
        confirmLabel: "Delete",
        tone: "destructive",
      });
      if (!approved) return;
      setBusy(entry.id);
      try {
        await cms_call("data_recycle_bin_delete", { id: entry.id });
        toast.success("Recycle-bin entry deleted.");
        await load();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not delete the entry."
        );
      } finally {
        setBusy(null);
      }
    },
    [confirm, load]
  );

  const summary = useMemo(
    () =>
      entries.reduce<Record<string, number>>((counts, entry) => {
        counts[entry.collection] = (counts[entry.collection] ?? 0) + 1;
        return counts;
      }, {}),
    [entries]
  );

  return (
    <div className="app-page">
      {dialog}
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

      {Object.keys(summary).length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {Object.entries(summary).map(([collection, count]) => (
            <Badge key={collection} variant="outline" className="rounded-md">
              {collection} · {count}
            </Badge>
          ))}
        </div>
      ) : null}

      {entries.length === 0 && !loading ? (
        <EmptyState
          icon={<Trash2 className="size-5" />}
          title="Recycle bin is empty"
        />
      ) : (
        <div className="overflow-hidden bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Collection</TableHead>
                <TableHead>Record</TableHead>
                <TableHead className="hidden md:table-cell">Preview</TableHead>
                <TableHead className="hidden sm:table-cell">Deleted</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>
                    <Badge variant="secondary" className="rounded-md font-mono text-xs">
                      {entry.collection}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">#{entry.record_key}</TableCell>
                  <TableCell className="hidden max-w-md truncate text-xs text-muted-foreground md:table-cell">
                    {preview(entry.row_data)}
                  </TableCell>
                  <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                    {format_datetime(entry.deleted_at * 1000)}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy === entry.id}
                        onClick={() => void restore(entry)}
                      >
                        <RotateCcw className="size-3.5" />
                        Restore
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Delete"
                        title="Delete"
                        disabled={busy === entry.id}
                        onClick={() => void remove(entry)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
