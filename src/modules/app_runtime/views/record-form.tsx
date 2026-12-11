"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { CmsCollectionWithFields, CmsField } from "@/modules/cms/cms-types";
import {
  CmsFieldForm,
  default_value_for_field,
} from "@/modules/cms_admin/views/field-inputs";
import {
  CmsCallProvider,
  type CmsCallFn,
} from "@/modules/cms_admin/views/field-inputs/call-context";

export interface AppRecordFormProps {
  appSlug: string;
  collection: string;
  primaryKey: string;
  fields: CmsField[];
  record: Record<string, unknown>;
  mode: "create" | "update";
  collections: CmsCollectionWithFields[];
  listPageSlug: string;
  detailPageSlug: string;
  pageSlug?: string;
  csrfToken: string;
  /** Portal forms use the portal controller and omit staff-only fields. */
  audience?: "staff" | "portal";
  preview?: boolean;
}

interface AppCallEnvelope<T> {
  status?: string;
  data?: T;
  message?: string;
}

interface ApiEnvelope {
  data?: Record<string, unknown>;
  error?: string;
}

export function AppRecordForm({
  appSlug,
  collection,
  primaryKey,
  fields,
  record,
  mode,
  collections,
  listPageSlug,
  detailPageSlug,
  pageSlug,
  csrfToken,
  audience = "staff",
  preview = false,
}: AppRecordFormProps) {
  const portal = audience === "portal";
  const router = useRouter();
  const basePath = portal ? `/portal/${appSlug}` : `/app/${appSlug}`;
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(
      fields.map((field) => [
        field.name,
        record[field.name] ?? default_value_for_field(field),
      ])
    )
  );
  const [saving, setSaving] = useState(false);

  const appCall = useMemo<CmsCallFn>(
    () =>
      async <T,>(method: string, payload: Record<string, unknown> = {}) => {
        const response = await fetch(
          portal
            ? `/api/xhr/portal/${method}`
            : `/api/xhr/app_runtime/${method}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-et-csrf": csrfToken,
            },
            body: JSON.stringify(payload),
          }
        );
        let envelope: AppCallEnvelope<T> | null = null;
        try {
          envelope = (await response.json()) as AppCallEnvelope<T>;
        } catch {
          envelope = null;
        }
        if (!response.ok || envelope?.status === "error") {
          throw new Error(
            envelope?.message || `The request failed (HTTP ${response.status}).`
          );
        }
        return envelope?.data as T;
      },
    [csrfToken, portal]
  );

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const payload = Object.fromEntries(
        fields
          .filter((field) => !field.readonly)
          .map((field) => [field.name, values[field.name]])
          .filter(([, value]) => value !== undefined)
      );
      const id = record[primaryKey];
      let saved: Record<string, unknown> = {};
      let key = id;
      if (portal) {
        const response = await fetch("/api/xhr/portal/data_record_save", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-et-csrf": csrfToken,
          },
          body: JSON.stringify({
            app: appSlug,
            page: pageSlug,
            collection,
            id: mode === "update" ? id : null,
            values: payload,
          }),
        });
        let bodyValue: ApiEnvelope | null = null;
        try {
          bodyValue = (await response.json()) as ApiEnvelope;
        } catch {
          bodyValue = null;
        }
        if (!response.ok || bodyValue?.error) {
          throw new Error(
            bodyValue?.error || `Could not save (HTTP ${response.status}).`
          );
        }
        saved = bodyValue?.data ?? {};
        key = saved[primaryKey] ?? id;
      } else {
        saved =
          (await appCall<Record<string, unknown>>("data_record_save", {
            app: appSlug,
            page: pageSlug,
            collection,
            id: mode === "update" ? id : null,
            values: payload,
          })) ?? {};
        key = saved[primaryKey] ?? id;
      }
      const junctionFields = fields.filter(
        (field) => field.interface === "many_to_many_junction"
      );
      if (!portal && key !== undefined) {
        for (const field of junctionFields) {
          const ids = Array.isArray(values[field.name])
            ? (values[field.name] as unknown[]).map(String)
            : [];
          await appCall("data_relation_save", {
            parent_collection: collection,
            parent_id: key,
            field: field.name,
            ids,
          });
        }
      }
      const target =
        detailPageSlug && key !== undefined
          ? `${basePath}/${detailPageSlug}?id=${encodeURIComponent(
              String(key)
            )}${preview ? "&preview=1" : ""}`
          : `${basePath}/${listPageSlug}${preview ? "?preview=1" : ""}`;
      router.push(target);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save the record."
      );
    } finally {
      setSaving(false);
    }
  }, [
    appSlug,
    basePath,
    collection,
    csrfToken,
    detailPageSlug,
    fields,
    listPageSlug,
    mode,
    pageSlug,
    portal,
    primaryKey,
    record,
    router,
    values,
    preview,
    appCall,
  ]);

  return (
    <CmsCallProvider call={appCall}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`${basePath}/${listPageSlug}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm"
          >
            <ArrowLeft className="size-3.5" />
            Back
          </Link>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {mode === "update" ? "Save" : "Create"}
          </Button>
        </div>

        <div className="bg-background p-4 sm:p-6">
          <CmsFieldForm
            fields={fields}
            values={values}
            onChange={(name, value) =>
              setValues((current) => ({ ...current, [name]: value }))
            }
            disabled={saving}
            collections={collections}
            media={
              portal
                ? undefined
                : {
                    csrfToken,
                    uploadUrl: "/api/media/upload",
                    apiRoot: "/api/xhr/media",
                  }
            }
          />
        </div>
      </div>
    </CmsCallProvider>
  );
}
