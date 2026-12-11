"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import type { ExtensionContext } from "@/modules/app_runtime/extensions";

interface Deal {
  id: string | number;
  name?: string;
  stage?: string;
  amount?: number | string;
  owner_id?: number | string;
  account_id?: string | number;
}

const STAGES = ["qualification", "proposal", "negotiation", "won", "lost"];

async function api<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: { Accept: "application/json" } });
  const body = (await response.json().catch(() => null)) as
    | { data?: T; error?: string }
    | null;
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status}).`);
  return body?.data as T;
}

async function write(path: string, values: Record<string, unknown>): Promise<Deal> {
  const response = await fetch(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(values),
  });
  const body = (await response.json().catch(() => null)) as
    | { data?: Deal; error?: string }
    | null;
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status}).`);
  return body?.data as Deal;
}

export default function CrmPipeline(_ctx: ExtensionContext) {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [dragId, setDragId] = useState<string | number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api<Deal[]>("/api/v1/cms/items/crm_deals?limit=500");
      setDeals(rows);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load the pipeline.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const grouped = useMemo(() => {
    const map: Record<string, Deal[]> = {};
    for (const stage of STAGES) map[stage] = [];
    for (const deal of deals) {
      const stage = String(deal.stage ?? "qualification");
      (map[stage] ??= []).push(deal);
    }
    return map;
  }, [deals]);

  const move = useCallback(
    async (dealId: string | number, stage: string) => {
      const deal = deals.find((entry) => String(entry.id) === String(dealId));
      if (!deal || deal.stage === stage) return;
      const previous = deal.stage;
      setDeals((current) =>
        current.map((entry) =>
          String(entry.id) === String(dealId) ? { ...entry, stage } : entry
        )
      );
      try {
        await write(`/api/v1/cms/items/crm_deals/${encodeURIComponent(String(dealId))}`, {
          stage,
        });
      } catch (error) {
        setDeals((current) =>
          current.map((entry) =>
            String(entry.id) === String(dealId) ? { ...entry, stage: previous } : entry
          )
        );
        toast.error(error instanceof Error ? error.message : "Could not move the deal.");
      }
    },
    [deals]
  );

  const total = (stage: string) =>
    (grouped[stage] ?? []).reduce((sum, deal) => sum + Number(deal.amount ?? 0), 0);

  return (
    <section className="space-y-4">
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading pipeline…
        </div>
      ) : null}
      <div className="grid gap-3 overflow-x-auto lg:grid-cols-5">
        {STAGES.map((stage) => (
          <div
            key={stage}
            className="min-w-56 space-y-2 bg-background p-3"
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (dragId !== null) void move(dragId, stage);
              setDragId(null);
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold capitalize">{stage}</h3>
              <Badge variant="outline" className="rounded-md text-xs">
                {grouped[stage]?.length ?? 0}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {Number(total(stage)).toLocaleString()}
            </p>
            <div className="space-y-2">
              {(grouped[stage] ?? []).map((deal) => (
                <div
                  key={String(deal.id)}
                  draggable
                  onDragStart={() => setDragId(deal.id)}
                  className="cursor-grab rounded-lg border border-border bg-background p-3 text-sm"
                >
                  <p className="font-medium">{String(deal.name ?? deal.id)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {Number(deal.amount ?? 0).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
