"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EtViewProps } from "@/engine/views-registry";
import { cms_call } from "./ui";

interface SsoStatus {
  configured: boolean;
  source: "database" | "environment" | "none";
  enabled: boolean;
  issuer: string;
  client_id: string;
  group_claim: string;
  scopes: string;
  client_secret_set: boolean;
  callback_path: string;
}

interface ShareSession {
  id: string;
  email: string;
  name: string;
  groups: string[];
  created_at: number;
  expires_at: number;
  revoked_at: number | null;
}

interface ShareOverview {
  id: string;
  app_name: string;
  page_name: string;
  page_slug: string;
  access_mode: "token" | "sso";
  sso_groups: string[];
  sso_domains: string[];
  revoked_at: number | null;
  expires_at: number | null;
  counts: {
    last_hour: number;
    last_day: number;
    denied_last_day: number;
  };
  sessions: ShareSession[];
}

export default function SsoPage({ data }: EtViewProps) {
  const initial = data.sso as SsoStatus;
  const [sso, setSso] = useState<SsoStatus>(initial);
  const [shares, setShares] = useState<ShareOverview[]>(
    (Array.isArray(data.shares) ? data.shares : []) as ShareOverview[]
  );
  const [busy, setBusy] = useState(false);
  const [issuer, setIssuer] = useState(initial.issuer);
  const [clientId, setClientId] = useState(initial.client_id);
  const [clientSecret, setClientSecret] = useState("");
  const [scopes, setScopes] = useState(initial.scopes);
  const [groupClaim, setGroupClaim] = useState(initial.group_claim);
  const [enabled, setEnabled] = useState(initial.enabled);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const result = await cms_call<{
        sso: SsoStatus;
        shares: ShareOverview[];
      }>("sso_state");
      setSso(result.sso);
      setIssuer(result.sso.issuer);
      setClientId(result.sso.client_id);
      setScopes(result.sso.scopes);
      setGroupClaim(result.sso.group_claim);
      setEnabled(result.sso.enabled);
      setShares(Array.isArray(result.shares) ? result.shares : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not load SSO state."
      );
    } finally {
      setBusy(false);
    }
  }, []);

  const saveSettings = useCallback(async () => {
    setBusy(true);
    try {
      const result = await cms_call<SsoStatus>("sso_settings_save", {
        issuer,
        client_id: clientId,
        client_secret: clientSecret,
        scopes,
        group_claim: groupClaim,
        enabled,
      });
      setSso(result);
      setIssuer(result.issuer);
      setClientId(result.client_id);
      setScopes(result.scopes);
      setGroupClaim(result.group_claim);
      setEnabled(result.enabled);
      setClientSecret("");
      toast.success("SSO settings saved.");
      await refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save SSO settings."
      );
    } finally {
      setBusy(false);
    }
  }, [clientId, clientSecret, enabled, groupClaim, issuer, refresh, scopes]);

  const revokeSession = useCallback(
    async (session: ShareSession) => {
      try {
        await cms_call("app_share_session_revoke", { id: session.id });
        setShares((current) =>
          current.map((share) => ({
            ...share,
            sessions: share.sessions.map((entry) =>
              entry.id === session.id
                ? { ...entry, revoked_at: Math.floor(Date.now() / 1000) }
                : entry
            ),
          }))
        );
        toast.success("Session revoked.");
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not revoke the session."
        );
      }
    },
    []
  );

  return (
    <div className="grid gap-5">
      <section className="grid gap-3 border border-border bg-background p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">OIDC</span>
            <Badge variant={sso.enabled ? "success" : "outline"}>
              {sso.enabled
                ? "Enabled"
                : sso.configured
                  ? "Disabled"
                  : "Not configured"}
            </Badge>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-3">
            <Label htmlFor="sso-issuer">Issuer</Label>
            <Input
              id="sso-issuer"
              value={issuer}
              onChange={(event) => setIssuer(event.target.value)}
            />
          </div>
          <div className="grid gap-3">
            <Label htmlFor="sso-client">Client ID</Label>
            <Input
              id="sso-client"
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
            />
          </div>
        </div>
        <div className="grid gap-3">
          <Label htmlFor="sso-secret">Client secret</Label>
          <Input
            id="sso-secret"
            type="password"
            value={clientSecret}
            onChange={(event) => setClientSecret(event.target.value)}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-3">
            <Label htmlFor="sso-scopes">Scopes</Label>
            <Input
              id="sso-scopes"
              value={scopes}
              onChange={(event) => setScopes(event.target.value)}
            />
          </div>
          <div className="grid gap-3">
            <Label htmlFor="sso-group-claim">Group claim</Label>
            <Input
              id="sso-group-claim"
              value={groupClaim}
              onChange={(event) => setGroupClaim(event.target.value)}
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={enabled}
            onCheckedChange={(checked) => setEnabled(checked === true)}
          />
          Enabled
        </label>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span>Source: {sso.source}</span>
          <span>Callback: {sso.callback_path}</span>
          <span>
            Secret: {sso.client_secret_set ? "stored" : "not stored"}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void saveSettings()} disabled={busy}>
            Save
          </Button>
          <Button
            variant="outline"
            onClick={() => void refresh()}
            disabled={busy}
          >
            Refresh
          </Button>
        </div>
      </section>

      <section className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-surface-subtle text-left">
            <tr>
              <th className="px-3 py-2 font-medium">App</th>
              <th className="px-3 py-2 font-medium">Page</th>
              <th className="px-3 py-2 font-medium">Access</th>
              <th className="px-3 py-2 font-medium">Groups</th>
              <th className="px-3 py-2 font-medium">Domains</th>
              <th className="px-3 py-2 font-medium">Views</th>
              <th className="px-3 py-2 font-medium">Sessions</th>
            </tr>
          </thead>
          <tbody>
            {shares.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-3 py-10 text-center text-muted-foreground"
                >
                  No share links.
                </td>
              </tr>
            ) : (
              shares.map((share) => (
                <tr key={share.id} className="border-b border-border">
                  <td className="px-3 py-2">{share.app_name}</td>
                  <td className="px-3 py-2">{share.page_name}</td>
                  <td className="px-3 py-2">
                    <Badge
                      variant={
                        share.revoked_at
                          ? "secondary"
                          : share.access_mode === "sso"
                            ? "success"
                            : "outline"
                      }
                    >
                      {share.revoked_at
                        ? "revoked"
                        : share.access_mode === "sso"
                          ? "SSO"
                          : "token"}
                    </Badge>
                  </td>
                  <td className="px-3 py-2">
                    {share.sso_groups.length > 0
                      ? share.sso_groups.join(", ")
                      : "Any"}
                  </td>
                  <td className="px-3 py-2">
                    {share.sso_domains.length > 0
                      ? share.sso_domains.join(", ")
                      : "Any"}
                  </td>
                  <td className="px-3 py-2">
                    {share.counts.last_day} / {share.counts.denied_last_day}{" "}
                    denied
                  </td>
                  <td className="px-3 py-2">
                    <div className="grid gap-2">
                      {share.sessions.length === 0 ? (
                        <span className="text-muted-foreground">None</span>
                      ) : (
                        share.sessions.map((session) => (
                          <div
                            key={session.id}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <span className="truncate">
                              {session.email || session.name}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {session.revoked_at ? "revoked" : "active"}
                            </span>
                            {session.revoked_at ? null : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void revokeSession(session)}
                              >
                                Revoke
                              </Button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
