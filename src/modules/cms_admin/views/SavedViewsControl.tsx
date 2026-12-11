"use client";

import { useCallback, useEffect, useState } from "react";
import { Bookmark, Loader2, Plus, Save, Trash2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cms_call } from "./ui";

export interface SavedView {
  id: string;
  collection: string;
  name: string;
  filters: unknown;
  sort: unknown;
  columns: string[];
  layout: string;
  visibility: "private" | "shared" | "role";
  role_id: number | null;
  user_id: number | null;
  created_at: number;
  updated_at: number;
}

export interface SavedViewSnapshot {
  filters: unknown;
  sort: unknown;
  columns: string[];
  layout: string;
}

interface SavedViewsControlProps {
  collection: string;
  current: SavedViewSnapshot;
  onApply: (view: SavedView) => void;
}

export function SavedViewsControl({
  collection,
  current,
  onApply,
}: SavedViewsControlProps) {
  const { confirm, dialog } = useConfirm();
  const [views, setViews] = useState<SavedView[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [visibility, setVisibility] = useState<"private" | "shared">("private");

  const load = useCallback(async () => {
    if (!collection) return;
    setLoading(true);
    try {
      const result = await cms_call<{ views: SavedView[] }>("data_views_list", {
        collection,
      });
      const next = Array.isArray(result.views) ? result.views : [];
      setViews(next);
      setSelectedId((currentId) =>
        next.some((view) => view.id === currentId) ? currentId : ""
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load saved views."
      );
    } finally {
      setLoading(false);
    }
  }, [collection]);

  useEffect(() => {
    setSelectedId("");
    void load();
  }, [load]);

  const selected = views.find((view) => view.id === selectedId) ?? null;

  const apply = (view: SavedView) => {
    setSelectedId(view.id);
    onApply(view);
  };

  const openSave = () => {
    setName(selected?.name ? `${selected.name} copy` : "New view");
    setVisibility(selected?.visibility === "shared" ? "shared" : "private");
    setDialogOpen(true);
  };

  const save = useCallback(
    async (existing?: SavedView) => {
      const viewName = existing?.name ?? name.trim();
      if (!viewName) {
        toast.error("Give the view a name.");
        return;
      }
      setSaving(true);
      try {
        await cms_call("data_view_save", {
          id: existing?.id,
          collection,
          name: viewName,
          filters: current.filters,
          sort: current.sort,
          columns: current.columns,
          layout: current.layout,
          visibility: existing?.visibility ?? visibility,
        });
        toast.success(existing ? "Saved view updated." : "Saved view created.");
        setDialogOpen(false);
        await load();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not save the view."
        );
      } finally {
        setSaving(false);
      }
    },
    [collection, current.columns, current.filters, current.layout, current.sort, load, name, visibility]
  );

  const remove = useCallback(async () => {
    if (!selected) return;
    const approved = await confirm({
      title: "Delete saved view?",
      description: `“${selected.name}” will be removed for everyone who can see it.`,
      confirmLabel: "Delete",
      tone: "destructive",
    });
    if (!approved) return;
    try {
      await cms_call("data_view_delete", { id: selected.id });
      toast.success("Saved view deleted.");
      setSelectedId("");
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not delete the view."
      );
    }
  }, [confirm, load, selected]);

  return (
    <section className="space-y-3 border-b border-border pb-4">
      {dialog}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bookmark className="size-4 text-muted-foreground" />
          <span className="text-sm font-semibold">Saved views</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Save current view"
          title="Save current view"
          onClick={openSave}
        >
          <Plus className="size-3.5" />
        </Button>
      </div>

      <div className="flex gap-1.5">
        <Select
          value={selectedId}
          onValueChange={(value) => {
            const view = views.find((entry) => entry.id === value);
            if (view) apply(view);
          }}
        >
          <SelectTrigger className="h-9 flex-1">
            <SelectValue placeholder={loading ? "Loading…" : "Apply a view"} />
          </SelectTrigger>
          <SelectContent>
            {views.length === 0 ? (
              <SelectItem value="__none" disabled>
                No saved views
              </SelectItem>
            ) : (
              views.map((view) => (
                <SelectItem key={view.id} value={view.id}>
                  {view.name}
                  {view.visibility === "shared" ? " · shared" : ""}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
        {loading ? <Loader2 className="mt-2 size-4 animate-spin" /> : null}
      </div>

      {selected ? (
        <div className="flex gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={() => void save(selected)}
            disabled={saving}
          >
            <Save className="size-3.5" />
            Update
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Delete saved view"
            title="Delete saved view"
            onClick={() => void remove()}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ) : null}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save</DialogTitle>

          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3">
              <Label htmlFor="saved-view-name">Name</Label>
              <Input
                id="saved-view-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Open invoices"
                maxLength={80}
              />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="saved-view-visibility">Visibility</Label>
              <Select
                value={visibility}
                onValueChange={(value) =>
                  setVisibility(value === "shared" ? "shared" : "private")
                }
              >
                <SelectTrigger id="saved-view-visibility">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="private">Only me</SelectItem>
                  <SelectItem value="shared">Everyone with collection access</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
