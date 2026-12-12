"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  Code2,
  Copy,
  Database,
  Download,
  EllipsisVertical,
  ExternalLink,
  Eye,
  EyeOff,
  FolderPlus,
  History,
  KeyRound,
  LayoutGrid,
  Link2,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save,
  Share2,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/app/ConfirmDialog";
import { PageActions } from "@/components/app/PageActions";
import {
  PageActionsPortal,
  useSetNavbarMeta,
} from "@/components/app/PageActionsSlot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EtViewProps } from "@/engine/views-registry";
import type { CmsCollectionWithFields, CmsRole } from "@/modules/cms/cms-types";
import type {
  AppAudience,
  AppManifest,
  AppPageType,
  CmsApp,
  CmsAppMenuItem,
  CmsAppPage,
  CmsAppQuery,
} from "@/modules/cms/cms-apps";
import type {
  PortalAppAccess,
  PortalInvite,
  PortalPrincipalLink,
  PortalUser,
} from "@/modules/portal/portal-auth";
import { EmptyState, cms_call, format_relative } from "./ui";
import { PageDesigner } from "./PageDesigner";
import { AppProfileEditor, type ProfileIssueView } from "./AppProfileEditor";
import { CapabilityRunner } from "./CapabilityRunner";
import { resolve_app_settings } from "@/modules/app_runtime/app-settings";

interface AppsState {
  apps: Array<CmsApp & { page_count?: number }>;
  collections: CmsCollectionWithFields[];
  roles: CmsRole[];
  reports: Array<{ id: string; name: string; type: string }>;
}

interface AppVersion {
  id: string;
  app_id: string;
  version: number;
  name: string;
  created_by: number | null;
  created_at: number;
}

interface AppShare {
  id: string;
  app_id: string;
  page_id: string;
  page_name: string;
  page_slug: string;
  token: string;
  public_fields: string[];
  expires_at: number | null;
  revoked_at: number | null;
  access_mode: "token" | "sso";
  sso_groups: string[];
  sso_domains: string[];
  created_by: number | null;
  created_at: number;
}

interface AppShareStats {
  last_hour: number;
  last_day: number;
  denied_last_day: number;
  session_count: number;
}

interface AppDatasourceSecret {
  id: string;
  version: number;
  fingerprint: string;
  created_at: number;
  retired_at: number | null;
}

interface AppDatasource {
  id: string;
  app_id: string;
  name: string;
  kind: string;
  base_url: string;
  allowed_hosts: string[];
  created_by: number | null;
  created_at: number;
  updated_at: number;
}

interface AppLogicEntry {
  id: string;
  app_id: string;
  name: string;
  body: string;
  enabled: boolean;
  sort: number;
  created_at: number;
  updated_at: number;
}

interface AppState {
  app: CmsApp;
  pages: CmsAppPage[];
  menu: CmsAppMenuItem[];
  access: Array<{ role_id: number; access: string; page_ids: string[] }>;
  queries: CmsAppQuery[];
  revisions: Record<
    string,
    Array<{
      id: string;
      revision: number;
      name: string;
      status: string;
      created_at: number;
    }>
  >;
}

interface PortalState {
  app: CmsApp | null;
  users: PortalUser[];
  invites: PortalInvite[];
  sessions: Array<{
    id: string;
    user_id: number;
    email: string;
    app_id: string | null;
    ip: string;
    created_at: number;
    expires_at: number;
    revoked_at: number | null;
  }>;
  access: Record<string, PortalAppAccess[]>;
  links: Record<string, PortalPrincipalLink[]>;
  roles: CmsRole[];
  collections: CmsCollectionWithFields[];
  apps: CmsApp[];
}

const PAGE_AUDIENCES: Array<{ value: AppAudience; label: string }> = [
  { value: "staff", label: "Staff /app" },
  { value: "portal", label: "Portal /portal" },
];

const PAGE_TYPES: Array<{ value: AppPageType; label: string }> = [
  { value: "list", label: "Record list" },
  { value: "detail", label: "Record detail" },
  { value: "form", label: "Record form" },
  { value: "dashboard", label: "Dashboard" },
  { value: "canvas", label: "Canvas (elements)" },
  { value: "custom", label: "Custom" },
];

function toggle_id(values: string[], id: string): string[] {
  return values.includes(id)
    ? values.filter((entry) => entry !== id)
    : [...values, id];
}

