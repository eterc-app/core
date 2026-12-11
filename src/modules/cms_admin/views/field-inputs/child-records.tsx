"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/ConfirmDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { CmsFieldForm } from "./index";
import {
  default_value_for_field,
  is_alias_field,
  option_bool,
  option_string,
  type FieldInputProps,
} from "./types";

interface ChildRecordsResponse {
  rows: Record<string, unknown>[];
  fields: CmsField[];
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

export function ChildRecordsInput(props: FieldInputProps) {
  const {
    field,
    disabled,
    media,
    collections = [],
    parentCollection,
    parentId,
  } = props;
  const { confirm, dialog } = useConfirm();
  const cms_call = useCmsCall();
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(
    null
  );
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const childCollectionName = option_string(field, "collection");
  const parentField = option_string(field, "parentField", "parent_field");
  const allowCreate = option_bool(field, true, "allowCreate", "allow_create");
  const allowDelete = option_bool(field, true, "allowDelete", "allow_delete");
  const childCollection = collections.find(
    (collection) => collection.name === childCollectionName
  );
  const childPrimaryKey = childCollection?.primary_key ?? "id";

  const editableFields = useMemo(
    () =>
      (childCollection?.fields ?? []).filter(
        (entry) =>
          entry.name !== parentField &&
          !entry.hidden &&
          !entry.readonly &&
          !is_alias_field(entry) &&
          entry.interface !== "child_records"
      ),
    [childCollection, parentField]
  );

  const displayFields = useMemo(
    () => editableFields.slice(0, 6),
    [editableFields]
  );

  const load = useCallback(async () => {
    if (!parentCollection || parentId === undefined || parentId === null) {
      setRows([]);
      return;
    }
    setLoading(true);
    try {
      const result = await cms_call<ChildRecordsResponse>(
        "data_child_records_list",
        {
          parent_collection: parentCollection,
          parent_id: parentId,
          field: field.name,
        }
      );
      setRows(Array.isArray(result.rows) ? result.rows : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load child records."
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [field.name, parentCollection, parentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditingRow(null);
    setValues(
      Object.fromEntries(
        editableFields.map((entry) => [
          entry.name,
          default_value_for_field(entry),
        ])
      )
    );
    setOpen(true);
  };

  const openEdit = (row: Record<string, unknown>) => {
    setEditingRow(row);
    setValues(
      Object.fromEntries(
        editableFields.map((entry) => [entry.name, row[entry.name] ?? ""])
      )
    );
    setOpen(true);
  };

  const save = useCallback(async () => {
    if (!parentCollection || parentId === undefined || parentId === null) return;
    setSaving(true);
    try {
      await cms_call("data_child_record_save", {
        parent_collection: parentCollection,
        parent_id: parentId,
        field: field.name,
        id: editingRow?.[childPrimaryKey],
        values,
      });
      toast.success(editingRow ? "Child record updated." : "Child record added.");
      setOpen(false);
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save the child record."
      );
    } finally {
      setSaving(false);
    }
  }, [
    childPrimaryKey,
    editingRow,
    field.name,
    load,
    parentCollection,
    parentId,
    values,
  ]);

  const remove = useCallback(
    async (row: Record<string, unknown>) => {
      if (!parentCollection || parentId === undefined || parentId === null) return;
      const approved = await confirm({
        title: "Delete child record?",
        description: "This child record will be removed from the collection.",
        confirmLabel: "Delete",
        tone: "destructive",
      });
      if (!approved) return;
      const id = row[childPrimaryKey];
      setBusyId(String(id));
      try {
        await cms_call("data_child_record_delete", {
          parent_collection: parentCollection,
          parent_id: parentId,
          field: field.name,
          id,
        });
        toast.success("Child record deleted.");
        await load();
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not delete the child record."
        );
      } finally {
        setBusyId(null);
      }
    },
    [childPrimaryKey, confirm, field.name, load, parentCollection, parentId]
  );

  if (!childCollectionName || !parentField) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3 text-xs text-muted-foreground">
        Configure the child collection and parent field in this field&apos;s
        settings.
      </div>
    );
  }

  if (!parentCollection || parentId === undefined || parentId === null) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3 text-xs text-muted-foreground">
        Save this record first, then add child rows here.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {dialog}
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground">
          {loading
            ? "Loading…"
            : `${rows.length} child record${rows.length === 1 ? "" : "s"}`}
        </div>
        {allowCreate ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || saving}
            onClick={openCreate}
          >
            <Plus className="size-3.5" />
            Add
          </Button>
        ) : null}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 rounded-lg border border-border p-3 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading child records…
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-muted/20 p-3 text-xs text-muted-foreground">
          No child records yet.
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
                <TableHead className="w-20 text-right text-xs">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => {
                const id = String(row[childPrimaryKey] ?? index);
                return (
                  <TableRow key={id}>
                    {displayFields.map((entry) => (
                      <TableCell key={entry.name} className="text-xs">
                        {cell_value(row[entry.name])}
                      </TableCell>
                    ))}
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label="Edit child record"
                          title="Edit"
                          disabled={disabled || busyId === id}
                          onClick={() => openEdit(row)}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        {allowDelete ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label="Delete child record"
                            title="Delete"
                            disabled={disabled || busyId === id}
                            onClick={() => void remove(row)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingRow ? "Edit child record" : "Add child record"}
            </DialogTitle>

          </DialogHeader>
          <CmsFieldForm
            fields={editableFields}
            values={values}
            onChange={(name, value) =>
              setValues((current) => ({ ...current, [name]: value }))
            }
            disabled={saving}
            media={media}
            collections={collections}
          />
          <DialogFooter>
            <Button type="button" onClick={() => void save()} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
