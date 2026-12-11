"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cms_call } from "./ui";

interface CapabilityCatalogItem {
  id: string;
  title: string;
  pack: string;
  writes: boolean;
  input_fields: Array<{ key: string; label: string; type?: string; required?: boolean }>;
}

export function CapabilityRunner({
  appId,
  pages,
}: {
  appId: string;
  pages: Array<{ slug: string; name: string }>;
}) {
  const [capabilities, setCapabilities] = useState<CapabilityCatalogItem[]>([]);
  const [capability, setCapability] = useState("");
  const [pageSlug, setPageSlug] = useState(pages[0]?.slug ?? "");
  const [input, setInput] = useState("{}");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [output, setOutput] = useState("");

  useEffect(() => {
    let cancelled = false;
    void cms_call<{ capabilities: CapabilityCatalogItem[] }>(
      "app_capability_catalog"
    )
      .then((result) => {
        if (cancelled) return;
        setCapabilities(Array.isArray(result.capabilities) ? result.capabilities : []);
      })
      .catch(() => {
        if (!cancelled) setCapabilities([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = capabilities.find((entry) => entry.id === capability);

  const run = async () => {
    setBusy(true);
    setError("");
    setOutput("");
    try {
      let parsed: unknown = {};
      try {
        parsed = input.trim() ? JSON.parse(input) : {};
      } catch {
        throw new Error("Input must be valid JSON.");
      }
      const result = await cms_call<unknown>("app_capability_test", {
        id: appId,
        page_slug: pageSlug,
        capability,
        input: parsed,
      });
      setOutput(JSON.stringify(result, null, 2));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The capability failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-3 border-t border-border pt-3">
      <div>
        <p className="text-sm font-medium text-foreground">Test capability</p>
        <p className="text-xs text-muted-foreground">
          Run a capability against this app without leaving the builder.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-3">
          <Label htmlFor="capability-test-target">Capability</Label>
          <Select
            value={capability}
            onValueChange={(value) => {
              setCapability(value);
              const item = capabilities.find((entry) => entry.id === value);
              const example: Record<string, unknown> = {};
              for (const field of item?.input_fields ?? []) {
                if (field.required) {
                  example[field.key] =
                    field.type === "json"
                      ? []
                      : field.type === "number"
                        ? 0
                        : "";
                }
              }
              setInput(JSON.stringify(example, null, 2));
            }}
          >
            <SelectTrigger id="capability-test-target" className="w-full">
              <SelectValue placeholder="Choose a capability" />
            </SelectTrigger>
            <SelectContent>
              {capabilities.map((entry) => (
                <SelectItem key={entry.id} value={entry.id}>
                  {entry.pack} · {entry.title}
                  {entry.writes ? " · write" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-3">
          <Label htmlFor="capability-test-page">Page</Label>
          <Select value={pageSlug} onValueChange={setPageSlug}>
            <SelectTrigger id="capability-test-page" className="w-full">
              <SelectValue placeholder="Choose a page" />
            </SelectTrigger>
            <SelectContent>
              {pages.map((page) => (
                <SelectItem key={page.slug} value={page.slug}>
                  {page.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {selected?.input_fields.length ? (
        <div className="grid gap-1 text-xs text-muted-foreground">
          {selected.input_fields.map((field) => (
            <span key={field.key}>
              {field.label}
              {field.required ? " *" : ""}
            </span>
          ))}
        </div>
      ) : null}
      <div className="grid gap-3">
        <Label htmlFor="capability-test-input">Input JSON</Label>
        <Textarea
          id="capability-test-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          className="min-h-32 font-mono text-xs"
        />
      </div>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          onClick={() => void run()}
          disabled={busy || !capability}
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : null}
          Run
        </Button>
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {output ? (
        <pre className="app-scrollbar max-h-48 overflow-auto border border-border bg-background p-2 text-xs">
          {output}
        </pre>
      ) : null}
    </div>
  );
}
