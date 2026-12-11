"use client";

import { useCallback, useState } from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CmsField } from "@/modules/cms/cms-types";
import {
  CmsFieldForm,
  default_value_for_field,
} from "@/modules/cms_admin/views/field-inputs";
import { PublicMediaField } from "./public-media-field";

export function PublicForm({
  token,
  fields,
  collectionLabel,
  formName,
  settings = {},
}: {
  token: string;
  fields: CmsField[];
  collectionLabel: string;
  formName: string;
  settings?: Record<string, unknown>;
}) {
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(
      fields.map((field) => [field.name, default_value_for_field(field)])
    )
  );
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const mediaFields = fields.filter(
    (field) =>
      field.interface === "image" ||
      field.interface === "file" ||
      field.interface === "files"
  );
  const textFields = fields.filter(
    (field) => !mediaFields.some((media) => media.name === field.name)
  );

  const submit = useCallback(async () => {
    setSaving(true);
    setError("");
    try {
      const payload = Object.fromEntries(
        fields
          .filter((field) => !field.readonly)
          .map((field) => [field.name, values[field.name]])
          .filter(([, value]) => value !== undefined)
      );
      const response = await fetch("/api/xhr/public_forms/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          values: { ...payload, __hp: "" },
        }),
      });
      const envelope = (await response.json()) as {
        status?: string;
        message?: string;
      };
      if (!response.ok || envelope.status === "error") {
        throw new Error(envelope.message || "The form could not be submitted.");
      }
      setDone(true);
      const successUrl = String(settings.success_url ?? "");
      if (successUrl) {
        window.location.href = successUrl;
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "The form could not be submitted."
      );
    } finally {
      setSaving(false);
    }
  }, [fields, settings, token, values]);

  if (done) {
    return (
      <div className="bg-background p-8 text-center">
        <CheckCircle2 className="mx-auto size-10 text-success" />
        <h2 className="mt-4 text-xl font-semibold">Thank you</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {String(
            settings.success_message ??
              "Your response was submitted successfully."
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="bg-background p-5 sm:p-8">
      <div className="mb-6">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {collectionLabel}
        </p>
        <h1 className="mt-1 text-2xl font-semibold">
          {String(settings.title ?? formName)}
        </h1>
        {settings.description ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {String(settings.description)}
          </p>
        ) : null}
      </div>
      <CmsFieldForm
        fields={textFields}
        values={values}
        onChange={(name, value) =>
          setValues((current) => ({ ...current, [name]: value }))
        }
        disabled={saving}
      />
      {mediaFields.length > 0 ? (
        <div className="mt-5 space-y-4 border-t border-border pt-5">
          {mediaFields.map((field) => (
            <PublicMediaField
              key={field.name}
              token={token}
              field={field}
              value={values[field.name]}
              onChange={(name, value) =>
                setValues((current) => ({ ...current, [name]: value }))
              }
            />
          ))}
        </div>
      ) : null}
      <input
        type="text"
        name="__hp"
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />
      {error ? (
        <p className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex justify-end">
        <Button onClick={() => void submit()} disabled={saving}>
          {saving ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
          {saving ? "Submitting…" : String(settings.submit_label ?? "Submit")}
        </Button>
      </div>
    </div>
  );
}
