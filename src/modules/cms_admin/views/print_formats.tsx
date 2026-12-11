"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ExternalLink,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/ConfirmDialog";
import { PageActions } from "@/components/app/PageActions";
import {
  PageActionsPortal,
  PageSidebarPortal,
  useSetNavbarMeta,
} from "@/components/app/PageActionsSlot";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import type { EtViewProps } from "@/engine/views-registry";
import type { CmsCollectionWithFields } from "@/modules/cms/cms-types";
import type { CmsPrintFormat } from "@/modules/reports/print-store";
import { PageSidebarNav } from "./PageSidebarNav";
import { EmptyState, cms_call } from "./ui";

interface PrintState {
  formats: CmsPrintFormat[];
  collections: CmsCollectionWithFields[];
}

export default function PrintFormatsBuilder(_props: EtViewProps) {
  useSetNavbarMeta(useMemo(() => ({ pageSidebar: true }), []));

  const { confirm, dialog } = useConfirm();
  const [state, setState] = useState<PrintState>({ formats: [], collections: [] });
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCollection, setNewCollection] = useState("");
  const [previewKey, setPreviewKey] = useState("");

  const [name, setName] = useState("");
  const [collection, setCollection] = useState("");
  const [body, setBody] = useState("");
  const [css, setCss] = useState("");
  const [titleTemplate, setTitleTemplate] = useState("");
  const [status, setStatus] = useState("active");

  const selected = useMemo(
    () => state.formats.find((format) => format.id === selectedId) ?? null,
    [selectedId, state.formats]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const loaded = await cms_call<PrintState>("print_formats_state");
      setState({
        formats: Array.isArray(loaded.formats) ? loaded.formats : [],
        collections: Array.isArray(loaded.collections) ? loaded.collections : [],
      });
      setSelectedId((current) =>
        loaded.formats.some((format) => format.id === current)
          ? current
          : loaded.formats[0]?.id ?? ""
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load print formats."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selected) return;
    setName(selected.name);
    setCollection(selected.collection);
    setBody(selected.body);
    setCss(selected.css);
    setTitleTemplate(String(selected.settings.title ?? ""));
    setStatus(selected.status);
  }, [selected]);

  const create = useCallback(async () => {
    if (!newName.trim() || !newCollection) {
      toast.error("Enter a name and collection.");
      return;
    }
    setBusy(true);
    try {
      const created = await cms_call<CmsPrintFormat>("print_format_create", {
        name: newName,
        collection: newCollection,
      });
      toast.success("Print format created.");
      setDialogOpen(false);
      setNewName("");
      setNewCollection("");
      await load();
      setSelectedId(created.id);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not create the format."
      );
    } finally {
      setBusy(false);
    }
  }, [load, newCollection, newName]);

  const save = useCallback(async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await cms_call("print_format_update", {
        id: selected.id,
        name,
        collection,
        body,
        css,
        status,
        settings: { title: titleTemplate },
      });
      toast.success("Print format saved.");
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save the format."
      );
    } finally {
      setBusy(false);
    }
  }, [body, collection, css, load, name, selected, status, titleTemplate]);

  const remove = useCallback(async () => {
    if (!selected) return;
    const approved = await confirm({
      title: "Delete print format?",
      description: `“${selected.name}” will be removed.`,
      confirmLabel: "Delete",
      tone: "destructive",
    });
    if (!approved) return;
    setBusy(true);
    try {
      await cms_call("print_format_delete", { id: selected.id });
      toast.success("Print format deleted.");
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not delete the format."
      );
    } finally {
      setBusy(false);
    }
  }, [confirm, load, selected]);

  const preview = useCallback(async () => {
    if (!selected) return;
    if (!previewKey.trim()) {
      toast.error("Enter a record key to preview.");
      return;
    }
    setBusy(true);
    try {
      const result = await cms_call<{ path: string }>("print_format_preview", {
        id: selected.id,
        collection,
        key: previewKey,
      });
      window.open(result.path, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not open the preview."
      );
    } finally {
      setBusy(false);
    }
  }, [collection, previewKey, selected]);

  const pageSidebar = (
    <PageSidebarNav
      title="Print formats"
      count={state.formats.length}
      emptyText="No print formats yet."
      items={state.formats.map((format) => ({
        id: format.id,
        label: format.name,
        icon: <Printer className="size-3.5" strokeWidth={1.75} />,
        active: format.id === selectedId,
        onSelect: () => setSelectedId(format.id),
      }))}
      footer={
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full justify-start rounded-lg"
          onClick={() => setDialogOpen(true)}
        >
          <Plus className="size-3.5" />
          New
        </Button>
      }
    />
  );

  return (
    <div className="app-page">
      {dialog}
      <PageActionsPortal>
        <PageActions
          items={[
            {
              label: "Refresh",
              icon: <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} />,
              disabled: loading,
              onSelect: () => void load(),
            },
          ]}
        />
      </PageActionsPortal>

      <PageSidebarPortal>{pageSidebar}</PageSidebarPortal>
      <div className="md:hidden">{pageSidebar}</div>

      <section className="min-w-0">
          {!selected ? (
            <EmptyState
              icon={<Printer className="size-5" />}
              title="Select a print format"
            />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 bg-background p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold">{selected.name}</h2>
                    <Badge variant="outline" className="rounded-md font-mono text-xs">
                      {selected.slug}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {selected.collection}
                  </p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => void remove()} disabled={busy}>
                  <Trash2 className="size-4" />
                </Button>
              </div>

              <div className="grid gap-4 bg-background p-4 sm:grid-cols-2">
                <div className="grid gap-3">
                  <Label htmlFor="print-name">Name</Label>
                  <Input id="print-name" value={name} onChange={(event) => setName(event.target.value)} />
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="print-collection">Collection</Label>
                  <Select value={collection} onValueChange={setCollection}>
                    <SelectTrigger id="print-collection"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {state.collections.map((entry) => (
                        <SelectItem key={entry.name} value={entry.name}>
                          {entry.label || entry.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="print-title">Title template</Label>
                  <Input
                    id="print-title"
                    value={titleTemplate}
                    onChange={(event) => setTitleTemplate(event.target.value)}
                    placeholder="Invoice {{ invoice_no }}"
 />
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="print-status">Status</Label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger id="print-status"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-3 sm:col-span-2">
                  <Label htmlFor="print-body">HTML template</Label>
                  <Textarea
                    id="print-body"
                    rows={14}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    className="font-mono text-xs"
 />
                </div>
                <div className="grid gap-3 sm:col-span-2">
                  <Label htmlFor="print-css">CSS</Label>
                  <Textarea
                    id="print-css"
                    rows={10}
                    value={css}
                    onChange={(event) => setCss(event.target.value)}
                    className="font-mono text-xs"
 />
                </div>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex items-end gap-2">
                  <div className="grid gap-3">
                    <Label htmlFor="print-preview-key">Record key</Label>
                    <Input
                      id="print-preview-key"
                      value={previewKey}
                      onChange={(event) => setPreviewKey(event.target.value)}
                      placeholder="Preview record ID"
                      className="w-48"
 />
                  </div>
                  <Button variant="outline" onClick={() => void preview()} disabled={busy}>
                    <ExternalLink className="size-4" />
                    Preview
                  </Button>
                </div>
                <Button onClick={() => void save()} disabled={busy}>
                  Save
                </Button>
              </div>
            </div>
          )}
        </section>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New print format</DialogTitle>

          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3">
              <Label htmlFor="new-print-name">Name</Label>
              <Input id="new-print-name" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Invoice" />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="new-print-collection">Collection</Label>
              <Select value={newCollection} onValueChange={setNewCollection}>
                <SelectTrigger id="new-print-collection"><SelectValue placeholder="Choose a collection" /></SelectTrigger>
                <SelectContent>
                  {state.collections.map((entry) => (
                    <SelectItem key={entry.name} value={entry.name}>{entry.label || entry.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => void create()} disabled={busy}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
