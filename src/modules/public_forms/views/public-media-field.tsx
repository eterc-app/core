"use client";

import { useCallback, useRef, useState } from "react";
import { Loader2, Paperclip, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { CmsField } from "@/modules/cms/cms-types";

interface UploadTarget {
  url: string;
  method: "PUT" | "POST";
  headers?: Record<string, string>;
  fields?: Record<string, string>;
}

interface UploadInit {
  asset: { id: string; original_name?: string };
  upload: UploadTarget;
}

interface UploadedAsset {
  url: string;
  file?: string;
  title?: string;
  thumbnail_url?: string;
  original_name?: string;
}

async function post(method: string, body: Record<string, unknown>) {
  const response = await fetch(`/api/xhr/public_forms/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const envelope = (await response.json().catch(() => null)) as
    | { status?: string; data?: unknown; message?: string }
    | null;
  if (!response.ok || envelope?.status === "error") {
    throw new Error(
      envelope?.message || `The request failed (HTTP ${response.status}).`
    );
  }
  return envelope?.data;
}

async function send_bytes(target: UploadTarget, file: File): Promise<void> {
  const headers = new Headers(target.headers ?? {});
  if (target.fields) {
    const body = new FormData();
    for (const [name, value] of Object.entries(target.fields)) {
      body.append(name, value);
    }
    body.append("file", file);
    const response = await fetch(target.url, {
      method: target.method,
      headers,
      body,
    });
    if (!response.ok) throw new Error(`Upload failed (HTTP ${response.status}).`);
    return;
  }
  const response = await fetch(target.url, {
    method: target.method,
    headers,
    body: file,
  });
  if (!response.ok) throw new Error(`Upload failed (HTTP ${response.status}).`);
}

function current_name(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return String(object.url ?? object.file ?? object.title ?? "");
  }
  return "";
}

export function PublicMediaField({
  token,
  field,
  value,
  onChange,
}: {
  token: string;
  field: CmsField;
  value: unknown;
  onChange: (name: string, value: unknown) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const isImage = field.interface === "image";
  const preview = current_name(value);

  const upload = useCallback(
    async (file: File) => {
      setBusy(true);
      try {
        const init = (await post("asset_init", {
          token,
          kind: isImage ? "image" : "file",
          name: file.name,
          content_type: file.type,
          size: file.size,
        })) as UploadInit;
        if (!init?.upload?.url || !init?.asset?.id) {
          throw new Error("The upload service did not return a target.");
        }
        await send_bytes(init.upload, file);
        const complete = (await post("asset_complete", {
          token,
          asset_id: init.asset.id,
        })) as { asset?: UploadedAsset } | UploadedAsset;
        const asset =
          complete && typeof complete === "object" && "asset" in complete
            ? complete.asset
            : (complete as UploadedAsset);
        if (!asset?.url) throw new Error("The upload did not complete.");
        onChange(field.name, {
          url: asset.url,
          file: asset.file ?? asset.url,
          title: asset.title ?? asset.original_name ?? file.name,
          thumbnail_url: asset.thumbnail_url ?? asset.url,
        });
        toast.success(isImage ? "Image uploaded." : "File uploaded.");
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "The upload failed."
        );
      } finally {
        setBusy(false);
        if (input.current) input.current.value = "";
      }
    },
    [field.name, isImage, onChange, token]
  );

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">
        {field.label || field.name}
        {field.required ? <span className="text-destructive"> *</span> : null}
      </label>
      {preview ? (
        <div className="flex items-center gap-3 rounded-lg border border-border p-3">
          {isImage && preview.startsWith("/") ? (
            <img src={preview} alt="" className="size-16 rounded object-cover" />
          ) : (
            <Paperclip className="size-5 text-muted-foreground" />
          )}
          <span className="min-w-0 flex-1 truncate text-sm">{preview}</span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Remove upload"
            onClick={() => onChange(field.name, null)}
            disabled={busy}
          >
            <X className="size-4" />
          </Button>
        </div>
      ) : null}
      <input
        ref={input}
        type="file"
        className="sr-only"
        accept={isImage ? "image/jpeg,image/png,image/gif,image/webp" : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => input.current?.click()}
        disabled={busy}
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Upload className="size-4" />
        )}
        {preview ? "Replace" : "Upload"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Files are private and shared only with the form owner.
      </p>
    </div>
  );
}
