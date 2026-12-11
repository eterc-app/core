"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ExternalLink,
  EyeOff,
  Globe2,
  LayoutGrid,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/ConfirmDialog";
import { PageActions, type PageAction } from "@/components/app/PageActions";
import { PageActionsPortal } from "@/components/app/PageActionsSlot";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { EtViewProps } from "@/engine/views-registry";
import { cn } from "@/lib/utils";
import type { SiteBlock } from "@/modules/site/blocks";
import {
  empty_site_document,
  type SiteDocument,
} from "@/modules/site/puck/data";
import { PuckEditor } from "@/modules/site/puck/editor";
import type {
  SiteNavigationItem,
  SitePage,
  SiteSeo,
  SiteSettings,
} from "@/modules/site/site-store";
import { SiteBuilder } from "./SiteBuilder";
import { EmptyState, cms_call } from "./ui";

interface WebsiteState {
  pages: SitePage[];
  settings: SiteSettings;
  collections: import("@/modules/cms/cms-types").CmsCollectionWithFields[];
  revisions: Array<{
    id: string;
    revision: number;
    title: string;
    created_at: number;
  }>;
}

const EMPTY_SEO: SiteSeo = {
  title: "",
  description: "",
  image: "",
  noindex: false,
};

function format_date(value: number | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value * 1000));
}

