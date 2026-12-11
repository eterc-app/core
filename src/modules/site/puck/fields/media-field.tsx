"use client";

import { useCallback, useState } from "react";
import type { CustomFieldRender } from "@puckeditor/core";

interface MediaAsset {
  id: string;
  url: string;
  thumbnail_url?: string;
  name: string;
}

export const MediaField: CustomFieldRender<string> = ({
  value,
  onChange,
  readOnly,
}) => {
  const [open, setOpen] = useState(false);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/xhr/media/list_upload_assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const envelope = (await response.json().catch(() => null)) as
        | { status?: string; data?: { assets?: MediaAsset[] }; message?: string }
        | null;
      if (!response.ok || envelope?.status === "error") {
        throw new Error(envelope?.message || "Could not load media.");
      }
      setAssets(envelope?.data?.assets ?? []);
      setOpen(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load media.");
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <input
          type="text"
          value={value ?? ""}
          readOnly={readOnly}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 min-w-0 flex-1 rounded-md border border-border bg-control px-2 text-sm"
          aria-label="Media URL"
        />
        <button
          type="button"
          onClick={() => void load()}
          disabled={readOnly || loading}
          className="h-9 shrink-0 rounded-md border border-border bg-control px-3 text-sm"
        >
          {loading ? "…" : "Media"}
        </button>
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            disabled={readOnly}
            className="h-9 shrink-0 rounded-md border border-border bg-control px-2 text-sm"
            aria-label="Clear media"
          >
            ×
          </button>
        ) : null}
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={value}
          alt=""
          className="h-20 w-full rounded-md border border-border object-cover"
        />
      ) : null}
      {open ? (
        <div className="max-h-60 overflow-auto rounded-md border border-border bg-background p-2">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium">Media</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-muted-foreground"
            >
              Hide
            </button>
          </div>
          {assets.length === 0 ? (
            <p className="p-3 text-xs text-muted-foreground">No media assets.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {assets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => {
                    onChange(asset.url);
                    setOpen(false);
                  }}
                  className="overflow-hidden rounded-md border border-border bg-control text-left"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={asset.thumbnail_url || asset.url}
                    alt={asset.name}
                    className="h-16 w-full object-cover"
                  />
                  <span className="block truncate px-1 py-1 text-2xs">
                    {asset.name}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