export default function AppsBuilder(_props: EtViewProps) {
  const { confirm, dialog } = useConfirm();
  const [state, setState] = useState<AppsState>({
    apps: [],
    collections: [],
    roles: [],
    reports: [],
  });
  const [selectedSlug, setSelectedSlug] = useState("");
  const [appState, setAppState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [appLoading, setAppLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const write_app_query = useCallback((slug: string, replace = false) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if ((url.searchParams.get("app") ?? "") === slug) return;
    if (slug) url.searchParams.set("app", slug);
    else url.searchParams.delete("app");
    const target = `${url.pathname}${url.search}${url.hash}`;
    if (replace) window.history.replaceState(null, "", target);
    else window.history.pushState(null, "", target);
  }, []);

  const select_app = useCallback(
    (slug: string) => {
      setSelectedSlug(slug);
      write_app_query(slug);
    },
    [write_app_query]
  );

  const [appDialog, setAppDialog] = useState(false);
  const [appName, setAppName] = useState("");
  const [appDescription, setAppDescription] = useState("");
  const [appEditDialog, setAppEditDialog] = useState(false);
  const [appEditName, setAppEditName] = useState("");
  const [appEditDescription, setAppEditDescription] = useState("");
  const [appEditStatus, setAppEditStatus] = useState("active");
  const [appEditCurrency, setAppEditCurrency] = useState("USD");
  const [appEditLocale, setAppEditLocale] = useState("en-US");
  const [appEditTimezone, setAppEditTimezone] = useState("UTC");
  const [appEditCountry, setAppEditCountry] = useState("");
  const [appEditProfile, setAppEditProfile] = useState<Record<string, unknown>>(
    {}
  );
  const [appEditIssues, setAppEditIssues] = useState<ProfileIssueView[]>([]);
  const [appEditValidating, setAppEditValidating] = useState(false);
  const [versionsDialog, setVersionsDialog] = useState(false);
  const [versions, setVersions] = useState<AppVersion[]>([]);
  const [versionName, setVersionName] = useState("");
  const [versionBusy, setVersionBusy] = useState(false);
  const [shareDialog, setShareDialog] = useState(false);
  const [sharePage, setSharePage] = useState<CmsAppPage | null>(null);
  const [shares, setShares] = useState<AppShare[]>([]);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareFields, setShareFields] = useState<string[]>([]);
  const [shareExpires, setShareExpires] = useState("");
  const [shareAccessMode, setShareAccessMode] = useState<"token" | "sso">(
    "token"
  );
  const [shareGroups, setShareGroups] = useState("");
  const [shareDomains, setShareDomains] = useState("");
  const [shareStats, setShareStats] = useState<Record<string, AppShareStats>>(
    {}
  );
  const [dataDialog, setDataDialog] = useState(false);
  const [datasources, setDatasources] = useState<AppDatasource[]>([]);
  const [dataBusy, setDataBusy] = useState(false);
  const [dataEditId, setDataEditId] = useState<string | null>(null);
  const [dataName, setDataName] = useState("");
  const [dataBaseUrl, setDataBaseUrl] = useState("");
  const [dataHosts, setDataHosts] = useState("");
  const [dataHeaders, setDataHeaders] = useState("{}");
  const [dataVersions, setDataVersions] = useState<AppDatasourceSecret[]>([]);
  const [logicDialog, setLogicDialog] = useState(false);
  const [logicEntries, setLogicEntries] = useState<AppLogicEntry[]>([]);
  const [logicEditId, setLogicEditId] = useState<string | null>(null);
  const [logicName, setLogicName] = useState("");
  const [logicBody, setLogicBody] = useState(
    "return { total: (input.rows || []).length };"
  );
  const [logicInput, setLogicInput] = useState('{"rows":[]}');
  const [logicResult, setLogicResult] = useState("");
  const [logicBusy, setLogicBusy] = useState(false);

  const [pageDialog, setPageDialog] = useState(false);
  const [pageEditId, setPageEditId] = useState<string | null>(null);
  const [pageName, setPageName] = useState("");
  const [pageType, setPageType] = useState<AppPageType>("list");
  const [pageCollection, setPageCollection] = useState("");
  const [pageAudience, setPageAudience] = useState<AppAudience>("staff");
  const [pageReportId, setPageReportId] = useState("");
  const [pageExtension, setPageExtension] = useState("");

  const [menuDialog, setMenuDialog] = useState(false);
  const [menuEditId, setMenuEditId] = useState<string | null>(null);
  const [menuLabel, setMenuLabel] = useState("");
  const [menuPageId, setMenuPageId] = useState("");
  const [menuTarget, setMenuTarget] = useState<"page" | "url">("page");
  const [menuUrl, setMenuUrl] = useState("");
  const [menuRoles, setMenuRoles] = useState<string[]>([]);

  const [portalState, setPortalState] = useState<PortalState | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [inviteDialog, setInviteDialog] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [inviteResult, setInviteResult] = useState("");
  const [portalUser, setPortalUser] = useState<PortalUser | null>(null);
  const [linkCollection, setLinkCollection] = useState("");
  const [linkRecordKey, setLinkRecordKey] = useState("");
  const [accessRoleId, setAccessRoleId] = useState("");
  const [accessAppId, setAccessAppId] = useState("");

  const [queryDialog, setQueryDialog] = useState(false);
  const [queryEditId, setQueryEditId] = useState<string | null>(null);
  const [queryName, setQueryName] = useState("");
  const [queryType, setQueryType] = useState<
    "collection" | "count" | "record" | "http"
  >("collection");
  const [queryPageId, setQueryPageId] = useState("");
  const [queryCollection, setQueryCollection] = useState("");
  const [queryLimit, setQueryLimit] = useState("25");
  const [queryFilter, setQueryFilter] = useState("{}");
  const [queryKey, setQueryKey] = useState("");
  const [queryUrl, setQueryUrl] = useState("");
  const [queryDatasource, setQueryDatasource] = useState("");
  const [queryMethod, setQueryMethod] = useState("GET");
  const [queryHeaders, setQueryHeaders] = useState("{}");
  const [queryBody, setQueryBody] = useState("");
  const [queryResponsePath, setQueryResponsePath] = useState("");
  const [queryCacheTtl, setQueryCacheTtl] = useState("0");
  const [queryRoles, setQueryRoles] = useState<string[]>([]);
  const [queryPreview, setQueryPreview] = useState<string>("");
  const [queryPreviewOpen, setQueryPreviewOpen] = useState(false);

  const [accessPagesRole, setAccessPagesRole] = useState<CmsRole | null>(null);
  const [accessPageIds, setAccessPageIds] = useState<string[]>([]);
  const [accessAllPages, setAccessAllPages] = useState(true);

  const [editPortalUser, setEditPortalUser] = useState<PortalUser | null>(null);
  const [editPortalName, setEditPortalName] = useState("");
  const [editPortalRoleId, setEditPortalRoleId] = useState("");
  const [editPortalStatus, setEditPortalStatus] = useState("active");

  const [settingsPage, setSettingsPage] = useState<CmsAppPage | null>(null);
  const [settingsJson, setSettingsJson] = useState("{}");
  const [importDialog, setImportDialog] = useState(false);
  const [importJson, setImportJson] = useState("");
  const [importName, setImportName] = useState("");
  const [importSlug, setImportSlug] = useState("");
  const [aiDialog, setAiDialog] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const accessMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const entry of appState?.access ?? []) {
      map.set(entry.role_id, entry.access);
    }
    return map;
  }, [appState]);

  const pageSettings = useMemo<Record<string, unknown> | null>(() => {
    try {
      const parsed = JSON.parse(settingsJson || "{}") as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }, [settingsJson]);

  const load = useCallback(
    async (preferred_slug?: string) => {
      setLoading(true);
      try {
        const result = await cms_call<AppsState>("apps_state");
        let reports: AppsState["reports"] = [];
        try {
          const reportState = await cms_call<{
            reports: Array<{ id: string; name: string; type: string }>;
          }>("reports_state");
          reports = Array.isArray(reportState.reports) ? reportState.reports : [];
        } catch {
          reports = [];
        }
        const apps = Array.isArray(result.apps) ? result.apps : [];
        setState({
          apps,
          collections: Array.isArray(result.collections)
            ? result.collections
            : [],
          roles: Array.isArray(result.roles) ? result.roles : [],
          reports,
        });
        const candidate = preferred_slug ?? selectedSlug;
        if (candidate && apps.some((app) => app.slug === candidate)) {
          setSelectedSlug(candidate);
        } else {
          setSelectedSlug("");
          write_app_query("", true);
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not load apps."
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedSlug, write_app_query]
  );

  const loadApp = useCallback(async (slug: string) => {
    if (!slug) {
      setAppState(null);
      return;
    }
    setAppLoading(true);
    try {
      const result = await cms_call<AppState>("app_state", { slug });
      setAppState(result);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load the app.");
      setAppState(null);
    } finally {
      setAppLoading(false);
    }
  }, []);

  const loadPortal = useCallback(async (slug: string) => {
    if (!slug) {
      setPortalState(null);
      return;
    }
    setPortalLoading(true);
    try {
      const result = await cms_call<PortalState>("portal_state", { slug });
      setPortalState({
        app: result.app ?? null,
        users: Array.isArray(result.users) ? result.users : [],
        invites: Array.isArray(result.invites) ? result.invites : [],
        sessions: Array.isArray(result.sessions) ? result.sessions : [],
        access: result.access ?? {},
        links: result.links ?? {},
        roles: Array.isArray(result.roles) ? result.roles : [],
        collections: Array.isArray(result.collections) ? result.collections : [],
        apps: Array.isArray(result.apps) ? result.apps : [],
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load portal users."
      );
      setPortalState(null);
    } finally {
      setPortalLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedSlug) void loadPortal(selectedSlug);
    else setPortalState(null);
  }, [loadPortal, selectedSlug]);

  useEffect(() => {
    const from_url = new URLSearchParams(window.location.search).get("app") ?? "";
    void load(from_url);
    const on_pop_state = () => {
      setSelectedSlug(
        new URLSearchParams(window.location.search).get("app") ?? ""
      );
    };
    window.addEventListener("popstate", on_pop_state);
    return () => window.removeEventListener("popstate", on_pop_state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadApp(selectedSlug);
  }, [loadApp, selectedSlug]);

  const createApp = useCallback(async () => {
    if (!appName.trim()) {
      toast.error("Enter an app name.");
      return;
    }
    setBusy(true);
    try {
      const created = await cms_call<CmsApp>("app_create", {
        name: appName,
        description: appDescription,
      });
      toast.success("App created.");
      setAppDialog(false);
      setAppName("");
      setAppDescription("");
      await load(created.slug);
      select_app(created.slug);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the app.");
    } finally {
      setBusy(false);
    }
  }, [appDescription, appName, load, select_app]);

  const openAppEdit = useCallback(() => {
    if (!appState) return;
    const settings = resolve_app_settings(appState.app.settings);
    setAppEditName(appState.app.name);
    setAppEditDescription(appState.app.description);
    setAppEditStatus(appState.app.status === "inactive" ? "inactive" : "active");
    setAppEditCurrency(settings.currency);
    setAppEditLocale(settings.locale);
    setAppEditTimezone(settings.timezone);
    setAppEditCountry(settings.country);
    setAppEditProfile(settings.profile);
    setAppEditIssues([]);
    setAppEditDialog(true);
  }, [appState]);

  const saveAppEdit = useCallback(async () => {
    if (!appState) return;
    if (!appEditName.trim()) {
      toast.error("Enter an app name.");
      return;
    }
    setBusy(true);
    try {
      await cms_call("app_update", {
        id: appState.app.id,
        name: appEditName,
        description: appEditDescription,
        status: appEditStatus,
        settings: {
          ...appState.app.settings,
          currency: appEditCurrency,
          locale: appEditLocale,
          timezone: appEditTimezone,
          country: appEditCountry,
          profile: appEditProfile,
        },
      });
      toast.success("App saved.");
      setAppEditDialog(false);
      await load();
      await loadApp(appState.app.slug);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the app.");
    } finally {
      setBusy(false);
    }
  }, [
    appEditCountry,
    appEditCurrency,
    appEditDescription,
    appEditLocale,
    appEditName,
    appEditProfile,
    appEditStatus,
    appEditTimezone,
    appState,
    load,
    loadApp,
  ]);

  const validateApp = useCallback(async () => {
    if (!appState) return;
    setAppEditValidating(true);
    try {
      const result = await cms_call<{
        valid: boolean;
        issues: ProfileIssueView[];
      }>("app_validate", { id: appState.app.id });
      setAppEditIssues(result.issues ?? []);
      if (result.valid) toast.success("App is valid.");
      else toast.error("Validation found issues.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not validate the app."
      );
    } finally {
      setAppEditValidating(false);
    }
  }, [appState]);

  const validateAppProfile = useCallback(async () => {
    if (!appState) return;
    setAppEditValidating(true);
    try {
      const result = await cms_call<{
        valid: boolean;
        issues: ProfileIssueView[];
        settings_issues: ProfileIssueView[];
      }>("app_profile_validate", {
        app_id: appState.app.id,
        settings: {
          currency: appEditCurrency,
          locale: appEditLocale,
          timezone: appEditTimezone,
          country: appEditCountry,
          profile: appEditProfile,
        },
      });
      const issues = [
        ...(result.settings_issues ?? []),
        ...(result.issues ?? []),
      ];
      setAppEditIssues(issues);
      if (result.valid) toast.success("Mapping is valid.");
      else toast.error("Mapping has issues.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not validate the mapping."
      );
    } finally {
      setAppEditValidating(false);
    }
  }, [
    appEditCountry,
    appEditCurrency,
    appEditLocale,
    appEditProfile,
    appEditTimezone,
    appState,
  ]);

  const openVersions = useCallback(async () => {
    if (!appState) return;
    setVersionsDialog(true);
    setVersionBusy(true);
    try {
      const result = await cms_call<{ versions: AppVersion[] }>(
        "app_versions",
        { id: appState.app.id }
      );
      setVersions(Array.isArray(result.versions) ? result.versions : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load versions."
      );
    } finally {
      setVersionBusy(false);
    }
  }, [appState]);

  const snapshotVersion = useCallback(async () => {
    if (!appState) return;
    setVersionBusy(true);
    try {
      await cms_call("app_version_create", {
        id: appState.app.id,
        name: versionName,
      });
      setVersionName("");
      toast.success("Version saved.");
      const result = await cms_call<{ versions: AppVersion[] }>(
        "app_versions",
        { id: appState.app.id }
      );
      setVersions(Array.isArray(result.versions) ? result.versions : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save the version."
      );
    } finally {
      setVersionBusy(false);
    }
  }, [appState, versionName]);

  const restoreVersion = useCallback(
    async (version: AppVersion) => {
      if (!appState) return;
      const approved = await confirm({
        title: "Restore version?",
        description: `The app will be replaced with version ${version.version}.`,
        confirmLabel: "Restore",
        tone: "destructive",
      });
      if (!approved) return;
      setVersionBusy(true);
      try {
        await cms_call("app_version_restore", { id: version.id });
        toast.success("Version restored.");
        setVersionsDialog(false);
        await load();
        await loadApp(appState.app.slug);
        await loadPortal(appState.app.slug);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not restore the version."
        );
      } finally {
        setVersionBusy(false);
      }
    },
    [appState, confirm, load, loadApp, loadPortal]
  );

  const removeVersion = useCallback(
    async (version: AppVersion) => {
      const approved = await confirm({
        title: "Delete version?",
        description: `Version ${version.version} will be removed from history.`,
        confirmLabel: "Delete",
        tone: "destructive",
      });
      if (!approved) return;
      setVersionBusy(true);
      try {
        await cms_call("app_version_delete", { id: version.id });
        setVersions((current) => current.filter((entry) => entry.id !== version.id));
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not delete the version."
        );
      } finally {
        setVersionBusy(false);
      }
    },
    [confirm]
  );

  const loadShareStats = useCallback(async (list: AppShare[]) => {
    const entries = await Promise.all(
      list.map(async (share) => {
        try {
          const result = await cms_call<{
            counts: {
              last_hour: number;
              last_day: number;
              denied_last_day: number;
            };
            sessions: unknown[];
          }>("app_share_views", { id: share.id });
          return [
            share.id,
            {
              ...result.counts,
              session_count: Array.isArray(result.sessions)
                ? result.sessions.length
                : 0,
            },
          ] as const;
        } catch {
          return null;
        }
      })
    );
    setShareStats(
      Object.fromEntries(
        entries.filter(
          (entry): entry is readonly [string, AppShareStats] => entry !== null
        )
      )
    );
  }, []);

  const openShareDialog = useCallback(
    async (page: CmsAppPage) => {
      if (!appState) return;
      setSharePage(page);
      setShareDialog(true);
      setShareBusy(true);
      setShareExpires("");
      setShareAccessMode("token");
      setShareGroups("");
      setShareDomains("");
      const collection = state.collections.find(
        (entry) => entry.name === page.collection
      );
      setShareFields(
        collection
          ? collection.fields
              .filter((field) => !field.hidden)
              .map((field) => field.name)
          : []
      );
      try {
        const result = await cms_call<{ shares: AppShare[] }>("app_shares", {
          id: appState.app.id,
          page_id: page.id,
        });
        const list = Array.isArray(result.shares) ? result.shares : [];
        setShares(list);
        void loadShareStats(list);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not load share links."
        );
      } finally {
        setShareBusy(false);
      }
    },
    [appState, state.collections, loadShareStats]
  );

  const createShare = useCallback(async () => {
    if (!appState || !sharePage) return;
    setShareBusy(true);
    try {
      const expiresAt = shareExpires
        ? Math.floor(new Date(shareExpires).getTime() / 1000)
        : null;
      await cms_call("app_share_create", {
        id: appState.app.id,
        page_id: sharePage.id,
        public_fields: shareFields,
        expires_at: expiresAt,
        access_mode: shareAccessMode,
        sso_groups: shareGroups
          .split(/[\n,]/)
          .map((entry) => entry.trim())
          .filter(Boolean),
        sso_domains: shareDomains
          .split(/[\n,]/)
          .map((entry) => entry.trim())
          .filter(Boolean),
      });
      toast.success("Share link created.");
      const result = await cms_call<{ shares: AppShare[] }>("app_shares", {
        id: appState.app.id,
        page_id: sharePage.id,
      });
      const list = Array.isArray(result.shares) ? result.shares : [];
      setShares(list);
      void loadShareStats(list);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not create the share link."
      );
    } finally {
      setShareBusy(false);
    }
  }, [
    appState,
    shareAccessMode,
    shareDomains,
    shareExpires,
    shareFields,
    shareGroups,
    sharePage,
    loadShareStats,
  ]);

  const revokeShare = useCallback(
    async (share: AppShare) => {
      setShareBusy(true);
      try {
        await cms_call("app_share_revoke", { id: share.id });
        setShares((current) =>
          current.map((entry) =>
            entry.id === share.id
              ? { ...entry, revoked_at: Math.floor(Date.now() / 1000) }
              : entry
          )
        );
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not revoke the link."
        );
      } finally {
        setShareBusy(false);
      }
    },
    []
  );

  const rotateShare = useCallback(async (share: AppShare) => {
    setShareBusy(true);
    try {
      const updated = await cms_call<AppShare>("app_share_rotate", {
        id: share.id,
      });
      setShares((current) =>
        current.map((entry) => (entry.id === share.id ? updated : entry))
      );
      toast.success("Share link rotated.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not rotate the link."
      );
    } finally {
      setShareBusy(false);
    }
  }, []);

  const deleteShare = useCallback(async (share: AppShare) => {
    setShareBusy(true);
    try {
      await cms_call("app_share_delete", { id: share.id });
      setShares((current) => current.filter((entry) => entry.id !== share.id));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not delete the link."
      );
    } finally {
      setShareBusy(false);
    }
  }, []);

  const copyShare = useCallback(async (share: AppShare) => {
    const url = `${window.location.origin}/share/${share.token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied.");
    } catch {
      toast.error("Could not copy the link.");
    }
  }, []);

  const openDataDialog = useCallback(async () => {
    if (!appState) return;
    setDataDialog(true);
    setDataBusy(true);
    setDataEditId(null);
    setDataName("");
    setDataBaseUrl("");
    setDataHosts("");
    setDataHeaders("{}");
    setDataVersions([]);
    try {
      const result = await cms_call<{ datasources: AppDatasource[] }>(
        "app_datasources",
        { id: appState.app.id }
      );
      setDatasources(Array.isArray(result.datasources) ? result.datasources : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load datasources."
      );
    } finally {
      setDataBusy(false);
    }
  }, [appState]);

  const loadDatasourceVersions = useCallback(async (datasourceId: string) => {
    try {
      const result = await cms_call<{ versions: AppDatasourceSecret[] }>(
        "app_datasource_versions",
        { id: datasourceId }
      );
      setDataVersions(Array.isArray(result.versions) ? result.versions : []);
    } catch {
      setDataVersions([]);
    }
  }, []);

  const editDatasource = useCallback(
    async (datasource: AppDatasource) => {
      setDataEditId(datasource.id);
      setDataName(datasource.name);
      setDataBaseUrl(datasource.base_url);
      setDataHosts(datasource.allowed_hosts.join("\n"));
      setDataHeaders("{}");
      await loadDatasourceVersions(datasource.id);
    },
    [loadDatasourceVersions]
  );

  const reencryptDatasources = useCallback(async () => {
    setDataBusy(true);
    try {
      const result = await cms_call<{
        reencrypted: number;
        failed: number;
      }>("app_datasource_reencrypt");
      toast.success(
        `${result.reencrypted} reencrypted, ${result.failed} failed.`
      );
      if (dataEditId) await loadDatasourceVersions(dataEditId);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not re-encrypt secrets."
      );
    } finally {
      setDataBusy(false);
    }
  }, [dataEditId, loadDatasourceVersions]);

  const rotateDatasource = useCallback(async () => {
    if (!dataEditId) return;
    let headers: Record<string, string>;
    try {
      const parsed = JSON.parse(dataHeaders || "{}") as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Headers must be a JSON object.");
      }
      headers = Object.fromEntries(
        Object.entries(parsed as Record<string, unknown>).map(([key, value]) => [
          key,
          String(value),
        ])
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Headers must be a JSON object."
      );
      return;
    }
    if (Object.keys(headers).length === 0) {
      toast.error("Enter headers to rotate the secret.");
      return;
    }
    setDataBusy(true);
    try {
      await cms_call("app_datasource_rotate", {
        id: dataEditId,
        headers,
      });
      setDataHeaders("{}");
      await loadDatasourceVersions(dataEditId);
      toast.success("Datasource secret rotated.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not rotate the secret."
      );
    } finally {
      setDataBusy(false);
    }
  }, [dataEditId, dataHeaders, loadDatasourceVersions]);

  const loadLogic = useCallback(async () => {
    if (!appState) return;
    setLogicBusy(true);
    try {
      const result = await cms_call<{ logic: AppLogicEntry[] }>(
        "app_logic_list",
        { id: appState.app.id }
      );
      setLogicEntries(Array.isArray(result.logic) ? result.logic : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load logic."
      );
    } finally {
      setLogicBusy(false);
    }
  }, [appState]);

  const openLogic = useCallback(() => {
    setLogicDialog(true);
    setLogicEditId(null);
    setLogicName("");
    setLogicBody("return { total: (input.rows || []).length };");
    setLogicInput('{"rows":[]}');
    setLogicResult("");
    void loadLogic();
  }, [loadLogic]);

  const editLogic = useCallback((entry: AppLogicEntry) => {
    setLogicEditId(entry.id);
    setLogicName(entry.name);
    setLogicBody(entry.body);
    setLogicResult("");
  }, []);

  const saveLogic = useCallback(async () => {
    if (!appState) return;
    if (!logicName.trim()) {
      toast.error("Enter a logic name.");
      return;
    }
    setLogicBusy(true);
    try {
      await cms_call("app_logic_save", {
        id: appState.app.id,
        logic_id: logicEditId || undefined,
        name: logicName,
        body: logicBody,
      });
      toast.success("Logic saved.");
      setLogicEditId(null);
      setLogicName("");
      await loadLogic();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save the logic."
      );
    } finally {
      setLogicBusy(false);
    }
  }, [appState, loadLogic, logicBody, logicEditId, logicName]);

  const deleteLogic = useCallback(
    async (entry: AppLogicEntry) => {
      if (!appState) return;
      const approved = await confirm({
        title: "Delete logic?",
        description: `"${entry.name}" will be removed from this app.`,
        confirmLabel: "Delete",
        tone: "destructive",
      });
      if (!approved) return;
      setLogicBusy(true);
      try {
        await cms_call("app_logic_delete", {
          id: appState.app.id,
          logic_id: entry.id,
        });
        if (logicEditId === entry.id) {
          setLogicEditId(null);
          setLogicName("");
          setLogicBody("");
        }
        await loadLogic();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not delete the logic."
        );
      } finally {
        setLogicBusy(false);
      }
    },
    [appState, confirm, loadLogic, logicEditId]
  );

  const testLogic = useCallback(async () => {
    let input: Record<string, unknown>;
    try {
      const parsed = JSON.parse(logicInput || "{}") as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Input must be a JSON object.");
      }
      input = parsed as Record<string, unknown>;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Input must be a JSON object."
      );
      return;
    }
    setLogicBusy(true);
    try {
      const result = await cms_call<{ result: unknown }>("app_logic_test", {
        body: logicBody,
        input,
      });
      setLogicResult(JSON.stringify(result.result, null, 2));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not run the logic."
      );
    } finally {
      setLogicBusy(false);
    }
  }, [logicBody, logicInput]);

  const restoreDatasourceVersion = useCallback(
    async (version: AppDatasourceSecret) => {
      if (!dataEditId) return;
      setDataBusy(true);
      try {
        await cms_call("app_datasource_restore", {
          id: dataEditId,
          version_id: version.id,
        });
        await loadDatasourceVersions(dataEditId);
        toast.success("Secret version restored.");
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not restore the secret version."
        );
      } finally {
        setDataBusy(false);
      }
    },
    [dataEditId, loadDatasourceVersions]
  );

  const saveDatasource = useCallback(async () => {
    if (!appState) return;
    if (!dataName.trim()) {
      toast.error("Enter a datasource name.");
      return;
    }
    let headers: Record<string, string> = {};
    try {
      const parsed = JSON.parse(dataHeaders || "{}") as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Headers must be a JSON object.");
      }
      headers = Object.fromEntries(
        Object.entries(parsed as Record<string, unknown>).map(([key, value]) => [
          key,
          String(value),
        ])
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Headers must be a JSON object."
      );
      return;
    }
    setDataBusy(true);
    try {
      const allowed_hosts = dataHosts
        .split(/[\n,]+/)
        .map((entry) => entry.trim())
        .filter(Boolean);
      const payload = {
        id: appState.app.id,
        name: dataName,
        base_url: dataBaseUrl,
        allowed_hosts,
        ...(dataEditId && dataHeaders.trim() === "{}" ? {} : { headers }),
      };
      if (dataEditId) {
        await cms_call("app_datasource_update", {
          ...payload,
          id: dataEditId,
        });
      } else {
        await cms_call("app_datasource_create", payload);
      }
      toast.success("Datasource saved.");
      setDataEditId(null);
      setDataName("");
      setDataBaseUrl("");
      setDataHosts("");
      setDataHeaders("{}");
      setDataVersions([]);
      const result = await cms_call<{ datasources: AppDatasource[] }>(
        "app_datasources",
        { id: appState.app.id }
      );
      setDatasources(Array.isArray(result.datasources) ? result.datasources : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save the datasource."
      );
    } finally {
      setDataBusy(false);
    }
  }, [
    appState,
    dataBaseUrl,
    dataEditId,
    dataHeaders,
    dataHosts,
    dataName,
  ]);

  const removeDatasource = useCallback(
    async (datasource: AppDatasource) => {
      const approved = await confirm({
        title: "Delete datasource?",
        description: `"${datasource.name}" and its stored headers will be removed.`,
        confirmLabel: "Delete",
        tone: "destructive",
      });
      if (!approved) return;
      setDataBusy(true);
      try {
        await cms_call("app_datasource_delete", { id: datasource.id });
        setDatasources((current) =>
          current.filter((entry) => entry.id !== datasource.id)
        );
        if (dataEditId === datasource.id) {
          setDataEditId(null);
          setDataVersions([]);
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not delete the datasource."
        );
      } finally {
        setDataBusy(false);
      }
    },
    [confirm, dataEditId]
  );

  const openPageDialog = useCallback(
    (page?: CmsAppPage) => {
      setPageEditId(page?.id ?? null);
      setPageName(page?.name ?? "");
      setPageType(page?.type ?? "list");
      setPageCollection(page?.collection ?? "");
      setPageAudience(page?.audience ?? "staff");
      const settings = page?.settings ?? {};
      const reportId =
        typeof settings.report_id === "string"
          ? settings.report_id
          : Array.isArray(settings.report_ids) &&
              typeof settings.report_ids[0] === "string"
            ? settings.report_ids[0]
            : "";
      setPageReportId(reportId);
      setPageExtension(
        typeof settings.extension === "string"
          ? settings.extension
          : typeof settings.key === "string"
            ? settings.key
            : ""
      );
      setPageDialog(true);
    },
    []
  );

  const savePage = useCallback(async () => {
    if (!appState) return;
    if (!pageName.trim()) {
      toast.error("Enter a page name.");
      return;
    }
    if (
      (pageType === "list" || pageType === "detail" || pageType === "form") &&
      !pageCollection
    ) {
      toast.error("Choose a collection for this page.");
      return;
    }
    const current = pageEditId
      ? appState.pages.find((page) => page.id === pageEditId)
      : null;
    const settings = { ...(current?.settings ?? {}) };
    if (pageType === "dashboard") {
      delete settings.report_ids;
      if (pageReportId) settings.report_id = pageReportId;
      else delete settings.report_id;
    } else {
      delete settings.report_id;
      delete settings.report_ids;
    }
    if (pageType === "custom") {
      const extension = pageExtension.trim();
      if (extension) settings.extension = extension;
      else delete settings.extension;
      delete settings.key;
    }
    const collection =
      pageType === "custom" || pageType === "canvas"
        ? null
        : pageCollection || null;
    setBusy(true);
    try {
      if (pageEditId) {
        await cms_call("app_page_update", {
          id: pageEditId,
          name: pageName,
          type: pageType,
          collection,
          audience: pageAudience,
          settings,
        });
        toast.success("Page saved.");
      } else {
        await cms_call("app_page_create", {
          app_id: appState.app.id,
          name: pageName,
          type: pageType,
          collection,
          audience: pageAudience,
          settings,
        });
        toast.success("Page created.");
      }
      setPageDialog(false);
      setPageEditId(null);
      setPageName("");
      setPageCollection("");
      setPageAudience("staff");
      setPageReportId("");
      setPageExtension("");
      await loadApp(appState.app.slug);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the page.");
    } finally {
      setBusy(false);
    }
  }, [
    appState,
    loadApp,
    pageAudience,
    pageCollection,
    pageEditId,
    pageExtension,
    pageName,
    pageReportId,
    pageType,
  ]);

  const openMenuDialog = useCallback((item?: CmsAppMenuItem) => {
    setMenuEditId(item?.id ?? null);
    setMenuLabel(item?.label ?? "");
    setMenuPageId(item?.page_id ?? "");
    setMenuTarget(item?.url ? "url" : "page");
    setMenuUrl(item?.url ?? "");
    setMenuRoles(item?.roles ?? []);
    setMenuDialog(true);
  }, []);

  const saveMenu = useCallback(async () => {
    if (!appState) return;
    if (!menuLabel.trim()) {
      toast.error("Enter a menu label.");
      return;
    }
    if (menuTarget === "page" && !menuPageId) {
      toast.error("Choose a page.");
      return;
    }
    if (menuTarget === "url" && !menuUrl.trim()) {
      toast.error("Enter a URL.");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        label: menuLabel,
        page_id: menuTarget === "page" ? menuPageId : null,
        url: menuTarget === "url" ? menuUrl.trim() : null,
        roles: menuRoles,
      };
      if (menuEditId) {
        await cms_call("app_menu_update", { id: menuEditId, ...payload });
        toast.success("Menu item saved.");
      } else {
        await cms_call("app_menu_create", {
          app_id: appState.app.id,
          ...payload,
        });
        toast.success("Menu item added.");
      }
      setMenuDialog(false);
      setMenuEditId(null);
      setMenuLabel("");
      setMenuPageId("");
      setMenuTarget("page");
      setMenuUrl("");
      setMenuRoles([]);
      await loadApp(appState.app.slug);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the menu item.");
    } finally {
      setBusy(false);
    }
  }, [appState, loadApp, menuEditId, menuLabel, menuPageId, menuRoles, menuTarget, menuUrl]);

  const openQueryDialog = useCallback(async (query?: CmsAppQuery) => {
    if (appState && datasources.length === 0) {
      try {
        const result = await cms_call<{ datasources: AppDatasource[] }>(
          "app_datasources",
          { id: appState.app.id }
        );
        setDatasources(
          Array.isArray(result.datasources) ? result.datasources : []
        );
      } catch {
        /* The query can still use absolute URLs. */
      }
    }
    setQueryEditId(query?.id ?? null);
    setQueryName(query?.name ?? "");
    setQueryType(query?.type ?? "collection");
    setQueryPageId(query?.page_id ?? "");
    setQueryCollection(String(query?.config.collection ?? ""));
    setQueryLimit(String(query?.config.limit ?? 25));
    setQueryKey(String(query?.config.key ?? ""));
    setQueryFilter(JSON.stringify(query?.config.filter ?? {}, null, 2));
    setQueryUrl(String(query?.config.url ?? query?.config.path ?? ""));
    setQueryDatasource(String(query?.config.datasource_id ?? ""));
    setQueryMethod(String(query?.config.method ?? "GET"));
    setQueryHeaders(
      JSON.stringify(query?.config.headers ?? {}, null, 2)
    );
    setQueryBody(
      typeof query?.config.body === "string"
        ? query.config.body
        : query?.config.body
          ? JSON.stringify(query.config.body, null, 2)
          : ""
    );
    setQueryResponsePath(String(query?.config.response_path ?? ""));
    setQueryCacheTtl(String(query?.cache_ttl ?? 0));
    setQueryRoles(query?.roles ?? []);
    setQueryDialog(true);
  }, [appState, datasources.length]);

  const saveQuery = useCallback(async () => {
    if (!appState) return;
    if (!queryName.trim()) {
      toast.error("Enter a query name.");
      return;
    }
    if (queryType !== "http" && !queryCollection) {
      toast.error("Choose a collection.");
      return;
    }
    if (queryType === "http" && !queryUrl.trim() && !queryDatasource) {
      toast.error("Enter a URL or choose a datasource.");
      return;
    }
    let filter: Record<string, unknown> = {};
    if (queryType !== "http") {
      try {
        const parsed = JSON.parse(queryFilter || "{}") as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("Filter must be a JSON object.");
        }
        filter = parsed as Record<string, unknown>;
      } catch {
        toast.error("Filter must be a JSON object.");
        return;
      }
    }
    if (queryType === "record" && !queryKey.trim()) {
      toast.error("Enter the record key.");
      return;
    }
    let headers: Record<string, unknown> = {};
    if (queryType === "http") {
      try {
        const parsed = JSON.parse(queryHeaders || "{}") as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("Headers must be a JSON object.");
        }
        headers = parsed as Record<string, unknown>;
      } catch {
        toast.error("Headers must be a JSON object.");
        return;
      }
    }
    const config: Record<string, unknown> =
      queryType === "http"
        ? {
            url: queryUrl.trim(),
            datasource_id: queryDatasource || undefined,
            method: queryMethod,
            headers,
            body: queryBody,
            response_path: queryResponsePath.trim(),
          }
        : {
            collection: queryCollection,
            filter,
            limit: Number(queryLimit) || 25,
          };
    if (queryType === "record") config.key = queryKey.trim();
    setBusy(true);
    try {
      if (queryEditId) {
        await cms_call("app_query_update", {
          id: queryEditId,
          page_id: queryPageId || null,
          name: queryName,
          type: queryType,
          run_on: "page_load",
          cache_ttl: Number(queryCacheTtl) || 0,
          roles: queryRoles,
          config,
        });
        toast.success("Query saved.");
      } else {
        await cms_call("app_query_create", {
          app_id: appState.app.id,
          page_id: queryPageId || null,
          name: queryName,
          type: queryType,
          run_on: "page_load",
          cache_ttl: Number(queryCacheTtl) || 0,
          roles: queryRoles,
          config,
        });
        toast.success("Query created.");
      }
      setQueryDialog(false);
      setQueryEditId(null);
      setQueryName("");
      setQueryCollection("");
      setQueryFilter("{}");
      setQueryPageId("");
      setQueryKey("");
      setQueryType("collection");
      setQueryUrl("");
      setQueryDatasource("");
      setQueryMethod("GET");
      setQueryHeaders("{}");
      setQueryBody("");
      setQueryResponsePath("");
      setQueryCacheTtl("0");
      setQueryRoles([]);
      await loadApp(appState.app.slug);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the query.");
    } finally {
      setBusy(false);
    }
  }, [
    appState,
    loadApp,
    queryBody,
    queryCacheTtl,
    queryCollection,
    queryDatasource,
    queryEditId,
    queryFilter,
    queryHeaders,
    queryKey,
    queryLimit,
    queryMethod,
    queryName,
    queryPageId,
    queryResponsePath,
    queryRoles,
    queryType,
    queryUrl,
  ]);

  const removeQuery = useCallback(
    async (query: CmsAppQuery) => {
      if (!appState) return;
      setBusy(true);
      try {
        await cms_call("app_query_delete", { id: query.id });
        toast.success("Query deleted.");
        await loadApp(appState.app.slug);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not delete the query.");
      } finally {
        setBusy(false);
      }
    },
    [appState, loadApp]
  );

  const previewQuery = useCallback(async (query: CmsAppQuery) => {
    setBusy(true);
    try {
      const result = await cms_call<Record<string, unknown>>("app_query_run", {
        id: query.id,
      });
      setQueryPreview(JSON.stringify(result, null, 2));
      setQueryPreviewOpen(true);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not run the query."
      );
    } finally {
      setBusy(false);
    }
  }, []);

  const restorePageRevision = useCallback(
    async (revisionId: string) => {
      if (!appState) return;
      setBusy(true);
      try {
        await cms_call("app_page_restore", { id: revisionId });
        toast.success("Page revision restored.");
        setSettingsPage(null);
        await loadApp(appState.app.slug);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not restore the revision."
        );
      } finally {
        setBusy(false);
      }
    },
    [appState, loadApp]
  );

  const savePageSettings = useCallback(async () => {
    if (!settingsPage || !appState) return;
    let settings: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(settingsJson || "{}") as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Settings must be a JSON object.");
      }
      settings = parsed as Record<string, unknown>;
    } catch {
      toast.error("Settings must be a JSON object.");
      return;
    }
    setBusy(true);
    try {
      await cms_call("app_page_update", {
        id: settingsPage.id,
        settings,
      });
      toast.success("Page settings saved.");
      setSettingsPage(null);
      await loadApp(appState.app.slug);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save page settings."
      );
    } finally {
      setBusy(false);
    }
  }, [appState, loadApp, settingsJson, settingsPage]);

  const togglePage = useCallback(
    async (page: CmsAppPage) => {
      if (!appState) return;
      setBusy(true);
      try {
        await cms_call("app_page_status", {
          id: page.id,
          status: page.status === "published" ? "draft" : "published",
        });
        toast.success(page.status === "published" ? "Page unpublished." : "Page published.");
        await loadApp(appState.app.slug);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not change the page.");
      } finally {
        setBusy(false);
      }
    },
    [appState, loadApp]
  );

  const removePage = useCallback(
    async (page: CmsAppPage) => {
      if (!appState) return;
      const approved = await confirm({
        title: "Delete page?",
        description: `“${page.name}” and its menu links and queries will be removed.`,
        confirmLabel: "Delete",
        tone: "destructive",
      });
      if (!approved) return;
      setBusy(true);
      try {
        await cms_call("app_page_delete", { id: page.id });
        toast.success("Page deleted.");
        await loadApp(appState.app.slug);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not delete the page.");
      } finally {
        setBusy(false);
      }
    },
    [appState, confirm, loadApp]
  );

  const removeMenu = useCallback(
    async (item: CmsAppMenuItem) => {
      if (!appState) return;
      setBusy(true);
      try {
        await cms_call("app_menu_delete", { id: item.id });
        toast.success("Menu item removed.");
        await loadApp(appState.app.slug);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not remove the menu item.");
      } finally {
        setBusy(false);
      }
    },
    [appState, loadApp]
  );

  const removeApp = useCallback(async () => {
    if (!appState) return;
    const approved = await confirm({
      title: "Delete app?",
      description: `“${appState.app.name}” will be removed with all pages and menu items.`,
      confirmLabel: "Delete",
      tone: "destructive",
    });
    if (!approved) return;
    setBusy(true);
    try {
      await cms_call("app_delete", { id: appState.app.id });
      toast.success("App deleted.");
      setAppState(null);
      setSelectedSlug("");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the app.");
    } finally {
      setBusy(false);
    }
  }, [appState, confirm, load]);

  const refreshPortal = useCallback(async () => {
    if (selectedSlug) await loadPortal(selectedSlug);
  }, [loadPortal, selectedSlug]);

  const saveAccess = useCallback(
    async (roleId: number, access: string, pageIds: string[] = []) => {
      if (!appState) return;
      setBusy(true);
      try {
        await cms_call("app_access_save", {
          app_id: appState.app.id,
          role_id: roleId,
          access,
          page_ids: pageIds,
        });
        await loadApp(appState.app.slug);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not save access.");
      } finally {
        setBusy(false);
      }
    },
    [appState, loadApp]
  );

  const openAccessPages = useCallback(
    (role: CmsRole) => {
      const entry = appState?.access.find((item) => item.role_id === role.id);
      const pageIds = entry?.page_ids ?? [];
      setAccessPagesRole(role);
      setAccessAllPages(pageIds.length === 0);
      setAccessPageIds(pageIds);
    },
    [appState]
  );

  const saveAccessPages = useCallback(async () => {
    if (!appState || !accessPagesRole) return;
    if (!accessAllPages && accessPageIds.length === 0) {
      toast.error("Choose at least one page.");
      return;
    }
    setBusy(true);
    try {
      await cms_call("app_access_save", {
        app_id: appState.app.id,
        role_id: accessPagesRole.id,
        access: accessMap.get(accessPagesRole.id) ?? "view",
        page_ids: accessAllPages ? [] : accessPageIds,
      });
      toast.success("Page access saved.");
      setAccessPagesRole(null);
      await loadApp(appState.app.slug);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save page access."
      );
    } finally {
      setBusy(false);
    }
  }, [accessAllPages, accessPageIds, accessPagesRole, accessMap, appState, loadApp]);

  const openPortalUserEdit = useCallback((user: PortalUser) => {
    setEditPortalUser(user);
    setEditPortalName(user.name);
    setEditPortalRoleId(String(user.role_id));
    setEditPortalStatus(user.status);
  }, []);

  const savePortalUserEdit = useCallback(async () => {
    if (!editPortalUser) return;
    setBusy(true);
    try {
      await cms_call("portal_user_update", {
        id: editPortalUser.id,
        name: editPortalName,
        role_id: editPortalRoleId,
        status: editPortalStatus,
      });
      toast.success("Portal user saved.");
      setEditPortalUser(null);
      await refreshPortal();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save the portal user."
      );
    } finally {
      setBusy(false);
    }
  }, [editPortalName, editPortalRoleId, editPortalStatus, editPortalUser, refreshPortal]);

  const revokePortalInvite = useCallback(
    async (inviteId: string) => {
      setBusy(true);
      try {
        await cms_call("portal_invite_revoke", { id: inviteId });
        toast.success("Invitation revoked.");
        await refreshPortal();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not revoke the invitation."
        );
      } finally {
        setBusy(false);
      }
    },
    [refreshPortal]
  );

  const revokePortalSession = useCallback(
    async (sessionId: string) => {
      setBusy(true);
      try {
        await cms_call("portal_session_revoke", { id: sessionId });
        toast.success("Session revoked.");
        await refreshPortal();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not revoke the session."
        );
      } finally {
        setBusy(false);
      }
    },
    [refreshPortal]
  );

  const generateAiDraft = useCallback(async () => {
    if (!aiPrompt.trim()) {
      toast.error("Describe the app you want.");
      return;
    }
    setAiBusy(true);
    try {
      const result = await cms_call<{ manifest: unknown; model: string }>(
        "ai_app_draft",
        { prompt: aiPrompt }
      );
      setImportJson(JSON.stringify(result.manifest, null, 2));
      setImportName("");
      setImportSlug("");
      setAiDialog(false);
      setImportDialog(true);
      toast.success(`Draft generated with ${result.model}. Review it before import.`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not generate the draft."
      );
    } finally {
      setAiBusy(false);
    }
  }, [aiPrompt]);

  const importApp = useCallback(async () => {
    let manifest: unknown;
    try {
      manifest = JSON.parse(importJson);
    } catch {
      toast.error("The app manifest is not valid JSON.");
      return;
    }
    setBusy(true);
    try {
      const created = await cms_call<CmsApp>("app_import", {
        manifest,
        name: importName || undefined,
        slug: importSlug || undefined,
      });
      toast.success("App imported.");
      setImportDialog(false);
      setImportJson("");
      setImportName("");
      setImportSlug("");
      await load(created.slug);
      select_app(created.slug);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not import the app."
      );
    } finally {
      setBusy(false);
    }
  }, [importJson, importName, importSlug, load, select_app]);

  const exportApp = useCallback(async () => {
    if (!appState) return;
    setBusy(true);
    try {
      const manifest = await cms_call<AppManifest>("app_export", {
        id: appState.app.id,
      });
      const blob = new Blob([JSON.stringify(manifest, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${appState.app.slug}-app.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("App manifest exported.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not export the app."
      );
    } finally {
      setBusy(false);
    }
  }, [appState]);

  useSetNavbarMeta(
    useMemo(
      () => ({
        section: appState ? "Apps" : undefined,
        title: appState?.app.name,
        onBack: appState ? () => select_app("") : null,
        rightSidebarPanel: appState
          ? {
              title: "Export",
              icon: <Download className="size-4" />,
              active: true,
              onOpen: () => {},
              onClose: () => {},
              content: (
                <div className="app-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                  <p className="truncate text-sm font-medium">
                    {appState.app.name}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => void exportApp()}
                    disabled={busy}
                  >
                    <Download className="size-4" />
                    Export
                  </Button>
                </div>
              ),
            }
          : undefined,
      }),
      [appState, busy, exportApp, select_app]
    )
  );

  const inviteUser = useCallback(async () => {
    if (!appState) return;
    if (!inviteEmail.trim()) {
      toast.error("Enter the portal user's email.");
      return;
    }
    const roleId = Number(inviteRoleId || portalState?.roles.find((role) => !role.admin_access)?.id || 0);
    if (!roleId) {
      toast.error("Choose a portal role.");
      return;
    }
    setBusy(true);
    try {
      const result = await cms_call<{ path: string; url: string }>(
        "portal_invite_create",
        {
          email: inviteEmail,
          name: inviteName,
          role_id: roleId,
          app_ids: [appState.app.slug],
        }
      );
      setInviteResult(result.url || result.path);
      setInviteEmail("");
      setInviteName("");
      toast.success("Invitation created.");
      await refreshPortal();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not create the invitation."
      );
    } finally {
      setBusy(false);
    }
  }, [appState, inviteEmail, inviteName, inviteRoleId, portalState, refreshPortal]);

  const updatePageAudience = useCallback(
    async (page: CmsAppPage, audience: AppAudience) => {
      if (!appState) return;
      setBusy(true);
      try {
        await cms_call("app_page_update", { id: page.id, audience });
        toast.success("Page audience updated.");
        await loadApp(appState.app.slug);
        await refreshPortal();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not update the page."
        );
      } finally {
        setBusy(false);
      }
    },
    [appState, loadApp, refreshPortal]
  );

  const togglePortalUser = useCallback(
    async (user: PortalUser) => {
      setBusy(true);
      try {
        await cms_call("portal_user_status", {
          id: user.id,
          status: user.status === "active" ? "disabled" : "active",
        });
        toast.success(
          user.status === "active" ? "Portal user disabled." : "Portal user enabled."
        );
        await refreshPortal();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not update the user."
        );
      } finally {
        setBusy(false);
      }
    },
    [refreshPortal]
  );

  const removePortalUser = useCallback(
    async (user: PortalUser) => {
      const approved = await confirm({
        title: "Delete portal user?",
        description: `“${user.email}” will lose access and all linked records.`,
        confirmLabel: "Delete",
        tone: "destructive",
      });
      if (!approved) return;
      setBusy(true);
      try {
        await cms_call("portal_user_delete", { id: user.id });
        toast.success("Portal user deleted.");
        setPortalUser(null);
        await refreshPortal();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not delete the user."
        );
      } finally {
        setBusy(false);
      }
    },
    [confirm, refreshPortal]
  );

  const resetUserSessions = useCallback(
    async (user: PortalUser) => {
      setBusy(true);
      try {
        await cms_call("portal_user_reset_sessions", { id: user.id });
        toast.success("All portal sessions revoked.");
        await refreshPortal();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not revoke sessions."
        );
      } finally {
        setBusy(false);
      }
    },
    [refreshPortal]
  );

  const impersonateUser = useCallback(async (user: PortalUser) => {
    const popup = window.open("about:blank", "_blank");
    if (popup) popup.opener = null;
    setBusy(true);
    try {
      const result = await cms_call<{ url: string }>("portal_impersonate", {
        id: user.id,
      });
      const target = result.url || "/portal";
      if (popup) popup.location.href = target;
      else window.location.href = target;
    } catch (error) {
      if (popup) popup.close();
      toast.error(
        error instanceof Error ? error.message : "Could not start impersonation."
      );
    } finally {
      setBusy(false);
    }
  }, []);

  const grantAppAccess = useCallback(async () => {
    if (!portalUser || !appState) return;
    const roleId = Number(accessRoleId || portalUser.role_id);
    if (!roleId) {
      toast.error("Choose a role.");
      return;
    }
    setBusy(true);
    try {
      await cms_call("portal_app_access_save", {
        user_id: portalUser.id,
        app_id: accessAppId || appState.app.id,
        role_id: roleId,
        access: "view",
      });
      toast.success("App access saved.");
      await refreshPortal();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save app access."
      );
    } finally {
      setBusy(false);
    }
  }, [accessAppId, accessRoleId, appState, portalUser, refreshPortal]);

  const revokeAppAccess = useCallback(
    async (appId: string) => {
      if (!portalUser) return;
      setBusy(true);
      try {
        await cms_call("portal_app_access_save", {
          user_id: portalUser.id,
          app_id: appId,
          role_id: portalUser.role_id,
          access: "none",
        });
        await refreshPortal();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not remove app access."
        );
      } finally {
        setBusy(false);
      }
    },
    [portalUser, refreshPortal]
  );

  const addLink = useCallback(async () => {
    if (!portalUser) return;
    if (!linkCollection || !linkRecordKey.trim()) {
      toast.error("Choose a collection and enter a record key.");
      return;
    }
    setBusy(true);
    try {
      await cms_call("portal_link_save", {
        user_id: portalUser.id,
        collection: linkCollection,
        record_key: linkRecordKey,
      });
      setLinkRecordKey("");
      toast.success("Record linked.");
      await refreshPortal();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not link the record."
      );
    } finally {
      setBusy(false);
    }
  }, [linkCollection, linkRecordKey, portalUser, refreshPortal]);

  const removeLink = useCallback(
    async (linkId: number) => {
      setBusy(true);
      try {
        await cms_call("portal_link_delete", { id: linkId });
        await refreshPortal();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not remove the link."
        );
      } finally {
        setBusy(false);
      }
    },
    [refreshPortal]
  );

  const appList = (
    <div className="overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>App</TableHead>
            <TableHead className="w-24">Pages</TableHead>
            <TableHead className="w-40">Updated</TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {state.apps.map((app) => (
            <TableRow
              key={app.id}
              className="cursor-pointer"
              onClick={() => select_app(app.slug)}
            >
              <TableCell>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{app.name}</span>
                  {app.status !== "active" ? (
                    <Badge variant="secondary" className="rounded-md text-xs">
                      inactive
                    </Badge>
                  ) : null}
                </div>
                {app.description ? (
                  <p className="mt-1 max-w-md truncate text-xs text-muted-foreground">
                    {app.description}
                  </p>
                ) : null}
              </TableCell>
              <TableCell className="text-sm tabular-nums">
                {app.page_count ?? 0}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {format_relative(app.updated_at)}
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Actions for ${app.name}`}
                        title="Actions"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <EllipsisVertical
                          className="size-4"
                          strokeWidth={2.75}
                        />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem asChild>
                        <Link
                          href={`/app/${app.slug}?preview=1`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Play />
                          Preview
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link
                          href={`/portal/${app.slug}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <ExternalLink />
                          Portal
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => select_app(app.slug)}>
                        <LayoutGrid />
                        Manage
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="app-page">
      {dialog}
      <PageActionsPortal>
        <Button
          type="button"
          size="icon"
          title="New app"
          aria-label="New app"
          onClick={() => setAppDialog(true)}
        >
          <Plus className="size-4" />
        </Button>
        <PageActions
          items={[
            {
              label: "Refresh",
              icon: <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} />,
              disabled: loading,
              onSelect: () => void load(),
            },
            ...(appState
              ? [
                  ...(appState.pages.some(
                    (page) => page.audience === "staff"
                  )
                    ? [
                        {
                          label: "Open",
                          icon: <ExternalLink className="size-4" />,
                          href: `/app/${appState.app.slug}?preview=1`,
                          external: true,
                        },
                      ]
                    : []),
                  ...(appState.pages.some(
                    (page) =>
                      page.status === "published" &&
                      page.audience === "portal"
                  )
                    ? [
                        {
                          label: "Portal",
                          icon: <Shield className="size-4" />,
                          href: `/portal/${appState.app.slug}`,
                          external: true,
                        },
                      ]
                    : []),
                  {
                    label: "Edit",
                    icon: <Pencil className="size-4" />,
                    disabled: busy,
                    onSelect: openAppEdit,
                  },
                  {
                    label: "Versions",
                    icon: <History className="size-4" />,
                    disabled: busy,
                    onSelect: () => void openVersions(),
                  },
                  {
                    label: "Data",
                    icon: <Database className="size-4" />,
                    disabled: busy,
                    onSelect: () => void openDataDialog(),
                  },
                  {
                    label: "Logic",
                    icon: <Code2 className="size-4" />,
                    disabled: busy,
                    onSelect: openLogic,
                  },
                ]
              : []),
            {
              label: "Import",
              icon: <Upload className="size-4" />,
              onSelect: () => setImportDialog(true),
            },
            {
              label: "Draft",
              icon: <Sparkles className="size-4" />,
              onSelect: () => setAiDialog(true),
            },
          ]}
 />
      </PageActionsPortal>

      <section className="min-w-0 space-y-5">
        {!selectedSlug ? (
          loading ? (
            <div className="flex items-center gap-2 bg-background p-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading apps…
            </div>
          ) : state.apps.length === 0 ? (
            <EmptyState
              icon={<LayoutGrid className="size-5" />}
              title="No apps"
            />
          ) : (
            appList
          )
        ) : appLoading ? (
          <div className="flex items-center gap-2 bg-background p-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading app…
          </div>
        ) : !appState ? (
          <EmptyState
            icon={<LayoutGrid className="size-5" />}
            title="Select an app"
          />
        ) : (
            <>
              <section className="space-y-3">
                <h3 className="text-sm font-semibold">Pages</h3>
                <div className="overflow-hidden bg-background">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="hidden sm:table-cell">Collection</TableHead>
                        <TableHead>Audience</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label="Add page"
                            onClick={() => setPageDialog(true)}
                          >
                            <Plus className="size-3.5" />
                            Add
                          </Button>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {appState.pages.map((page) => (
                        <TableRow key={page.id}>
                          <TableCell className="font-medium">
                            {page.name}
                            <div className="font-mono text-xs text-muted-foreground">
 /{page.slug}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs capitalize">{page.type}</TableCell>
                          <TableCell className="hidden font-mono text-xs text-muted-foreground sm:table-cell">
                            {page.collection || "—"}
                          </TableCell>
                          <TableCell>
                            <Select
                              value={page.audience}
                              onValueChange={(value) =>
                                void updatePageAudience(page, value as AppAudience)
                              }
                              disabled={busy}
                            >
                              <SelectTrigger size="sm" className="w-32 bg-surface-subtle">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {PAGE_AUDIENCES.map((audience) => (
                                  <SelectItem key={audience.value} value={audience.value}>
                                    {audience.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={page.status === "published" ? "success" : "secondary"}
                              className="rounded-md text-xs"
                            >
                              {page.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex justify-end">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Actions for ${page.name}`}
                                    title="Page actions"
                                    disabled={busy}
                                  >
                                    <EllipsisVertical
                                      className="size-4"
                                      strokeWidth={2.75}
                                    />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-44">
                                  {page.audience === "staff" ? (
                                    <DropdownMenuItem asChild>
                                      <Link
                                        href={`/app/${appState.app.slug}/${page.slug}?preview=1`}
                                        target="_blank"
                                        rel="noreferrer"
                                      >
                                        <Play />
                                        Preview
                                      </Link>
                                    </DropdownMenuItem>
                                  ) : null}
                                  <DropdownMenuItem
                                    onSelect={() => openPageDialog(page)}
                                  >
                                    <Pencil />
                                    Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onSelect={() => {
                                      setSettingsPage(page);
                                      setSettingsJson(
                                        JSON.stringify(page.settings ?? {}, null, 2)
                                      );
                                    }}
                                  >
                                    <SlidersHorizontal />
                                    Settings
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    disabled={page.type === "form"}
                                    onSelect={() => void openShareDialog(page)}
                                  >
                                    <Share2 />
                                    Share
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onSelect={() => void togglePage(page)}
                                  >
                                    {page.status === "published" ? (
                                      <EyeOff />
                                    ) : (
                                      <Eye />
                                    )}
                                    {page.status === "published"
                                      ? "Unpublish"
                                      : "Publish"}
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() => void removePage(page)}
                                  >
                                    <Trash2 />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                      {appState.pages.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                            No pages yet.
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </TableBody>
                  </Table>
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2 bg-control px-3 py-2">
                  <h3 className="text-sm font-semibold">Menu</h3>
                  <Button size="sm" variant="outline" onClick={() => openMenuDialog()}>
                    <FolderPlus className="size-3.5" />
                    Add
                  </Button>
                </div>
                <div className="bg-background p-2">
                  {appState.menu.length === 0 ? (
                    <p className="px-3 py-4 text-sm text-muted-foreground">No menu items.</p>
                  ) : (
                    <div className="divide-y divide-border">
                      {appState.menu.map((item) => {
                        const page = appState.pages.find((entry) => entry.id === item.page_id);
                        return (
                          <div
                            key={item.id}
                            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm"
                          >
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            <span
                              className={`truncate font-mono text-xs ${
                                page || item.url
                                  ? "text-muted-foreground"
                                  : "text-destructive"
                              }`}
                            >
                              {page
                                ? `/${page.slug}`
                                : item.url || "Missing target"}
                            </span>
                            {item.roles.length > 0 ? (
                              <Badge variant="outline" className="rounded-md text-xs">
                                {item.roles.length}
                              </Badge>
                            ) : null}
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label="Edit menu item"
                              title="Edit menu item"
                              onClick={() => openMenuDialog(item)}
                              disabled={busy}
                            >
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label="Remove menu item"
                              title="Remove menu item"
                              onClick={() => void removeMenu(item)}
                              disabled={busy}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2 bg-control px-3 py-2">
                  <div>
                    <h3 className="text-sm font-semibold">Queries</h3>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openQueryDialog()}>
                    <Plus className="size-3.5" />
                    Add
                  </Button>
                </div>
                <div className="overflow-hidden bg-background">
                  {(appState.queries ?? []).length === 0 ? (
                    <p className="px-4 py-4 text-sm text-muted-foreground">
                      No queries yet.
                    </p>
                  ) : (
                    (appState.queries ?? []).map((query) => (
                      <div
                        key={query.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 text-sm last:border-b-0"
                      >
                        <div className="min-w-0">
                          <span className="font-medium">{query.name}</span>
                          <span className="ml-2 font-mono text-xs text-muted-foreground">
                            {query.type} ·{" "}
                            {query.type === "http"
                              ? String(query.config.url ?? "")
                              : String(query.config.collection ?? "")}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">
                            {query.page_id
                              ? appState.pages.find((page) => page.id === query.page_id)?.name ??
                                "page"
                              : "app-wide"}
                          </span>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Edit query"
                            title="Edit query"
                            onClick={() => openQueryDialog(query)}
                            disabled={busy}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Run query"
                            title="Run query"
                            onClick={() => void previewQuery(query)}
                            disabled={busy}
                          >
                            <Play className="size-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Delete query"
                            title="Delete query"
                            onClick={() => void removeQuery(query)}
                            disabled={busy}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="text-sm font-semibold">App access</h3>
                <div className="overflow-hidden bg-background">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Role</TableHead>
                        <TableHead>Pages</TableHead>
                        <TableHead className="text-right">Access</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {state.roles.map((role) => {
                        const entry = appState.access.find(
                          (item) => item.role_id === role.id
                        );
                        const pageCount = entry?.page_ids.length ?? 0;
                        return (
                          <TableRow key={role.id} className="h-12">
                            <TableCell className="py-1.5 text-sm">
                              {role.name}
                              {role.admin_access ? (
                                <Badge variant="outline" className="ml-2 rounded-md text-xs">
                                  admin bypass
                                </Badge>
                              ) : null}
                            </TableCell>
                            <TableCell className="py-1.5">
                              <div className="flex items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="bg-surface-subtle"
                                  onClick={() => openAccessPages(role)}
                                  disabled={busy || role.admin_access}
                                >
                                  Pages
                                </Button>
                                <span className="text-xs text-muted-foreground">
                                  {pageCount === 0 ? "All" : `${pageCount} selected`}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="py-1.5">
                              <div className="flex justify-end">
                                <Select
                                  value={accessMap.get(role.id) ?? "none"}
                                  onValueChange={(value) =>
                                    void saveAccess(
                                      role.id,
                                      value,
                                      entry?.page_ids ?? []
                                    )
                                  }
                                  disabled={busy || role.admin_access}
                                >
                                  <SelectTrigger
                                    size="sm"
                                    className="w-28 bg-surface-subtle"
                                  >
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="none">No access</SelectItem>
                                    <SelectItem value="view">View</SelectItem>
                                    <SelectItem value="edit">Edit</SelectItem>
                                    <SelectItem value="manage">Manage</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </section>

              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">Portal users</h3>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="bg-surface-subtle"
                    onClick={() => {
                      setInviteResult("");
                      setInviteRoleId(
                        String(
                          portalState?.roles.find((role) => !role.admin_access)?.id ??
                            ""
                        )
                      );
                      setInviteDialog(true);
                    }}
                  >
                    <UserPlus className="size-3.5" />
                    Invite
                  </Button>
                </div>
                <div className="overflow-hidden bg-background">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>User</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="hidden sm:table-cell">Role</TableHead>
                        <TableHead className="hidden md:table-cell">Apps</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {portalLoading ? (
                        <TableRow>
                          <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                            <Loader2 className="mr-2 inline size-4 animate-spin" />
                            Loading portal users…
                          </TableCell>
                        </TableRow>
                      ) : null}
                      {(portalState?.users ?? []).map((user) => {
                        const access = portalState?.access[String(user.id)] ?? [];
                        const role = state.roles.find((entry) => entry.id === user.role_id);
                        return (
                          <TableRow key={user.id}>
                            <TableCell>
                              <div className="font-medium">{user.name || user.email}</div>
                              <div className="text-xs text-muted-foreground">{user.email}</div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {(portalState?.links[String(user.id)] ?? []).map((link) => (
                                  <Badge key={link.id} variant="outline" className="rounded-md bg-surface-subtle text-xs">
                                    {link.collection}:{link.record_key}
                                  </Badge>
                                ))}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={user.status === "active" ? "success" : "secondary"}
                                className="rounded-md text-xs"
                              >
                                {user.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="hidden text-sm sm:table-cell">
                              {role?.name ?? `Role #${user.role_id}`}
                            </TableCell>
                            <TableCell className="hidden md:table-cell">
                              <div className="flex flex-wrap gap-1">
                                {access.map((entry) => {
                                  const app = portalState?.apps.find(
                                    (candidate) => candidate.id === entry.app_id
                                  );
                                  return (
                                    <Badge key={entry.id} variant="outline" className="rounded-md bg-surface-subtle text-xs">
                                      {app?.name ?? entry.app_id}
                                    </Badge>
                                  );
                                })}
                                {access.length === 0 ? (
                                  <span className="text-xs text-muted-foreground">Role default</span>
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex justify-end gap-1">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Edit portal user"
                                  aria-label="Edit portal user"
                                  onClick={() => openPortalUserEdit(user)}
                                  disabled={busy}
                                >
                                  <Pencil className="size-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Manage portal user"
                                  aria-label="Manage portal user"
                                  onClick={() => {
                                    setPortalUser(user);
                                    setLinkCollection("");
                                    setLinkRecordKey("");
                                    setAccessRoleId(String(user.role_id));
                                    setAccessAppId(appState.app.id);
                                  }}
                                  disabled={busy}
                                >
                                  <Link2 className="size-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Open portal as this user"
                                  aria-label="Impersonate portal user"
                                  onClick={() => void impersonateUser(user)}
                                  disabled={busy}
                                >
                                  <ExternalLink className="size-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title={user.status === "active" ? "Disable user" : "Enable user"}
                                  aria-label="Toggle portal user"
                                  onClick={() => void togglePortalUser(user)}
                                  disabled={busy}
                                >
                                  <Shield className="size-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Delete portal user"
                                  aria-label="Delete portal user"
                                  onClick={() => void removePortalUser(user)}
                                  disabled={busy}
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {(portalState?.users ?? []).length === 0 && !portalLoading ? (
                        <TableRow>
                          <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                            No portal users yet. Invite one to publish external access.
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </TableBody>
                  </Table>
                </div>
                {(portalState?.invites ?? []).some(
                  (invite) =>
                    invite.app_ids.includes(appState.app.id) &&
                    invite.accepted_at === null &&
                    invite.revoked_at === null
                ) ? (
                  <div className="bg-background p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Pending invitations
                    </p>
                    <div className="mt-2 divide-y divide-border">
                      {(portalState?.invites ?? [])
                        .filter(
                          (invite) =>
                            invite.app_ids.includes(appState.app.id) &&
                            invite.accepted_at === null &&
                            invite.revoked_at === null
                        )
                        .map((invite) => (
                          <div
                            key={invite.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                          >
                            <span>{invite.email}</span>
                            <span className="text-xs text-muted-foreground">
                              Expires {new Date(invite.expires_at * 1000).toLocaleDateString()}
                            </span>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void revokePortalInvite(invite.id)}
                              disabled={busy}
                            >
                              Revoke
                            </Button>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : null}
              </section>

              <details className="group border-t border-border pt-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 bg-control px-3 py-2 text-sm font-semibold text-foreground">
                  Danger zone
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-3 flex justify-end">
                  <Button
                    variant="destructive"
                    onClick={() => void removeApp()}
                    disabled={busy}
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </Button>
                </div>
              </details>
            </>
          )}
        </section>

      <Dialog open={aiDialog} onOpenChange={setAiDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate app draft</DialogTitle>

          </DialogHeader>
          <div className="grid gap-3">
            <Label htmlFor="ai-prompt">App description</Label>
            <Textarea
              id="ai-prompt"
              rows={6}
              value={aiPrompt}
              onChange={(event) => setAiPrompt(event.target.value)}
              placeholder="Build a simple client project tracker with projects, tasks, owners and a dashboard."
 />
          </div>
          <DialogFooter>
            <Button onClick={() => void generateAiDraft()} disabled={aiBusy}>
              {aiBusy ? <Loader2 className="size-4 animate-spin" /> : null}
              Generate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importDialog} onOpenChange={setImportDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import app</DialogTitle>

          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-3">
                <Label htmlFor="import-name">Override name</Label>
                <Input
                  id="import-name"
                  value={importName}
                  onChange={(event) => setImportName(event.target.value)}
                  placeholder="Optional"
 />
              </div>
              <div className="grid gap-3">
                <Label htmlFor="import-slug">Override slug</Label>
                <Input
                  id="import-slug"
                  value={importSlug}
                  onChange={(event) => setImportSlug(event.target.value)}
                  placeholder="Optional"
 />
              </div>
            </div>
            <div className="grid gap-3">
              <Label htmlFor="import-json">Manifest JSON</Label>
              <Textarea
                id="import-json"
                rows={14}
                value={importJson}
                onChange={(event) => setImportJson(event.target.value)}
                className="font-mono text-xs"
                placeholder='{"schema_version":1,"app":{...},"pages":[],"menu":[],"access":[],"queries":[]}'
 />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => void importApp()} disabled={busy || !importJson.trim()}>
              Import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={appDialog} onOpenChange={setAppDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New app</DialogTitle>

          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3">
              <Label htmlFor="app-name">Name</Label>
              <Input
                id="app-name"
                value={appName}
                onChange={(event) => setAppName(event.target.value)}
                placeholder="School"
 />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="app-description">Description</Label>
              <Input
                id="app-description"
                value={appDescription}
                onChange={(event) => setAppDescription(event.target.value)}
                placeholder="Students, classes, attendance and fees"
 />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => void createApp()} disabled={busy}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={appEditDialog} onOpenChange={setAppEditDialog}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Edit app</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-3">
              <Label htmlFor="app-edit-name">Name</Label>
              <Input
                id="app-edit-name"
                value={appEditName}
                onChange={(event) => setAppEditName(event.target.value)}
              />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="app-edit-description">Description</Label>
              <Input
                id="app-edit-description"
                value={appEditDescription}
                onChange={(event) => setAppEditDescription(event.target.value)}
              />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="app-edit-status">Status</Label>
              <Select value={appEditStatus} onValueChange={setAppEditStatus}>
                <SelectTrigger className="w-full" id="app-edit-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-3">
                <Label htmlFor="app-edit-currency">Currency</Label>
                <Input
                  id="app-edit-currency"
                  value={appEditCurrency}
                  placeholder="USD"
                  maxLength={3}
                  onChange={(event) =>
                    setAppEditCurrency(event.target.value.toUpperCase())
                  }
                />
              </div>
              <div className="grid gap-3">
                <Label htmlFor="app-edit-country">Country</Label>
                <Input
                  id="app-edit-country"
                  value={appEditCountry}
                  placeholder="GH"
                  maxLength={2}
                  onChange={(event) =>
                    setAppEditCountry(event.target.value.toUpperCase())
                  }
                />
              </div>
              <div className="grid gap-3">
                <Label htmlFor="app-edit-locale">Locale</Label>
                <Input
                  id="app-edit-locale"
                  value={appEditLocale}
                  placeholder="en-US"
                  onChange={(event) => setAppEditLocale(event.target.value)}
                />
              </div>
              <div className="grid gap-3">
                <Label htmlFor="app-edit-timezone">Timezone</Label>
                <Input
                  id="app-edit-timezone"
                  value={appEditTimezone}
                  placeholder="UTC"
                  onChange={(event) => setAppEditTimezone(event.target.value)}
                />
              </div>
            </div>
            <AppProfileEditor
              profile={appEditProfile}
              collections={state.collections}
              onChange={setAppEditProfile}
              onValidate={() => void validateAppProfile()}
              validating={appEditValidating}
              issues={appEditIssues}
            />
            <CapabilityRunner
              appId={appState?.app.id ?? ""}
              pages={appState?.pages ?? []}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => void validateApp()}
              disabled={appEditValidating}
            >
              Check
            </Button>
            <Button onClick={() => void saveAppEdit()} disabled={busy}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={versionsDialog} onOpenChange={setVersionsDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Versions</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-40 flex-1 grid gap-3">
                <Label htmlFor="version-name">Name</Label>
                <Input
                  id="version-name"
                  value={versionName}
                  onChange={(event) => setVersionName(event.target.value)}
                />
              </div>
              <Button
                onClick={() => void snapshotVersion()}
                disabled={versionBusy}
              >
                Snapshot
              </Button>
            </div>
            <div className="grid gap-2">
              {versions.map((version) => (
                <div
                  key={version.id}
                  className="flex flex-wrap items-center justify-between gap-2 border border-border bg-background px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium">
                      #{version.version} · {version.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(version.created_at * 1000).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void restoreVersion(version)}
                      disabled={versionBusy}
                    >
                      Restore
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Delete version"
                      title="Delete version"
                      onClick={() => void removeVersion(version)}
                      disabled={versionBusy}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              {versions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No versions.</p>
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={dataDialog} onOpenChange={setDataDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Datasources</DialogTitle>
          </DialogHeader>
          <div className="flex justify-end">
            <Button
              variant="outline"
              onClick={() => void reencryptDatasources()}
              disabled={dataBusy}
            >
              Reencrypt
            </Button>
          </div>
          <div className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-3">
                <Label htmlFor="data-name">Name</Label>
                <Input
                  id="data-name"
                  value={dataName}
                  onChange={(event) => setDataName(event.target.value)}
                />
              </div>
              <div className="grid gap-3">
                <Label htmlFor="data-base">Base URL</Label>
                <Input
                  id="data-base"
                  value={dataBaseUrl}
                  onChange={(event) => setDataBaseUrl(event.target.value)}
                  placeholder="/api/demo or https://api.example.com"
                />
              </div>
            </div>
            <div className="grid gap-3">
              <Label htmlFor="data-hosts">Allowed hosts</Label>
              <Textarea
                id="data-hosts"
                rows={2}
                value={dataHosts}
                onChange={(event) => setDataHosts(event.target.value)}
                className="font-mono text-xs"
                placeholder="api.example.com&#10;*.example.com"
              />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="data-headers">Headers (JSON)</Label>
              <Textarea
                id="data-headers"
                rows={3}
                value={dataHeaders}
                onChange={(event) => setDataHeaders(event.target.value)}
                className="font-mono text-xs"
                placeholder='{"Authorization":"Bearer ..."}'
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void saveDatasource()} disabled={dataBusy}>
                {dataEditId ? "Save" : "Add"}
              </Button>
              {dataEditId ? (
                <>
                  <Button
                    variant="outline"
                    onClick={() => void rotateDatasource()}
                    disabled={dataBusy}
                  >
                    Rotate
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setDataEditId(null);
                      setDataName("");
                      setDataBaseUrl("");
                      setDataHosts("");
                      setDataHeaders("{}");
                      setDataVersions([]);
                    }}
                    disabled={dataBusy}
                  >
                    Cancel
                  </Button>
                </>
              ) : null}
            </div>
            {dataEditId && dataVersions.length > 0 ? (
              <div className="grid gap-2">
                <Label>Secret versions</Label>
                <div className="grid gap-1">
                  {dataVersions.map((version) => (
                    <div
                      key={version.id}
                      className="flex flex-wrap items-center justify-between gap-2 border border-border bg-background px-3 py-1.5 text-xs"
                    >
                      <span className="font-mono">v{version.version}</span>
                      <span className="text-muted-foreground">
                        {version.fingerprint || "—"}
                      </span>
                      <span className="text-muted-foreground">
                        {version.retired_at ? "retired" : "active"}
                      </span>
                      {version.retired_at ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void restoreDatasourceVersion(version)}
                          disabled={dataBusy}
                        >
                          Restore
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="grid gap-2">
              {datasources.map((datasource) => (
                <div
                  key={datasource.id}
                  className="flex flex-wrap items-center justify-between gap-2 border border-border bg-background px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{datasource.name}</div>
                    <div className="truncate font-mono text-xs text-muted-foreground">
                      {datasource.base_url}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {datasource.allowed_hosts.length > 0
                        ? datasource.allowed_hosts.join(", ")
                        : "Origin restricted"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => editDatasource(datasource)}
                      disabled={dataBusy}
                    >
                      Edit
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Delete datasource"
                      title="Delete datasource"
                      onClick={() => void removeDatasource(datasource)}
                      disabled={dataBusy}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              {datasources.length === 0 ? (
                <p className="text-sm text-muted-foreground">No datasources.</p>
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={logicDialog} onOpenChange={setLogicDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>App logic</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-3">
              <Label htmlFor="logic-name">Name</Label>
              <Input
                id="logic-name"
                value={logicName}
                onChange={(event) => setLogicName(event.target.value)}
              />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="logic-body">Body</Label>
              <Textarea
                id="logic-body"
                rows={8}
                value={logicBody}
                onChange={(event) => setLogicBody(event.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => void saveLogic()}
                disabled={logicBusy}
              >
                {logicEditId ? "Save" : "Add"}
              </Button>
              <Button
                variant="outline"
                onClick={() => void testLogic()}
                disabled={logicBusy}
              >
                Test
              </Button>
              {logicEditId ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setLogicEditId(null);
                    setLogicName("");
                    setLogicBody("return { total: (input.rows || []).length };");
                    setLogicResult("");
                  }}
                  disabled={logicBusy}
                >
                  Cancel
                </Button>
              ) : null}
            </div>
            <div className="grid gap-3">
              <Label htmlFor="logic-input">Test input</Label>
              <Textarea
                id="logic-input"
                rows={4}
                value={logicInput}
                onChange={(event) => setLogicInput(event.target.value)}
                className="font-mono text-xs"
              />
            </div>
            {logicResult ? (
              <pre className="max-h-48 overflow-auto border border-border bg-background p-3 text-xs">
                {logicResult}
              </pre>
            ) : null}
            <div className="grid gap-2">
              {logicEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 border border-border bg-background px-3 py-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-sm">{entry.name}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {entry.enabled ? "enabled" : "disabled"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => editLogic(entry)}
                      disabled={logicBusy}
                    >
                      Edit
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Delete logic"
                      title="Delete logic"
                      onClick={() => void deleteLogic(entry)}
                      disabled={logicBusy}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              {logicEntries.length === 0 ? (
                <p className="text-sm text-muted-foreground">No logic.</p>
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={shareDialog} onOpenChange={setShareDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Share {sharePage ? sharePage.name : "page"}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            {sharePage && sharePage.status !== "published" ? (
              <p className="text-sm text-muted-foreground">
                Publish this page before creating a public link.
              </p>
            ) : null}
            <div className="grid gap-3">
              <Label>Public fields</Label>
              <div className="grid gap-2">
                {(state.collections.find(
                  (entry) => entry.name === sharePage?.collection
                )?.fields ?? [])
                  .filter((field) => !field.hidden)
                  .map((field) => (
                    <label
                      key={field.name}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={shareFields.includes(field.name)}
                        onCheckedChange={(checked) =>
                          setShareFields((current) =>
                            checked
                              ? [...current, field.name]
                              : current.filter((entry) => entry !== field.name)
                          )
                        }
                        disabled={shareBusy}
                      />
                      {field.label || field.name}
                    </label>
                  ))}
                {sharePage?.collection ? null : (
                  <p className="text-sm text-muted-foreground">
                    This page has no collection.
                  </p>
                )}
              </div>
            </div>
            <div className="grid gap-3">
              <Label htmlFor="share-expires">Expires</Label>
              <Input
                id="share-expires"
                type="datetime-local"
                value={shareExpires}
                onChange={(event) => setShareExpires(event.target.value)}
              />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="share-access">Access</Label>
              <Select
                value={shareAccessMode}
                onValueChange={(value) =>
                  setShareAccessMode(value === "sso" ? "sso" : "token")
                }
              >
                <SelectTrigger className="w-full" id="share-access">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="token">Link token</SelectItem>
                  <SelectItem value="sso">SSO</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {shareAccessMode === "sso" ? (
              <>
                <div className="grid gap-3">
                  <Label htmlFor="share-groups">Groups</Label>
                  <Textarea
                    id="share-groups"
                    rows={2}
                    value={shareGroups}
                    onChange={(event) => setShareGroups(event.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="share-domains">Domains</Label>
                  <Textarea
                    id="share-domains"
                    rows={2}
                    value={shareDomains}
                    onChange={(event) => setShareDomains(event.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
              </>
            ) : null}
            <DialogFooter>
              <Button
                onClick={() => void createShare()}
                disabled={
                  shareBusy || !sharePage || sharePage.status !== "published"
                }
              >
                Create
              </Button>
            </DialogFooter>
            <div className="grid gap-2">
              {shares.map((share) => {
                const url = `${typeof window === "undefined" ? "" : window.location.origin}/share/${share.token}`;
                const expired =
                  share.expires_at !== null &&
                  share.expires_at <= Math.floor(Date.now() / 1000);
                return (
                  <div
                    key={share.id}
                    className="grid gap-2 border border-border bg-background px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs">{url}</span>
                      <Badge
                        variant={
                          share.revoked_at || expired ? "secondary" : "success"
                        }
                        className="rounded-md text-xs"
                      >
                        {share.revoked_at
                          ? "revoked"
                          : expired
                            ? "expired"
                            : "active"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                      <span>
                        {share.public_fields.length === 0
                          ? "Primary key only"
                          : `${share.public_fields.length} fields`}
                      </span>
                      <span>· {share.access_mode === "sso" ? "SSO" : "token"}</span>
                      {share.expires_at ? (
                        <span>
                          · expires{" "}
                          {new Date(share.expires_at * 1000).toLocaleString()}
                        </span>
                      ) : null}
                      {shareStats[share.id] ? (
                        <span>
                          · {shareStats[share.id]!.last_day} views ·{" "}
                          {shareStats[share.id]!.denied_last_day} denied ·{" "}
                          {shareStats[share.id]!.session_count} sessions
                        </span>
                      ) : null}
                      <div className="ml-auto flex items-center gap-1">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Copy link"
                          title="Copy link"
                          onClick={() => void copyShare(share)}
                        >
                          <Copy className="size-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void rotateShare(share)}
                          disabled={shareBusy}
                        >
                          Rotate
                        </Button>
                        {share.revoked_at ? null : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void revokeShare(share)}
                            disabled={shareBusy}
                          >
                            Revoke
                          </Button>
                        )}
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Delete link"
                          title="Delete link"
                          onClick={() => void deleteShare(share)}
                          disabled={shareBusy}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {shares.length === 0 ? (
                <p className="text-sm text-muted-foreground">No share links.</p>
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={pageDialog} onOpenChange={setPageDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pageEditId ? "Edit page" : "Add page"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-3">
              <Label htmlFor="page-name">Name</Label>
              <Input
                id="page-name"
                value={pageName}
                onChange={(event) => setPageName(event.target.value)}
              />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="page-type">Type</Label>
              <Select
                value={pageType}
                onValueChange={(value) => setPageType(value as AppPageType)}
              >
                <SelectTrigger className="w-full" id="page-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {pageType !== "custom" && pageType !== "canvas" ? (
              <div className="grid gap-3">
                <Label htmlFor="page-collection">Collection</Label>
                <Select value={pageCollection} onValueChange={setPageCollection}>
                  <SelectTrigger className="w-full" id="page-collection">
                    <SelectValue placeholder="Choose a collection" />
                  </SelectTrigger>
                  <SelectContent>
                    {state.collections.map((collection) => (
                      <SelectItem key={collection.name} value={collection.name}>
                        {collection.label || collection.name}
                        {collection.settings?.managed ? " · Managed" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {pageType === "form" &&
                state.collections.find(
                  (entry) => entry.name === pageCollection
                )?.settings?.managed ? (
                  <p className="text-xs text-muted-foreground">
                    This collection is managed. A generic form cannot write it at
                    runtime; use a capability widget instead.
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="grid gap-3">
              <Label htmlFor="page-audience">Audience</Label>
              <Select
                value={pageAudience}
                onValueChange={(value) => setPageAudience(value as AppAudience)}
              >
                <SelectTrigger className="w-full" id="page-audience">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_AUDIENCES.map((audience) => (
                    <SelectItem key={audience.value} value={audience.value}>
                      {audience.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {pageType === "dashboard" ? (
              <div className="grid gap-3">
                <Label htmlFor="page-report">Report</Label>
                <Select
                  value={pageReportId || "__none"}
                  onValueChange={(value) =>
                    setPageReportId(value === "__none" ? "" : value)
                  }
                >
                  <SelectTrigger className="w-full" id="page-report">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">No report</SelectItem>
                    {state.reports.map((report) => (
                      <SelectItem key={report.id} value={report.id}>
                        {report.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {pageType === "custom" ? (
              <div className="grid gap-3">
                <Label htmlFor="page-extension">Extension</Label>
                <Input
                  id="page-extension"
                  value={pageExtension}
                  onChange={(event) => setPageExtension(event.target.value)}
                />
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button onClick={() => void savePage()} disabled={busy}>
              {pageEditId ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={menuDialog} onOpenChange={setMenuDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{menuEditId ? "Edit menu item" : "Add menu item"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-3">
              <Label htmlFor="menu-label">Label</Label>
              <Input
                id="menu-label"
                value={menuLabel}
                onChange={(event) => setMenuLabel(event.target.value)}
              />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="menu-target">Target</Label>
              <Select
                value={menuTarget}
                onValueChange={(value) => setMenuTarget(value as "page" | "url")}
              >
                <SelectTrigger className="w-full" id="menu-target">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="page">Page</SelectItem>
                  <SelectItem value="url">URL</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {menuTarget === "page" ? (
              <div className="grid gap-3">
                <Label htmlFor="menu-page">Page</Label>
                <Select value={menuPageId} onValueChange={setMenuPageId}>
                  <SelectTrigger className="w-full" id="menu-page">
                    <SelectValue placeholder="Choose a page" />
                  </SelectTrigger>
                  <SelectContent>
                    {appState?.pages.map((page) => (
                      <SelectItem key={page.id} value={page.id}>
                        {page.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="grid gap-3">
                <Label htmlFor="menu-url">URL</Label>
                <Input
                  id="menu-url"
                  value={menuUrl}
                  onChange={(event) => setMenuUrl(event.target.value)}
                />
              </div>
            )}
            <div className="grid gap-3">
              <Label>Roles</Label>
              <div className="grid gap-2">
                {state.roles
                  .filter((role) => !role.admin_access)
                  .map((role) => (
                    <label
                      key={role.id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={menuRoles.includes(role.slug)}
                        onCheckedChange={() =>
                          setMenuRoles((current) => toggle_id(current, role.slug))
                        }
                      />
                      {role.name}
                    </label>
                  ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => void saveMenu()} disabled={busy}>
              {menuEditId ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={accessPagesRole !== null}
        onOpenChange={(open) => {
          if (!open) setAccessPagesRole(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Page access</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <p className="text-sm font-medium">{accessPagesRole?.name}</p>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={accessAllPages}
                onCheckedChange={(value) => {
                  const all = Boolean(value);
                  setAccessAllPages(all);
                  if (all) setAccessPageIds([]);
                }}
              />
              All pages
            </label>
            <div className="grid gap-2">
              {(appState?.pages ?? []).map((page) => (
                <label key={page.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={!accessAllPages && accessPageIds.includes(page.id)}
                    disabled={accessAllPages}
                    onCheckedChange={() =>
                      setAccessPageIds((current) => toggle_id(current, page.id))
                    }
                  />
                  {page.name}
                </label>
              ))}
              {(appState?.pages ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No pages.</p>
              ) : null}
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => void saveAccessPages()} disabled={busy}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editPortalUser !== null}
        onOpenChange={(open) => {
          if (!open) setEditPortalUser(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit portal user</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-3">
              <Label htmlFor="portal-user-name">Name</Label>
              <Input
                id="portal-user-name"
                value={editPortalName}
                onChange={(event) => setEditPortalName(event.target.value)}
              />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="portal-user-role">Role</Label>
              <Select value={editPortalRoleId} onValueChange={setEditPortalRoleId}>
                <SelectTrigger className="w-full" id="portal-user-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(portalState?.roles ?? state.roles)
                    .filter((role) => !role.admin_access)
                    .map((role) => (
                      <SelectItem key={role.id} value={String(role.id)}>
                        {role.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3">
              <Label htmlFor="portal-user-status">Status</Label>
              <Select value={editPortalStatus} onValueChange={setEditPortalStatus}>
                <SelectTrigger className="w-full" id="portal-user-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="disabled">Disabled</SelectItem>
                  <SelectItem value="invited">Invited</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => void savePortalUserEdit()} disabled={busy}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={queryPreviewOpen} onOpenChange={setQueryPreviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Query result</DialogTitle>

          </DialogHeader>
          <pre className="max-h-[60vh] overflow-auto rounded-lg border border-border bg-surface-subtle p-3 text-xs">
            {queryPreview}
          </pre>
        </DialogContent>
      </Dialog>

      <Dialog
        open={settingsPage !== null}
        onOpenChange={(open) => {
          if (!open) setSettingsPage(null);
        }}
      >
        <DialogContent
          className="w-[calc(100vw-2rem)] max-w-none sm:w-[calc(100vw-3rem)]"
          bodyClassName="overflow-x-hidden"
          showCloseButton={false}
        >
          <DialogHeader className="flex-row items-center justify-between gap-3 pr-0">
            <DialogTitle>Page settings</DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                onClick={() => void savePageSettings()}
                disabled={busy}
                size="sm"
              >
                <Save className="size-3.5" />
                Save
              </Button>
              <DialogClose asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Close"
                  title="Close"
                >
                  <X className="size-4" />
                </Button>
              </DialogClose>
            </div>
          </DialogHeader>
          <div className="grid gap-4">
            {pageSettings ? (
              <PageDesigner
                settings={pageSettings}
                onChange={(next) =>
                  setSettingsJson(JSON.stringify(next, null, 2))
                }
                pages={appState?.pages ?? []}
                queries={appState?.queries ?? []}
                reports={state.reports}
                roles={state.roles}
                collections={state.collections}
                disabled={busy}
              />
            ) : (
              <p className="text-sm text-destructive">Invalid JSON</p>
            )}
            <details className="grid gap-3 border-t border-border pt-4">
              <summary className="cursor-pointer text-sm font-medium">
                Advanced
              </summary>
              <div className="mt-3 grid gap-3">
                <Label htmlFor="page-settings-json">JSON</Label>
                <Textarea
                  id="page-settings-json"
                  rows={18}
                  value={settingsJson}
                  onChange={(event) => setSettingsJson(event.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </details>
            {settingsPage && appState && (appState.revisions?.[settingsPage.id] ?? []).length > 0 ? (
              <div className="grid gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Recent revisions
                </p>
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {(appState.revisions?.[settingsPage.id] ?? []).map((revision) => (
                    <div
                      key={revision.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1 text-xs"
                    >
                      <span>
                        #{revision.revision} · {revision.name} · {revision.status}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void restorePageRevision(revision.id)}
                        disabled={busy}
                      >
                        Restore
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={queryDialog} onOpenChange={setQueryDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{queryEditId ? "Edit app query" : "Add app query"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-3">
              <Label htmlFor="query-name">Name</Label>
              <Input
                id="query-name"
                value={queryName}
                onChange={(event) => setQueryName(event.target.value)}
              />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="query-page">Page</Label>
              <Select
                value={queryPageId || "__app__"}
                onValueChange={(value) =>
                  setQueryPageId(value === "__app__" ? "" : value)
                }
              >
                <SelectTrigger className="w-full" id="query-page">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__app__">Every page in the app</SelectItem>
                  {appState?.pages.map((page) => (
                    <SelectItem key={page.id} value={page.id}>
                      {page.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3">
              <Label htmlFor="query-type">Type</Label>
              <Select
                value={queryType}
                onValueChange={(value) =>
                  setQueryType(
                    value as "collection" | "count" | "record" | "http"
                  )
                }
              >
                <SelectTrigger className="w-full" id="query-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="collection">Collection rows</SelectItem>
                  <SelectItem value="count">Record count</SelectItem>
                  <SelectItem value="record">Single record</SelectItem>
                  <SelectItem value="http">HTTP</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {queryType === "http" ? (
              <>
                <div className="grid gap-3">
                  <Label htmlFor="query-datasource">Datasource</Label>
                  <Select
                    value={queryDatasource || "__none__"}
                    onValueChange={(value) =>
                      setQueryDatasource(value === "__none__" ? "" : value)
                    }
                  >
                    <SelectTrigger className="w-full" id="query-datasource">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">No datasource</SelectItem>
                      {datasources.map((datasource) => (
                        <SelectItem key={datasource.id} value={datasource.id}>
                          {datasource.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="query-url">URL or path</Label>
                  <Input
                    id="query-url"
                    value={queryUrl}
                    onChange={(event) => setQueryUrl(event.target.value)}
                  />
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="query-method">Method</Label>
                  <Select
                    value={queryMethod}
                    onValueChange={setQueryMethod}
                  >
                    <SelectTrigger className="w-full" id="query-method">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["GET", "POST", "PUT", "PATCH", "DELETE"].map((method) => (
                        <SelectItem key={method} value={method}>
                          {method}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="query-headers">Headers (JSON)</Label>
                  <Textarea
                    id="query-headers"
                    rows={3}
                    value={queryHeaders}
                    onChange={(event) => setQueryHeaders(event.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="query-body">Body</Label>
                  <Textarea
                    id="query-body"
                    rows={3}
                    value={queryBody}
                    onChange={(event) => setQueryBody(event.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="grid gap-3">
                  <Label htmlFor="query-response-path">Response path</Label>
                  <Input
                    id="query-response-path"
                    value={queryResponsePath}
                    onChange={(event) =>
                      setQueryResponsePath(event.target.value)
                    }
                  />
                </div>
              </>
            ) : null}
            {queryType !== "http" ? (
              <div className="grid gap-3">
                <Label htmlFor="query-collection">Collection</Label>
                <Select value={queryCollection} onValueChange={setQueryCollection}>
                  <SelectTrigger className="w-full" id="query-collection">
                    <SelectValue placeholder="Choose a collection" />
                  </SelectTrigger>
                  <SelectContent>
                    {state.collections.map((collection) => (
                      <SelectItem key={collection.name} value={collection.name}>
                        {collection.label || collection.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {queryType === "record" ? (
              <div className="grid gap-3">
                <Label htmlFor="query-key">Record key</Label>
                <Input
                  id="query-key"
                  value={queryKey}
                  onChange={(event) => setQueryKey(event.target.value)}
                />
              </div>
            ) : null}
            {queryType === "collection" || queryType === "count" ? (
              <div className="grid gap-3">
                <Label htmlFor="query-limit">Limit</Label>
                <Input
                  id="query-limit"
                  type="number"
                  value={queryLimit}
                  onChange={(event) => setQueryLimit(event.target.value)}
                />
              </div>
            ) : null}
            {queryType !== "http" ? (
              <div className="grid gap-3">
                <Label htmlFor="query-filter">Filter (JSON)</Label>
                <Textarea
                  id="query-filter"
                  rows={4}
                  value={queryFilter}
                  onChange={(event) => setQueryFilter(event.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            ) : null}
            <div className="grid gap-3">
              <Label htmlFor="query-cache">Cache</Label>
              <Input
                id="query-cache"
                type="number"
                value={queryCacheTtl}
                onChange={(event) => setQueryCacheTtl(event.target.value)}
              />
            </div>
            <div className="grid gap-3">
              <Label>Roles</Label>
              <div className="grid gap-2">
                {state.roles
                  .filter((role) => !role.admin_access)
                  .map((role) => (
                    <label
                      key={role.id}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={queryRoles.includes(role.slug)}
                        onCheckedChange={() =>
                          setQueryRoles((current) => toggle_id(current, role.slug))
                        }
                      />
                      {role.name}
                    </label>
                  ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => void saveQuery()} disabled={busy}>
              {queryEditId ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={inviteDialog} onOpenChange={setInviteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite portal user</DialogTitle>

          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3">
              <Label htmlFor="invite-email">Email</Label>
              <Input
                id="invite-email"
                type="email"
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
                placeholder="parent@example.com"
 />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="invite-name">Name</Label>
              <Input
                id="invite-name"
                value={inviteName}
                onChange={(event) => setInviteName(event.target.value)}
                placeholder="Parent name"
 />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="invite-role">Portal role</Label>
              <Select value={inviteRoleId} onValueChange={setInviteRoleId}>
                <SelectTrigger className="w-full" id="invite-role">
                  <SelectValue placeholder="Choose a role" />
                </SelectTrigger>
                <SelectContent>
                  {(portalState?.roles ?? state.roles)
                    .filter((role) => !role.admin_access)
                    .map((role) => (
                      <SelectItem key={role.id} value={String(role.id)}>
                        {role.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            {inviteResult ? (
              <div className="space-y-2 rounded-lg border border-border bg-surface-subtle p-3">
                <p className="text-xs font-medium">Invitation link</p>
                <Input readOnly value={inviteResult} />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard.writeText(inviteResult);
                    toast.success("Invitation link copied.");
                  }}
                >
                  Copy
                </Button>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button onClick={() => void inviteUser()} disabled={busy}>
              <UserPlus className="size-4" />
              Invite
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={portalUser !== null}
        onOpenChange={(open) => {
          if (!open) setPortalUser(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{portalUser?.name || portalUser?.email}</DialogTitle>

          </DialogHeader>
          {portalUser ? (
            <div className="space-y-5">
              <section className="space-y-3">
                <h4 className="text-sm font-semibold">App access</h4>
                <div className="grid gap-3">
                  {(portalState?.access[String(portalUser.id)] ?? []).map((entry) => {
                    const app = portalState?.apps.find(
                      (candidate) => candidate.id === entry.app_id
                    );
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                      >
                        <span>{app?.name ?? entry.app_id}</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void revokeAppAccess(entry.app_id)}
                          disabled={busy}
                        >
                          Remove
                        </Button>
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-40 flex-1 grid gap-2">
                    <Label htmlFor="access-app">App</Label>
                    <Select
                      value={accessAppId || appState?.app.id || ""}
                      onValueChange={setAccessAppId}
                    >
                      <SelectTrigger className="w-full" id="access-app">
                        <SelectValue placeholder="Choose an app" />
                      </SelectTrigger>
                      <SelectContent>
                        {(portalState?.apps ?? state.apps).map((app) => (
                          <SelectItem key={app.id} value={app.id}>
                            {app.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="min-w-36 grid gap-2">
                    <Label htmlFor="access-role">Role</Label>
                    <Select value={accessRoleId} onValueChange={setAccessRoleId}>
                      <SelectTrigger className="w-full" id="access-role">
                        <SelectValue placeholder="Role" />
                      </SelectTrigger>
                      <SelectContent>
                        {(portalState?.roles ?? state.roles)
                          .filter((role) => !role.admin_access)
                          .map((role) => (
                            <SelectItem key={role.id} value={String(role.id)}>
                              {role.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button variant="outline" onClick={() => void grantAppAccess()} disabled={busy}>
                    Grant
                  </Button>
                </div>
              </section>

              <section className="space-y-3">
                <h4 className="text-sm font-semibold">Linked records</h4>
                <div className="grid gap-3">
                  {(portalState?.links[String(portalUser.id)] ?? []).map((link) => (
                    <div
                      key={link.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                    >
                      <span className="font-mono text-xs">
                        {link.collection}:{link.record_key}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void removeLink(link.id)}
                        disabled={busy}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-40 flex-1 grid gap-2">
                    <Label htmlFor="link-collection">Collection</Label>
                    <Select value={linkCollection} onValueChange={setLinkCollection}>
                      <SelectTrigger className="w-full" id="link-collection">
                        <SelectValue placeholder="Choose a collection" />
                      </SelectTrigger>
                      <SelectContent>
                        {(portalState?.collections ?? state.collections).map((collection) => (
                          <SelectItem key={collection.name} value={collection.name}>
                            {collection.label || collection.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="min-w-32 flex-1 grid gap-2">
                    <Label htmlFor="link-key">Record key</Label>
                    <Input
                      id="link-key"
                      value={linkRecordKey}
                      onChange={(event) => setLinkRecordKey(event.target.value)}
                      placeholder="Record ID"
 />
                  </div>
                  <Button variant="outline" onClick={() => void addLink()} disabled={busy}>
                    Link
                  </Button>
                </div>
              </section>

              <section className="space-y-3">
                <h4 className="text-sm font-semibold">Sessions</h4>
                <div className="grid gap-2">
                  {(portalState?.sessions ?? [])
                    .filter((session) => session.user_id === portalUser.id)
                    .map((session) => {
                      const revoked = session.revoked_at !== null;
                      return (
                        <div
                          key={session.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-mono text-xs">
                              {session.ip || "unknown"} · {session.app_id ?? "all apps"}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {new Date(session.created_at * 1000).toLocaleString()}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Expires {new Date(session.expires_at * 1000).toLocaleString()}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={revoked ? "secondary" : "success"}
                              className="rounded-md text-xs"
                            >
                              {revoked ? "revoked" : "active"}
                            </Badge>
                            {!revoked ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => void revokePortalSession(session.id)}
                                disabled={busy}
                              >
                                Revoke
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  {(portalState?.sessions ?? []).filter(
                    (session) => session.user_id === portalUser.id
                  ).length === 0 ? (
                    <p className="text-sm text-muted-foreground">No sessions.</p>
                  ) : null}
                </div>
              </section>

              <section className="flex flex-wrap gap-2 border-t border-border pt-4">
                <Button
                  variant="outline"
                  onClick={() => void impersonateUser(portalUser)}
                  disabled={busy}
                >
                  <ExternalLink className="size-4" />
                  Open
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void resetUserSessions(portalUser)}
                  disabled={busy}
                >
                  <KeyRound className="size-4" />
                  Revoke
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => void removePortalUser(portalUser)}
                  disabled={busy}
                >
                  <Trash2 className="size-4" />
                  Delete
                </Button>
              </section>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
