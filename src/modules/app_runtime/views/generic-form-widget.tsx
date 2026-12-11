"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WidgetContext } from "./commerce-widgets";

type Props = Record<string, unknown>;

interface CmsFieldLike {
  name: string;
  label?: string;
  type?: string;
  interface?: string;
  required?: boolean;
  readonly?: boolean;
  options?: Record<string, unknown>;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

async function post<T>(
  context: WidgetContext,
  method: string,
  payload: Record<string, unknown>
): Promise<T> {
  const response = await fetch(`${context.apiBase}/${method}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-et-csrf": context.csrfToken,
    },
    body: JSON.stringify({
      app: context.appSlug,
      page: context.pageSlug,
      ...payload,
    }),
  });
  const envelope = (await response.json().catch(() => null)) as
    | { status?: string; data?: T; message?: string }
    | null;
  if (!response.ok || envelope?.status === "error") {
    throw new Error(
      envelope?.message || `The request failed (HTTP ${response.status}).`
    );
  }
  return envelope?.data as T;
}

export function GenericFormWidget({
  props,
  context,
}: {
  props: Props;
  context: WidgetContext;
}) {
  const collection = text(props.collection);
  const recordId = text(props.record_id);
  const [fields, setFields] = useState<CmsFieldLike[]>([]);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!collection) return;
    let cancelled = false;
    void post<{
      collection?: { fields?: CmsFieldLike[] };
      rows?: Array<Record<string, unknown>>;
    }>(context, "data_commerce_rows", {
      collection,
      limit: 1,
      filter: recordId ? { id: { _eq: recordId } } : undefined,
    })
      .then((result) => {
        if (cancelled) return;
        setFields(
          Array.isArray(result?.collection?.fields)
            ? result.collection.fields
            : []
        );
        setValues(
          recordId && result?.rows?.[0] ? { ...result.rows[0] } : {}
        );
      })
      .catch((reason) => {
        if (!cancelled) {
          setError(
            reason instanceof Error ? reason.message : "Could not load the form."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [collection, context, recordId]);

  const submit = async () => {
    if (!collection) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await post(context, "data_record_save", {
        collection,
        id: recordId || undefined,
        values,
      });
      setSaved(true);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "The record could not be saved."
      );
    } finally {
      setBusy(false);
    }
  };

  if (!collection) {
    return (
      <section className="border border-border bg-background p-3 text-sm text-muted-foreground">
        Choose a collection for this form.
      </section>
    );
  }

  return (
    <section className="grid gap-3 border border-border bg-background p-3">
      {fields.map((field) => {
        const value = values[field.name];
        const disabled = busy || field.readonly;
        const inputId = `form-${collection}-${field.name}`;
        if (field.type === "boolean" || field.interface === "toggle") {
          return (
            <label key={field.name} className="flex items-center gap-2 text-sm">
              <input
                id={inputId}
                type="checkbox"
                checked={value === true}
                disabled={disabled}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [field.name]: event.target.checked,
                  }))
                }
              />
              {field.label || field.name}
            </label>
          );
        }
        if (field.type === "select" || field.interface === "dropdown") {
          const choices = Array.isArray(field.options?.choices)
            ? (field.options?.choices as Array<Record<string, unknown>>)
            : [];
          return (
            <label key={field.name} className="grid gap-1">
              <span className="text-xs text-muted-foreground">
                {field.label || field.name}
              </span>
              <select
                id={inputId}
                value={String(value ?? "")}
                disabled={disabled}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [field.name]: event.target.value,
                  }))
                }
                className="h-9 rounded-lg border border-border bg-control px-3 text-sm"
              >
                <option value="">—</option>
                {choices.map((choice) => (
                  <option
                    key={String(choice.value)}
                    value={String(choice.value)}
                  >
                    {String(choice.text ?? choice.value)}
                  </option>
                ))}
              </select>
            </label>
          );
        }
        if (field.type === "text" || field.interface === "textarea") {
          return (
            <label key={field.name} className="grid gap-1">
              <span className="text-xs text-muted-foreground">
                {field.label || field.name}
              </span>
              <textarea
                id={inputId}
                value={String(value ?? "")}
                disabled={disabled}
                rows={3}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [field.name]: event.target.value,
                  }))
                }
                className="rounded-lg border border-border bg-control p-2 text-sm"
              />
            </label>
          );
        }
        const numeric =
          field.type === "integer" ||
          field.type === "decimal" ||
          field.interface === "number" ||
          field.interface === "currency";
        return (
          <label key={field.name} className="grid gap-1">
            <span className="text-xs text-muted-foreground">
              {field.label || field.name}
            </span>
            <Input
              id={inputId}
              type={numeric ? "number" : "text"}
              value={String(value ?? "")}
              disabled={disabled}
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  [field.name]: numeric
                    ? Number(event.target.value)
                    : event.target.value,
                }))
              }
              className="h-9"
            />
          </label>
        );
      })}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {saved ? (
        <p className="text-xs text-muted-foreground">Saved.</p>
      ) : null}
      <Button type="button" onClick={() => void submit()} disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : null}
        {text(props.submit_label, "Save")}
      </Button>
    </section>
  );
}