export default function WebsiteBuilder(_props: EtViewProps) {
  const { confirm, dialog } = useConfirm();
  const [state, setState] = useState<WebsiteState | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [view, setView] = useState<"pages" | "editor">("pages");
  const [expandedPageId, setExpandedPageId] = useState<string | null>(null);
  const [siteSettingsOpen, setSiteSettingsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newPath, setNewPath] = useState("");

  const [title, setTitle] = useState("");
  const [path, setPath] = useState("");
  const [blocks, setBlocks] = useState<SiteBlock[]>([]);
  const [document, setDocument] = useState<SiteDocument>(empty_site_document());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [seo, setSeo] = useState<SiteSeo>(EMPTY_SEO);
  const [scheduleAt, setScheduleAt] = useState("");
  const [dynamicCollection, setDynamicCollection] = useState("");
  const [dynamicMode, setDynamicMode] = useState("");
  const [dynamicFields, setDynamicFields] = useState("");
  const [dynamicFilter, setDynamicFilter] = useState("{}");
  const [dynamicLimit, setDynamicLimit] = useState("20");
  const [displayField, setDisplayField] = useState("");
  const [pageLocale, setPageLocale] = useState("");
  const [legacyDialog, setLegacyDialog] = useState(false);
  const [legacyJson, setLegacyJson] = useState(`{
  "pages": [
    {
      "title": "Home",
      "path": "/",
      "blocks": [
        { "id": "hero", "type": "hero", "props": { "heading": "Welcome" } }
      ]
    }
  ]
}`);
  const [mediaDialog, setMediaDialog] = useState(false);
  const [mediaAssets, setMediaAssets] = useState<
    Array<{ id: string; url: string; thumbnail_url?: string; name: string }>
  >([]);
  const [mediaTarget, setMediaTarget] = useState<{
    blockId: string;
    key: string;
  } | null>(null);

  const [siteName, setSiteName] = useState("");
  const [logo, setLogo] = useState("");
  const [primary, setPrimary] = useState("#111827");
  const [accent, setAccent] = useState("#2563eb");
  const [background, setBackground] = useState("#ffffff");
  const [textColor, setTextColor] = useState("#111827");
  const [font, setFont] = useState("ui-sans-serif, system-ui, sans-serif");
  const [radius, setRadius] = useState("14");
  const [navigationItems, setNavigationItems] = useState<SiteNavigationItem[]>([]);
  const [footerText, setFooterText] = useState("");

  const pages = state?.pages ?? [];
  const selected = useMemo(
    () => pages.find((page) => page.id === selectedId) ?? null,
    [pages, selectedId]
  );

  const openPage = useCallback((id: string) => {
    setSelectedId(id);
    setView("editor");
  }, []);

  const load = useCallback(async (preferredId?: string) => {
    setLoading(true);
    try {
      const loaded = await cms_call<WebsiteState>("website_state");
      setState(loaded);
      setSelectedId((current) => {
        const wanted = preferredId ?? current;
        return loaded.pages.some((page) => page.id === wanted)
          ? wanted
          : loaded.pages[0]?.id ?? "";
      });
      const site = loaded.settings;
      setSiteName(site.site_name);
      setLogo(site.logo);
      setPrimary(site.theme.primary);
      setAccent(site.theme.accent);
      setBackground(site.theme.background);
      setTextColor(site.theme.text);
      setFont(site.theme.font);
      setRadius(String(site.theme.radius));
      setNavigationItems(Array.isArray(site.navigation) ? site.navigation : []);
      setFooterText(typeof site.footer.text === "string" ? site.footer.text : "");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load the website.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadRevisions = useCallback(async (pageId: string) => {
    if (!pageId) return;
    try {
      const revisions = await cms_call<WebsiteState["revisions"]>(
        "site_page_revisions",
        { id: pageId }
      );
      setState((current) => (current ? { ...current, revisions } : current));
    } catch {
      /* revision history is optional */
    }
  }, []);

  useEffect(() => {
    if (!selected) return;
    setTitle(selected.title);
    setPath(selected.path);
    setBlocks(selected.blocks);
    setDocument(selected.document);
    setSeo({ ...EMPTY_SEO, ...selected.seo });
    setDynamicCollection(String(selected.settings.dynamic_collection ?? ""));
    setDynamicMode(String(selected.settings.dynamic_mode ?? ""));
    setDynamicFields(
      Array.isArray(selected.settings.public_fields)
        ? selected.settings.public_fields.join(", ")
        : ""
    );
    setDynamicFilter(
      JSON.stringify(selected.settings.public_filter ?? {}, null, 2)
    );
    setDynamicLimit(String(selected.settings.limit ?? 20));
    setDisplayField(String(selected.settings.display_field ?? ""));
    setPageLocale(String(selected.settings.locale ?? ""));
    setScheduleAt("");
    void loadRevisions(selected.id);
  }, [loadRevisions, selected]);

  const create = useCallback(async () => {
    if (!newTitle.trim()) {
      toast.error("Enter a page title.");
      return;
    }
    setBusy(true);
    try {
      const created = await cms_call<SitePage>("site_page_create", {
        title: newTitle,
        path: newPath,
        document: empty_site_document(),
      });
      toast.success("Page created.");
      setDialogOpen(false);
      setNewTitle("");
      setNewPath("");
      await load(created.id);
      setView("editor");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the page.");
    } finally {
      setBusy(false);
    }
  }, [load, newPath, newTitle]);

  const openMediaPicker = useCallback(
    async (blockId: string, key: string) => {
      setMediaTarget({ blockId, key });
      setMediaDialog(true);
      try {
        const response = await fetch("/api/xhr/media/list_upload_assets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        const envelope = (await response.json().catch(() => null)) as
          | { status?: string; data?: { assets?: typeof mediaAssets }; message?: string }
          | null;
        if (!response.ok || envelope?.status === "error") {
          throw new Error(envelope?.message || "Could not load media.");
        }
        setMediaAssets(envelope?.data?.assets ?? []);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not load media."
        );
      }
    },
    []
  );

  const chooseMedia = useCallback(
    (url: string) => {
      if (!mediaTarget) return;
      setBlocks((current) =>
        current.map((block) =>
          block.id === mediaTarget.blockId
            ? {
                ...block,
                props: { ...block.props, [mediaTarget.key]: url },
              }
            : block
        )
      );
      setMediaDialog(false);
      setMediaTarget(null);
    },
    [mediaTarget]
  );

  const persistDraft = useCallback(async (): Promise<boolean> => {
    if (!selected) return false;
    const settings: Record<string, unknown> = { ...selected.settings };
    let filter: Record<string, unknown> = {};
    try {
      const parsed_filter = JSON.parse(dynamicFilter || "{}") as unknown;
      if (parsed_filter && typeof parsed_filter === "object" && !Array.isArray(parsed_filter)) {
        filter = parsed_filter as Record<string, unknown>;
      }
    } catch {
      toast.error("Public filter must be valid JSON.");
      return false;
    }
    settings.dynamic_collection = dynamicCollection || undefined;
    settings.dynamic_mode = dynamicMode || undefined;
    settings.public_fields = dynamicFields
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    settings.public_filter = filter;
    settings.limit = Number(dynamicLimit) || 20;
    settings.display_field = displayField || undefined;
    settings.locale = pageLocale || undefined;
    await cms_call("site_page_update", {
      id: selected.id,
      title,
      path,
      seo,
      settings,
      ...(document.engine === "puck" ? { document } : { blocks }),
    });
    return true;
  }, [
    blocks,
    displayField,
    document,
    dynamicCollection,
    dynamicFields,
    dynamicFilter,
    dynamicLimit,
    dynamicMode,
    path,
    selected,
    seo,
    title,
    pageLocale,
  ]);

  const save = useCallback(async () => {
    setBusy(true);
    try {
      if (!(await persistDraft())) return;
      toast.success("Page saved.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the page.");
    } finally {
      setBusy(false);
    }
  }, [load, persistDraft]);

  const publish = useCallback(async () => {
    if (!selected) return;
    setBusy(true);
    try {
      if (!(await persistDraft())) return;
      await cms_call("site_page_publish", {
        id: selected.id,
        publish_at: scheduleAt || null,
      });
      toast.success(scheduleAt ? "Page scheduled." : "Page published.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not publish the page.");
    } finally {
      setBusy(false);
    }
  }, [load, persistDraft, scheduleAt, selected]);

  const convertLegacy = useCallback(async () => {
    setBusy(true);
    try {
      const result = await cms_call<{ converted: number }>(
        "site_page_convert_legacy",
        {}
      );
      toast.success(`${result.converted} page(s) upgraded.`);
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not upgrade the pages."
      );
    } finally {
      setBusy(false);
    }
  }, [load]);

  const seedStarter = useCallback(async () => {
    setBusy(true);
    try {
      const result = await cms_call<{ created: string[]; existing: string[] }>(
        "site_seed_starter",
        { site_name: siteName || "Website" }
      );
      toast.success(`Starter ready · ${result.created.length} created`);
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not build the starter site."
      );
    } finally {
      setBusy(false);
    }
  }, [load, siteName]);

  const importLegacy = useCallback(async () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(legacyJson);
    } catch {
      toast.error("The legacy site JSON is not valid.");
      return;
    }
    setBusy(true);
    try {
      const result = await cms_call<{ created: string[]; updated: string[] }>(
        "site_import_legacy",
        parsed as Record<string, unknown>
      );
      toast.success(
        `Imported ${result.created.length} pages and updated ${result.updated.length}.`
      );
      setLegacyDialog(false);
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not import the site."
      );
    } finally {
      setBusy(false);
    }
  }, [legacyJson, load]);

  const sharePreview = useCallback(async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const result = await cms_call<{ path: string }>("site_preview_token", {
        id: selected.id,
      });
      window.open(result.path, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not create a preview link."
      );
    } finally {
      setBusy(false);
    }
  }, [selected]);

  const unpublish = useCallback(async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await cms_call("site_page_unpublish", { id: selected.id });
      toast.success("Page moved back to draft.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not unpublish the page.");
    } finally {
      setBusy(false);
    }
  }, [load, selected]);

  const remove = useCallback(async () => {
    if (!selected) return;
    const approved = await confirm({
      title: "Delete page?",
      description: `“${selected.title}” and its revisions will be removed.`,
      confirmLabel: "Delete",
      tone: "destructive",
    });
    if (!approved) return;
    setBusy(true);
    try {
      await cms_call("site_page_delete", { id: selected.id });
      toast.success("Page deleted.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the page.");
    } finally {
      setBusy(false);
    }
  }, [confirm, load, selected]);

  const saveSettings = useCallback(async () => {
    setBusy(true);
    try {
      const navigation = navigationItems
        .map((item) => ({ label: item.label.trim(), href: item.href.trim() }))
        .filter((item) => item.label !== "");
      await cms_call("site_settings_save", {
        site_name: siteName,
        logo,
        theme: {
          primary,
          accent,
          background,
          text: textColor,
          font,
          radius: Number(radius) || 14,
        },
        navigation,
        footer: { text: footerText },
        seo: {},
      });
      toast.success("Site settings saved.");
      setSiteSettingsOpen(false);
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save site settings."
      );
    } finally {
      setBusy(false);
    }
  }, [
    accent,
    background,
    font,
    footerText,
    load,
    logo,
    navigationItems,
    primary,
    radius,
    siteName,
    textColor,
  ]);

  const restore = useCallback(
    async (revisionId: string) => {
      setBusy(true);
      try {
        await cms_call("site_revision_restore", { id: revisionId });
        toast.success("Revision restored into the draft.");
        await load();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not restore the revision."
        );
      } finally {
        setBusy(false);
      }
    },
    [load]
  );

  const pageActions: PageAction[] = selected
    ? [
        {
          label: "Preview",
          icon: <ExternalLink className="size-4" />,
          href: `/site${selected.path === "/" ? "" : selected.path}?preview=1`,
          external: true,
        },
        {
          label: "Share",
          icon: <Share2 className="size-4" />,
          onSelect: () => void sharePreview(),
          disabled: busy,
        },
        ...(selected.document.engine === "blocks"
          ? [
              {
                label: "Upgrade",
                icon: <Sparkles className="size-4" />,
                onSelect: () => void convertLegacy(),
                disabled: busy,
              },
            ]
          : []),
        {
          label: "Unpublish",
          icon: <EyeOff className="size-4" />,
          onSelect: () => void unpublish(),
          disabled: busy,
        },
        {
          label: "Delete",
          icon: <Trash2 className="size-4" />,
          variant: "destructive",
          onSelect: () => void remove(),
          disabled: busy,
        },
      ]
    : [];

  const site_sidebar = (include_pages: boolean, include_settings = true) => (
    <div className="space-y-3">
      {include_pages ? (
        <div className="p-2">
          {pages.length === 0 && !loading ? (
            <p className="px-3 py-6 text-sm text-muted-foreground">No pages yet.</p>
          ) : (
            <div className="grid gap-1">
              {pages.map((page) => (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => openPage(page.id)}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    page.id === selectedId
                      ? "bg-muted font-semibold text-foreground"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                  }`}
                >
                  <Globe2 className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{page.title}</span>
                  <Badge variant="outline" className="rounded-md text-xs">
                    {page.status}
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {include_settings ? (
        <div className="space-y-3 p-4">
          <h3 className="text-sm font-semibold">Site settings</h3>
        <div className="grid gap-2">
          <Label htmlFor="site-name">Site name</Label>
          <Input id="site-name" value={siteName} onChange={(event) => setSiteName(event.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="site-logo">Logo URL</Label>
          <Input id="site-logo" value={logo} onChange={(event) => setLogo(event.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1">
            <Label htmlFor="site-primary">Primary</Label>
            <Input id="site-primary" type="color" value={primary} onChange={(event) => setPrimary(event.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="site-accent">Accent</Label>
            <Input id="site-accent" type="color" value={accent} onChange={(event) => setAccent(event.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="site-background">Background</Label>
            <Input id="site-background" type="color" value={background} onChange={(event) => setBackground(event.target.value)} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="site-text">Text</Label>
            <Input id="site-text" type="color" value={textColor} onChange={(event) => setTextColor(event.target.value)} />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="site-font">Font family</Label>
          <Input id="site-font" value={font} onChange={(event) => setFont(event.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="site-radius">Radius (px)</Label>
          <Input id="site-radius" type="number" value={radius} onChange={(event) => setRadius(event.target.value)} />
        </div>
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label>Navigation</Label>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() =>
                setNavigationItems([
                  ...navigationItems,
                  { label: "", href: "/" },
                ])
              }
              disabled={busy}
            >
              <Plus className="size-3" />
              Add
            </Button>
          </div>
          {navigationItems.length === 0 ? (
            <p className="text-xs text-muted-foreground">No links.</p>
          ) : (
            <div className="grid gap-2">
              {navigationItems.map((item, index) => (
                <div
                  key={index}
                  className="grid gap-2 rounded-md border border-border bg-background p-2"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs text-muted-foreground">
                      {index + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label="Move up"
                        title="Move up"
                        disabled={busy || index === 0}
                        onClick={() => {
                          const next = [...navigationItems];
                          const [moved] = next.splice(index, 1);
                          if (!moved) return;
                          next.splice(index - 1, 0, moved);
                          setNavigationItems(next);
                        }}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label="Move down"
                        title="Move down"
                        disabled={busy || index === navigationItems.length - 1}
                        onClick={() => {
                          const next = [...navigationItems];
                          const [moved] = next.splice(index, 1);
                          if (!moved) return;
                          next.splice(index + 1, 0, moved);
                          setNavigationItems(next);
                        }}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label="Delete"
                        title="Delete"
                        disabled={busy}
                        onClick={() =>
                          setNavigationItems(
                            navigationItems.filter((_, entry) => entry !== index)
                          )
                        }
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor={`site-nav-label-${index}`}>Label</Label>
                    <Input
                      id={`site-nav-label-${index}`}
                      value={item.label}
                      onChange={(event) => {
                        const next = [...navigationItems];
                        next[index] = { ...item, label: event.target.value };
                        setNavigationItems(next);
                      }}
                      disabled={busy}
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor={`site-nav-href-${index}`}>Link</Label>
                    <Input
                      id={`site-nav-href-${index}`}
                      value={item.href}
                      onChange={(event) => {
                        const next = [...navigationItems];
                        next[index] = { ...item, href: event.target.value };
                        setNavigationItems(next);
                      }}
                      disabled={busy}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="site-footer">Footer text</Label>
          <Input id="site-footer" value={footerText} onChange={(event) => setFooterText(event.target.value)} />
        </div>
          <Button variant="outline" className="w-full" onClick={() => void saveSettings()} disabled={busy}>
            Save
          </Button>
        </div>
      ) : null}
    </div>
  );

  const pageSettings = (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <Label htmlFor="page-title">Title</Label>
        <Input id="page-title" value={title} onChange={(event) => setTitle(event.target.value)} />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="page-path">Path</Label>
        <Input id="page-path" value={path} onChange={(event) => setPath(event.target.value)} />
      </div>

      <h3 className="text-sm font-semibold">SEO</h3>
      <div className="grid gap-1">
        <Label htmlFor="page-seo-title">Title</Label>
        <Input
          id="page-seo-title"
          value={seo.title}
          onChange={(event) => setSeo({ ...seo, title: event.target.value })}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="page-seo-description">Description</Label>
        <Textarea
          id="page-seo-description"
          rows={3}
          value={seo.description}
          onChange={(event) => setSeo({ ...seo, description: event.target.value })}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="page-seo-image">Image</Label>
        <Input
          id="page-seo-image"
          value={seo.image}
          onChange={(event) => setSeo({ ...seo, image: event.target.value })}
        />
      </div>
      <div className="flex items-center gap-3">
        <Switch
          id="page-seo-noindex"
          checked={seo.noindex}
          onCheckedChange={(checked) => setSeo({ ...seo, noindex: checked })}
        />
        <Label htmlFor="page-seo-noindex">No index</Label>
      </div>

      <h3 className="text-sm font-semibold">Dynamic</h3>
      <div className="grid gap-3">
        <div className="grid gap-1">
          <Label htmlFor="dynamic-collection">Collection</Label>
          <Select
            value={dynamicCollection || "__none"}
            onValueChange={(value) =>
              setDynamicCollection(value === "__none" ? "" : value)
            }
          >
            <SelectTrigger id="dynamic-collection"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">Static page</SelectItem>
              {(state?.collections ?? []).map((entry) => (
                <SelectItem key={entry.name} value={entry.name}>
                  {entry.label || entry.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="dynamic-mode">Mode</Label>
          <Select
            value={dynamicMode || "__none"}
            onValueChange={(value) =>
              setDynamicMode(value === "__none" ? "" : value)
            }
          >
            <SelectTrigger id="dynamic-mode"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">No dynamic data</SelectItem>
              <SelectItem value="list">List page</SelectItem>
              <SelectItem value="detail">Detail page</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="dynamic-fields">Public fields</Label>
          <Input
            id="dynamic-fields"
            value={dynamicFields}
            onChange={(event) => setDynamicFields(event.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="dynamic-display">Display field</Label>
          <Input
            id="dynamic-display"
            value={displayField}
            onChange={(event) => setDisplayField(event.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="dynamic-limit">List limit</Label>
          <Input
            id="dynamic-limit"
            type="number"
            value={dynamicLimit}
            onChange={(event) => setDynamicLimit(event.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="page-locale">Page locale</Label>
          <Input
            id="page-locale"
            value={pageLocale}
            onChange={(event) => setPageLocale(event.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="dynamic-filter">Public filter</Label>
          <Textarea
            id="dynamic-filter"
            rows={3}
            value={dynamicFilter}
            onChange={(event) => setDynamicFilter(event.target.value)}
            className="font-mono text-xs"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={cn(
        "app-page",
        view === "editor" && selected?.document.engine === "puck"
          ? "h-full min-h-0 gap-0"
          : "p-4 sm:p-6"
      )}
    >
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
            {
              label: "Import",
              icon: <Upload className="size-4" />,
              onSelect: () => setLegacyDialog(true),
            },
            {
              label: "Settings",
              icon: <Settings2 className="size-4" />,
              onSelect: () => setSiteSettingsOpen(true),
              disabled: busy,
            },
            {
              label: "Starter",
              icon: <Sparkles className="size-4" />,
              onSelect: () => void seedStarter(),
              disabled: busy,
            },
            ...pageActions,
            {
              label: "Create",
              icon: <Plus className="size-4" />,
              variant: "default",
              onSelect: () => setDialogOpen(true),
            },
          ]}
        />
      </PageActionsPortal>

      {view === "pages" ? (
        !state ? (
          <div className="grid min-h-40 place-items-center text-sm text-muted-foreground">
            Loading…
          </div>
        ) : (
          <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {pages.map((page) => {
              const expanded = expandedPageId === page.id;
              return (
                <div
                  key={page.id}
                  className="rounded-lg border border-border bg-surface-subtle transition-colors hover:border-foreground/40"
                >
                  <div className="flex items-center gap-1 p-2">
                    <button
                      type="button"
                      onClick={() => openPage(page.id)}
                      aria-label={`Open ${page.title}`}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-1 py-1 text-left"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                        {page.title}
                      </span>
                      <Badge variant="outline" className="rounded-md text-xs">
                        {page.status}
                      </Badge>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPageId(expanded ? null : page.id)
                      }
                      aria-expanded={expanded}
                      aria-label={expanded ? `Collapse ${page.title}` : `Expand ${page.title}`}
                      title={expanded ? "Collapse" : "Expand"}
                      className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <ChevronDown
                        className={cn(
                          "size-4 transition-transform",
                          expanded && "rotate-180"
                        )}
                      />
                    </button>
                  </div>
                  {expanded ? (
                    <div className="grid gap-2 border-t border-border p-3">
                      <span className="truncate font-mono text-xs text-muted-foreground">
                        {page.path}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Updated {format_date(page.updated_at)}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openPage(page.id)}
                        >
                          Open
                        </Button>
                        <Link
                          href={`/site${page.path === "/" ? "" : page.path}?preview=1`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-8 items-center rounded-md border border-border bg-control px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                        >
                          Preview
                        </Link>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setDialogOpen(true)}
              className="flex min-h-14 items-center justify-center gap-2 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
            >
              <Plus className="size-5" />
              New
            </button>
          </div>
        )
      ) : !selected || !state ? (
        <div className="grid gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
          <div className="rounded-lg border border-border bg-sidebar p-2">
            {site_sidebar(true, false)}
          </div>
          <EmptyState
            icon={<Globe2 className="size-5" />}
            title="Select a page"
          />
        </div>
      ) : selected.document.engine === "puck" ? (
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b border-border bg-background px-3 py-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setView("pages")}
              disabled={busy}
            >
              <LayoutGrid className="size-4" />
              Pages
            </Button>
            <span
              className="min-w-0 max-w-64 truncate text-sm font-medium text-foreground"
              data-testid="puck-page-title"
            >
              {title}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDialogOpen(true)}
              disabled={busy}
            >
              <Plus className="size-4" />
              New
            </Button>
            <Badge
              variant="outline"
              className="rounded-md text-xs"
              data-testid="puck-page-status"
            >
              {selected.status}
            </Badge>
            <div className="ml-auto flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSettingsOpen(true)}
                disabled={busy}
              >
                Page
              </Button>
              <Button
                variant="outline"
                size="sm"
                data-testid="puck-save"
                onClick={() => void save()}
                disabled={busy}
              >
                Save
              </Button>
              <Button
                size="sm"
                data-testid="puck-publish"
                onClick={() => void publish()}
                disabled={busy}
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />}
                Publish
              </Button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            <PuckEditor
              document={document}
              collections={(state.collections ?? []).map((collection) => ({
                name: collection.name,
                label: collection.label,
              }))}
              pages={pages.map((page) => ({
                id: page.id,
                title: page.title,
                path: page.path,
              }))}
              onChange={setDocument}
              onPublish={() => void publish()}
            />
          </div>
        </div>
      ) : (
        <SiteBuilder
          page={selected}
          blocks={blocks}
          onBlocksChange={setBlocks}
          settings={state.settings}
          collections={state.collections}
          onPickMedia={(blockId, key) => void openMediaPicker(blockId, key)}
          pageSettings={pageSettings}
          sidebar={site_sidebar(true, false)}
          busy={busy}
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="grid gap-1">
              <Label htmlFor="page-schedule">Schedule publish</Label>
              <Input
                id="page-schedule"
                type="datetime-local"
                value={scheduleAt}
                onChange={(event) => setScheduleAt(event.target.value)}
                className="w-60"
              />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setView("pages")} disabled={busy}>
                <LayoutGrid className="size-4" />
                Pages
              </Button>
              <Button variant="outline" onClick={() => void save()} disabled={busy}>
                Save
              </Button>
              <Button onClick={() => void publish()} disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />}
                Publish
              </Button>
            </div>
          </div>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Revision history</h3>
            <div className="overflow-hidden bg-background">
              {(state?.revisions ?? []).length === 0 ? (
                <p className="px-4 py-4 text-sm text-muted-foreground">No published revisions yet.</p>
              ) : (
                state?.revisions.map((revision) => (
                  <div key={revision.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 text-sm last:border-b-0">
                    <span>
                      Revision {revision.revision} · {revision.title}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {format_date(revision.created_at)}
                    </span>
                    <Button size="sm" variant="outline" onClick={() => void restore(revision.id)} disabled={busy}>
                      Restore
                    </Button>
                  </div>
                ))
              )}
            </div>
          </section>
        </SiteBuilder>
      )}

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Page settings</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            {pageSettings}
            <div className="grid gap-1">
              <Label htmlFor="puck-schedule">Schedule publish</Label>
              <Input
                id="puck-schedule"
                type="datetime-local"
                value={scheduleAt}
                onChange={(event) => setScheduleAt(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <h3 className="text-sm font-semibold">Revision history</h3>
              <div className="overflow-hidden bg-background">
                {(state?.revisions ?? []).length === 0 ? (
                  <p className="px-4 py-4 text-sm text-muted-foreground">No published revisions yet.</p>
                ) : (
                  state?.revisions.map((revision) => (
                    <div key={revision.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 text-sm last:border-b-0">
                      <span>
                        Revision {revision.revision} · {revision.title}
                      </span>
                      <Button size="sm" variant="outline" onClick={() => void restore(revision.id)} disabled={busy}>
                        Restore
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setSettingsOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={siteSettingsOpen} onOpenChange={setSiteSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Site settings</DialogTitle>
          </DialogHeader>
          {site_sidebar(false, true)}
        </DialogContent>
      </Dialog>

      <Dialog open={legacyDialog} onOpenChange={setLegacyDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import legacy site</DialogTitle>
          </DialogHeader>
          <Textarea
            rows={16}
            value={legacyJson}
            onChange={(event) => setLegacyJson(event.target.value)}
            className="font-mono text-xs"
          />
          <DialogFooter>
            <Button onClick={() => void importLegacy()} disabled={busy}>
              Import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={mediaDialog} onOpenChange={setMediaDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Choose media</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-3">
            {mediaAssets.length === 0 ? (
              <p className="text-sm text-muted-foreground">No media assets found.</p>
            ) : (
              mediaAssets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  className="space-y-2 rounded-lg border border-border p-2 text-left hover:border-foreground/40"
                  onClick={() => chooseMedia(asset.url)}
                >
                  <img
                    src={asset.thumbnail_url || asset.url}
                    alt={asset.name}
                    className="h-28 w-full rounded object-cover"
                  />
                  <span className="block truncate text-xs">{asset.name}</span>
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New website page</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="new-page-title">Title</Label>
              <Input id="new-page-title" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-page-path">Path</Label>
              <Input id="new-page-path" value={newPath} onChange={(event) => setNewPath(event.target.value)} />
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
