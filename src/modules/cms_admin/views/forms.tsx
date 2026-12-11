"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ClipboardList,
  ExternalLink,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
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
import type { CmsPublicForm } from "@/modules/cms/cms-forms";
import { EmptyState, cms_call } from "./ui";
import { PageSidebarNav } from "./PageSidebarNav";

interface FormsState {
  forms: CmsPublicForm[];
  collections: CmsCollectionWithFields[];
}

interface Submission {
  id: string;
  record_key: string | null;
  status: string;
  ip: string | null;
  created_at: number;
  payload: unknown;
}

function format_date(value: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value * 1000));
}

export default function FormsBuilder(_props: EtViewProps) {
  const { confirm, dialog } = useConfirm();
  const [state, setState] = useState<FormsState>({ forms: [], collections: [] });
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [createDialog, setCreateDialog] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCollection, setNewCollection] = useState("");
  const [link, setLink] = useState<{ url: string; qr: string } | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);

  const [name, setName] = useState("");
  const [fields, setFields] = useState<string[]>([]);
  const [status, setStatus] = useState("active");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [submitLabel, setSubmitLabel] = useState("Submit");
  const [successMessage, setSuccessMessage] = useState("");
  const [successUrl, setSuccessUrl] = useState("");
  const [flowId, setFlowId] = useState("");

  const selected = useMemo(
    () => state.forms.find((form) => form.id === selectedId) ?? null,
    [selectedId, state.forms]
  );
  const collection = useMemo(
    () => state.collections.find((entry) => entry.name === selected?.collection),
    [selected, state.collections]
  );
  useSetNavbarMeta(
    useMemo(
      () => ({
        pageSidebar: true,
        section: "Forms",
        title: selected?.name || "Forms",
      }),
      [selected?.name]
    )
  );
  const eligibleFields = useMemo(
    () =>
      (collection?.fields ?? []).filter(
        (field) =>
          field.type !== "alias" &&
          !field.readonly &&
          !field.hidden &&
          ![
            "formula",
            "rollup",
            "lookup",
            "child_records",
            "many_to_many_junction",
            "reverse_relation",
            "many_to_one",
            "many_to_many",
            "one_to_many",
            "relation",
            "tree_view",
            "collection_item_dropdown",
            "collection_item_dropdown_multiple",
          ].includes(field.interface)
      ),
    [collection]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const loaded = await cms_call<FormsState>("forms_state");
      setState({
        forms: Array.isArray(loaded.forms) ? loaded.forms : [],
        collections: Array.isArray(loaded.collections) ? loaded.collections : [],
      });
      setSelectedId((current) =>
        loaded.forms.some((form) => form.id === current)
          ? current
          : loaded.forms[0]?.id ?? ""
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load forms.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const applyFormFields = useCallback((form: CmsPublicForm) => {
    setName(form.name);
    setFields(form.fields);
    setStatus(form.status);
    setTitle(String(form.settings.title ?? ""));
    setDescription(String(form.settings.description ?? ""));
    setSubmitLabel(String(form.settings.submit_label ?? "Submit"));
    setSuccessMessage(String(form.settings.success_message ?? ""));
    setSuccessUrl(String(form.settings.success_url ?? ""));
    setFlowId(String(form.settings.flow_id ?? ""));
  }, []);

  useEffect(() => {
    if (!selected) return;
    applyFormFields(selected);
    setEditing(false);
    setLink(null);
    setSubmissions([]);
    void cms_call<Submission[]>("form_submissions", { id: selected.id })
      .then(setSubmissions)
      .catch(() => setSubmissions([]));
  }, [applyFormFields, selected]);

  const create = useCallback(async () => {
    if (!newName.trim() || !newCollection) {
      toast.error("Enter a name and collection.");
      return;
    }
    setBusy(true);
    try {
      const created = await cms_call<{
        form: CmsPublicForm;
        url: string;
        qr: string;
      }>("data_form_create", {
        name: newName,
        collection: newCollection,
      });
      toast.success("Public form created.");
      setCreateDialog(false);
      setNewName("");
      setNewCollection("");
      await load();
      setSelectedId(created.form.id);
      setLink({ url: created.url, qr: created.qr });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the form.");
    } finally {
      setBusy(false);
    }
  }, [load, newCollection, newName]);

  const save = useCallback(async (): Promise<boolean> => {
    if (!selected) return false;
    if (fields.length === 0) {
      toast.error("Choose at least one field.");
      return false;
    }
    setBusy(true);
    try {
      await cms_call("form_update", {
        id: selected.id,
        name,
        fields,
        status,
        settings: {
          title,
          description,
          submit_label: submitLabel,
          success_message: successMessage,
          success_url: successUrl,
          flow_id: flowId,
        },
      });
      toast.success("Form saved.");
      setEditing(false);
      await load();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the form.");
      return false;
    } finally {
      setBusy(false);
    }
  }, [
    description,
    fields,
    flowId,
    load,
    name,
    selected,
    status,
    submitLabel,
    successMessage,
    successUrl,
    title,
  ]);

  const cancelEdit = useCallback(() => {
    if (selected) applyFormFields(selected);
    setEditing(false);
  }, [applyFormFields, selected]);

  const rotate = useCallback(async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const result = await cms_call<{ url: string; qr: string }>("form_rotate", {
        id: selected.id,
      });
      setLink({ url: result.url, qr: result.qr });
      toast.success("Public link rotated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not rotate the link.");
    } finally {
      setBusy(false);
    }
  }, [selected]);

  const remove = useCallback(async () => {
    if (!selected) return;
    const approved = await confirm({
      title: "Delete form?",
      description: `“${selected.name}” and its public link will stop working.`,
      confirmLabel: "Delete",
      tone: "destructive",
    });
    if (!approved) return;
    setBusy(true);
    try {
      await cms_call("form_delete", { id: selected.id });
      toast.success("Form deleted.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the form.");
    } finally {
      setBusy(false);
    }
  }, [confirm, load, selected]);

  const setSubmissionStatus = useCallback(
    async (submission: Submission, next: "reviewed" | "spam") => {
      setBusy(true);
      try {
        await cms_call("form_submission_status", {
          id: submission.id,
          status: next,
        });
        setSubmissions((current) =>
          current.map((entry) =>
            entry.id === submission.id ? { ...entry, status: next } : entry
          )
        );
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not update the submission."
        );
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const pageSidebar = (
    <PageSidebarNav
      title="Forms"
      count={state.forms.length}
      emptyText="No forms yet."
      items={state.forms.map((form) => ({
        id: form.id,
        label: form.name,
        icon: <ClipboardList className="size-3.5" strokeWidth={1.75} />,
        active: form.id === selectedId,
        badge: (
          <Badge variant="outline" className="rounded-md text-xs">
            {form.status}
          </Badge>
        ),
        onSelect: () => setSelectedId(form.id),
      }))}
      footer={
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full justify-start rounded-lg"
          onClick={() => setCreateDialog(true)}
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
        {selected ? (
          <>
            {editing ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  title="Save"
                  aria-label="Save"
                  onClick={() => void save()}
                  disabled={busy}
                >
                  <Check className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  title="Cancel"
                  aria-label="Cancel"
                  onClick={cancelEdit}
                  disabled={busy}
                >
                  <X className="size-4" />
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                title="Edit"
                aria-label="Edit"
                onClick={() => setEditing(true)}
                disabled={busy}
              >
                <Pencil className="size-4" />
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              title="Regenerate"
              aria-label="Regenerate"
              onClick={() => void rotate()}
              disabled={busy}
            >
              <QrCode className="size-4" />
            </Button>
          </>
        ) : null}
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
              icon={<QrCode className="size-5" />}
              title="Select a form"
            />
          ) : (
            <div className="space-y-3">
              {link ? (
                <div className="flex flex-wrap items-center gap-3 bg-background p-3">
                  <img src={link.qr} alt="Form QR code" className="size-28 rounded" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Public link
                    </p>
                    <Input readOnly value={link.url} />
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" asChild>
                        <a href={link.url} target="_blank" rel="noreferrer">
                          <ExternalLink className="size-4" />
                          Open
                        </a>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          void navigator.clipboard.writeText(link.url);
                          toast.success("Link copied.");
                        }}
                      >
                        Copy
                      </Button>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="grid gap-x-3 gap-y-2 bg-background p-3 sm:grid-cols-2">
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="form-name">Name</Label>
                  <Input
                    id="form-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    disabled={!editing || busy}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="form-status">Status</Label>
                  <Select
                    value={status}
                    onValueChange={setStatus}
                    disabled={!editing || busy}
                  >
                    <SelectTrigger id="form-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="form-title">Public title</Label>
                  <Input
                    id="form-title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    disabled={!editing || busy}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="form-submit">Submit button</Label>
                  <Input
                    id="form-submit"
                    value={submitLabel}
                    onChange={(event) => setSubmitLabel(event.target.value)}
                    disabled={!editing || busy}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
                  <Label htmlFor="form-description">Description</Label>
                  <Textarea
                    id="form-description"
                    rows={2}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    disabled={!editing || busy}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
                  <Label htmlFor="form-success-message">Success message</Label>
                  <Textarea
                    id="form-success-message"
                    rows={2}
                    value={successMessage}
                    onChange={(event) => setSuccessMessage(event.target.value)}
                    disabled={!editing || busy}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
                  <Label htmlFor="form-success-url">Success redirect</Label>
                  <Input
                    id="form-success-url"
                    value={successUrl}
                    onChange={(event) => setSuccessUrl(event.target.value)}
                    disabled={!editing || busy}
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-2 sm:col-span-2">
                  <Label htmlFor="form-flow">Follow-up flow ID</Label>
                  <Input
                    id="form-flow"
                    value={flowId}
                    onChange={(event) => setFlowId(event.target.value)}
                    disabled={!editing || busy}
                  />
                </div>
              </div>

              <section className="space-y-2 bg-background p-3">
                <h3 className="text-sm font-semibold">Public fields</h3>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {eligibleFields.map((field) => (
                    <label key={field.name} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={fields.includes(field.name)}
                        onChange={(event) =>
                          setFields((current) =>
                            event.target.checked
                              ? [...current, field.name]
                              : current.filter((entry) => entry !== field.name)
                          )
                        }
                        className="size-4 rounded border-border"
                        disabled={!editing || busy}
                      />
                      {field.label || field.name}
                    </label>
                  ))}
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Recent submissions</h3>
                <div className="overflow-hidden bg-background">
                  {submissions.length === 0 ? (
                    <p className="px-3 py-3 text-sm text-muted-foreground">
                      No submissions yet.
                    </p>
                  ) : (
                    submissions.map((submission) => (
                      <div
                        key={submission.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-sm last:border-b-0"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-xs">
                            {submission.record_key || submission.id}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {format_date(submission.created_at)} · {submission.ip || "unknown IP"}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              submission.status === "spam"
                                ? "destructive"
                                : submission.status === "reviewed"
                                  ? "success"
                                  : "secondary"
                            }
                            className="rounded-md text-xs"
                          >
                            {submission.status}
                          </Badge>
                          <Button size="sm" variant="outline" onClick={() => void setSubmissionStatus(submission, "reviewed")}>
                            Reviewed
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => void setSubmissionStatus(submission, "spam")}>
                            <ShieldAlert className="size-4" />
                            Spam
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <details className="bg-background p-3">
                <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">
                  Danger
                </summary>
                <div className="mt-2 flex flex-wrap justify-end gap-2">
                  <Button
                    variant="destructive"
                    onClick={() => void remove()}
                    disabled={busy}
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </Button>
                </div>
              </details>
            </div>
          )}
        </section>

      <Dialog open={createDialog} onOpenChange={setCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New public form</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="new-form-name">Name</Label>
              <Input id="new-form-name" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Admission application" />
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="new-form-collection">Collection</Label>
              <Select value={newCollection} onValueChange={setNewCollection}>
                <SelectTrigger id="new-form-collection" className="w-full">
                  <SelectValue />
                </SelectTrigger>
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
