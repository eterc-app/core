"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCmsCall } from "./call-context";
import { RelationMultiInput } from "./relational";
import type { FieldInputProps } from "./types";

interface RelationValuesResponse {
  ids: string[];
}

export function ManyToManyJunctionInput(props: FieldInputProps) {
  const {
    field,
    value,
    onChange,
    disabled,
    collections,
    parentCollection,
    parentId,
  } = props;
  const cms_call = useCmsCall();
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!parentCollection || parentId === undefined || parentId === null) return;
    setLoading(true);
    try {
      const result = await cms_call<RelationValuesResponse>(
        "data_relation_values",
        {
          parent_collection: parentCollection,
          parent_id: parentId,
          field: field.name,
        }
      );
      onChange(Array.isArray(result.ids) ? result.ids : []);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not load related records."
      );
    } finally {
      setLoading(false);
    }
  }, [field.name, onChange, parentCollection, parentId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-2">
      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          Loading links…
        </div>
      ) : null}
      <RelationMultiInput
        field={field}
        value={value}
        onChange={onChange}
        disabled={disabled || loading}
        collections={collections}
      />
    </div>
  );
}
