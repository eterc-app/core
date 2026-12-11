"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CmsField } from "@/modules/cms/cms-types";
import { useCmsCall } from "./call-context";
import { option_string, type FieldInputProps } from "./types";

interface ReverseRelationResponse {
  rows: Record<string, unknown>[];
  fields: CmsField[];
  total: number;
}

function cell_value(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") {
    try {
      const text = JSON.stringify(value);
      return text.length > 60 ? `${text.slice(0, 60)}…` : text;
    } catch {
      return String(value);
    }
  }
  return String(value);
}

export function ReverseRelationInput(props: FieldInputProps) {
  const { field, collections = [], parentCollection, parentId } = props;
  const cms_call = useCmsCall();
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);

  const childCollectionName = option_string(field, "collection");
  const foreignKey = option_string(field, "foreignKey", "foreign_key");
  const childCollection = collections.find(
    (collection) => collection.name === childCollectionName
  );

  const displayFields = useMemo(() => {
    const configured = Array.isArray(field.options?.fields)
      ? (field.options.fields as unknown[]).map(String)
      : [];
    const fields = (childCollection?.fields ?? []).filter(
      (entry) => entry.name !== foreignKey && !entry.hidden
    );
    if (configured.length === 0) return fields.slice(0, 6);
    return configured
      .map((name) => fields.find((entry) => entry.name === name))
      .filter((entry): entry is CmsField => Boolean(entry));
  }, [childCollection, field.options?.fields, foreignKey]);

  const load = useCallback(async () => {
    if (!parentCollection || parentId === undefined || parentId === null) {
      setRows([]);
      setTotal(0);
      return;
    }
    setLoading(true);
    try {
      const result = await cms_call<ReverseRelationResponse>(
        "data_reverse_relation_list",
        {
          parent_collection: parentCollection,
          parent_id: parentId,
          field: field.name,
        }
      );
      setRows(Array.isArray(result.rows) ? result.rows : []);
      setTotal(Number(result.total ?? 0));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not load related records."
      );
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [field.name, parentCollection, parentId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!childCollectionName || !foreignKey) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3 text-xs text-muted-foreground">
        Configure the child collection and foreign key in this field&apos;s
        settings.
      </div>
    );
  }

  if (!parentCollection || parentId === undefined || parentId === null) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3 text-xs text-muted-foreground">
        Save this record first to see related rows.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="text-xs text-muted-foreground">
        {loading
          ? "Loading…"
          : `${total} related record${total === 1 ? "" : "s"}`}
      </div>
      {loading ? (
        <div className="flex items-center gap-2 rounded-lg border border-border p-3 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading related records…
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3 text-xs text-muted-foreground">
          No related records yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                {displayFields.map((entry) => (
                  <TableHead key={entry.name} className="text-xs">
                    {entry.label || entry.name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow
                  key={String(
                    row[childCollection?.primary_key ?? "id"] ?? index
                  )}
                >
                  {displayFields.map((entry) => (
                    <TableCell key={entry.name} className="text-xs">
                      {cell_value(row[entry.name])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
