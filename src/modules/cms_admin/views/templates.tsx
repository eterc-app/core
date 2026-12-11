"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, Loader2, PackagePlus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/ConfirmDialog";
import { PageActions } from "@/components/app/PageActions";
import { PageActionsPortal } from "@/components/app/PageActionsSlot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { EtViewProps } from "@/engine/views-registry";
import type { InstallSummary } from "@/modules/templates/installer";
import type { TemplateDiff } from "@/modules/templates/installer";
import { cms_call } from "./ui";

interface TemplateCard {
  id: string;
  name: string;
  description: string;
  category: string;
  version: string;
  collections: number;
  apps: number;
  reports: number;
  prints: number;
  installed: boolean;
  partial: boolean;
}

export default function TemplatesGallery(_props: EtViewProps) {
  const { confirm, dialog: confirm_dialog } = useConfirm();
  const [templates, setTemplates] = useState<TemplateCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [sampleData, setSampleData] = useState(true);
  const [summary, setSummary] = useState<InstallSummary | null>(null);
  const [diff, setDiff] = useState<{ name: string; diff: TemplateDiff } | null>(
    null
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await cms_call<{ templates: TemplateCard[] }>(
        "templates_state"
      );
      setTemplates(Array.isArray(result.templates) ? result.templates : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load templates."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const exportTemplate = useCallback(async (template: TemplateCard) => {
    setBusy(template.id);
    try {
      const manifest = await cms_call<Record<string, unknown>>("template_export", {
        id: template.id,
      });
      const blob = new Blob([JSON.stringify(manifest, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${template.id}-template.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not export the template."
      );
    } finally {
      setBusy("");
    }
  }, []);

  const uninstall = useCallback(
    async (template: TemplateCard) => {
      const approved = await confirm({
        title: "Remove template?",
        description: `Removes ${template.name} apps, flows, reports, print formats and forms. Collections, roles and records are kept.`,
        confirmLabel: "Remove",
      });
      if (!approved) return;
      setBusy(template.id);
      try {
        const result = await cms_call<{
          apps_removed: string[];
          flows_removed: string[];
        }>("template_uninstall", { id: template.id });
        toast.success(
          `Removed ${result.apps_removed.length} apps and ${result.flows_removed.length} flows.`
        );
        await load();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not uninstall the template."
        );
      } finally {
        setBusy("");
      }
    },
    [confirm, load]
  );

  const checkTemplate = useCallback(async (template: TemplateCard) => {
    setBusy(template.id);
    try {
      const result = await cms_call<TemplateDiff>("template_diff", {
        id: template.id,
      });
      setDiff({ name: template.name, diff: result });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not check the template."
      );
    } finally {
      setBusy("");
    }
  }, []);

  const install = useCallback(
    async (template: TemplateCard) => {
      setBusy(template.id);
      try {
        const result = await cms_call<InstallSummary>("template_install", {
          id: template.id,
          sample_data: sampleData,
        });
        setSummary(result);
        toast.success(`${template.name} installed.`);
        await load();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not install the template."
        );
      } finally {
        setBusy("");
      }
    },
    [load, sampleData]
  );

  return (
    <div className="app-page">
      {confirm_dialog}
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

      <label className="flex w-fit items-center gap-2 text-sm text-muted-foreground">
        <input
          type="checkbox"
          checked={sampleData}
          onChange={(event) => setSampleData(event.target.checked)}
          className="size-4 rounded border-border"
        />
        Include sample data
      </label>

      {summary ? (
        <section className="bg-background p-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-success" />
            <h2 className="text-sm font-semibold">{summary.template} installed</h2>
          </div>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Collections</dt>
              <dd>
                {summary.collections_created.length} created ·{" "}
                {summary.collections_skipped.length} existing
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Roles</dt>
              <dd>
                {summary.roles_created.length} created ·{" "}
                {summary.roles_skipped.length} existing
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Apps</dt>
              <dd>
                {summary.apps_created.length} created ·{" "}
                {summary.apps_skipped.length} existing
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Reports / print</dt>
              <dd>
                {summary.reports_created.length} / {summary.prints_created.length}
              </dd>
            </div>
          </dl>
          {summary.samples_created > 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {summary.samples_created} sample records created.
            </p>
          ) : null}
        </section>
      ) : null}

      {diff ? (
        <section className="space-y-2 bg-background p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{diff.name} diff</h2>
            </div>
          <div className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Collections", diff.diff.missing_collections],
              ["Roles", diff.diff.missing_roles],
              ["Apps", diff.diff.missing_apps],
              ["Flows", diff.diff.missing_flows],
              ["Reports", diff.diff.missing_reports],
              ["Print formats", diff.diff.missing_prints],
              ["Forms", diff.diff.missing_forms],
            ].map(([label, values]) => (
              <div key={String(label)}>
                <p className="text-xs text-muted-foreground">{String(label)}</p>
                <p className="mt-1">
                  {(values as string[]).length === 0
                    ? "Up to date"
                    : (values as string[]).join(", ")}
                </p>
              </div>
            ))}
            <div>
              <p className="text-xs text-muted-foreground">Missing pages</p>
              <p className="mt-1">
                {Object.entries(diff.diff.missing_pages).length === 0
                  ? "Up to date"
                  : Object.entries(diff.diff.missing_pages)
                      .map(([app, pages]) => `${app}: ${pages.join(", ")}`)
                      .join(" · ")}
              </p>
            </div>
          </div>
        </section>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {templates.map((template) => (
          <article
            key={template.id}
            className="flex flex-col bg-background p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold">{template.name}</h2>
                  <Badge variant="outline" className="rounded-md text-xs">
                    {template.category}
                  </Badge>
                </div>
              </div>
              {template.installed ? (
                <Badge variant="success" className="rounded-md text-xs">
                  Installed
                </Badge>
              ) : template.partial ? (
                <Badge variant="warning" className="rounded-md text-xs">
                  Partial
                </Badge>
              ) : null}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              <div>
                <dt>Collections</dt>
                <dd className="text-foreground">{template.collections}</dd>
              </div>
              <div>
                <dt>Apps</dt>
                <dd className="text-foreground">{template.apps}</dd>
              </div>
              <div>
                <dt>Reports</dt>
                <dd className="text-foreground">{template.reports}</dd>
              </div>
              <div>
                <dt>Print formats</dt>
                <dd className="text-foreground">{template.prints}</dd>
              </div>
            </dl>
            <div className="mt-5 flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                v{template.version}
              </span>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  title="Export template manifest"
                  aria-label="Export template manifest"
                  onClick={() => void exportTemplate(template)}
                  disabled={busy !== ""}
                >
                  <Download className="size-4" />
                </Button>
                {template.installed ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void install(template)}
                      disabled={busy !== ""}
                    >
                      Update
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void checkTemplate(template)}
                      disabled={busy !== ""}
                    >
                      Check
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Uninstall template apps"
                      aria-label="Uninstall template apps"
                      onClick={() => void uninstall(template)}
                      disabled={busy !== ""}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </>
                ) : null}
                <Button
                  variant={template.installed ? "outline" : "default"}
                  onClick={() => void install(template)}
                  disabled={busy !== "" || template.installed}
                >
                  {busy === template.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <PackagePlus className="size-4" />
                  )}
                  {template.installed ? "Installed" : "Install"}
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
