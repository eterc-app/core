import { BASE_URL } from "@/engine/config";
import { Flashdata } from "@/engine/ui/Flashdata";
import { EtForm } from "@/engine/ui/EtForm";
import type { EtViewProps } from "@/engine/views-registry";
import { Pagination } from "@/modules/pagination/PaginationRenderer";
import { EmptyState } from "@/components/app/EmptyState";
import { PageActions } from "@/components/app/PageActions";
import { PageActionsPortal } from "@/components/app/PageActionsSlot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Plus, Users } from "lucide-react";
import { PerPageSelect } from "./PerPageSelect";

export default function Manage({ data }: EtViewProps) {
  const rows = (data.rows ?? []) as Array<Record<string, unknown>>;
  const requests = (data.access_requests ?? []) as Array<Record<string, unknown>>;
  const pagination_data = (data.pagination_data ?? {}) as Record<string, unknown>;
  const per_page_options = (data.per_page_options ?? []) as number[];
  const selected_per_page = Number(data.selected_per_page ?? 1);

  const base = BASE_URL.endsWith("/") ? BASE_URL : `${BASE_URL}/`;
  const has_pagination =
    Number(pagination_data.total_rows ?? 0) > Number(pagination_data.limit ?? 0);

  return (
    <div className="app-page">
      <PageActionsPortal>
        <PageActions
          items={[
            {
              label: "Create",
              icon: <Plus className="size-4" />,
              href: `${base}administrators/create`,
              variant: "default",
            },
          ]}
 />
      </PageActionsPortal>

      <Flashdata />

      {requests.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Access requests
            </h2>
            <span className="text-xs text-muted-foreground">
              {requests.length} pending
            </span>
          </div>

          <div className="overflow-hidden bg-background">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">Request</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Verified</TableHead>
                  <TableHead className="w-44 px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((request) => (
                  <TableRow key={String(request.id)}>
                    <TableCell className="px-4">
                      <span className="block font-semibold text-muted-foreground">
                        {String(request.username ?? "")}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {String(request.name ?? "") || "—"}
                      </span>
                      {String(request.message ?? "") ? (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {String(request.message)}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {String(request.email ?? "")}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {shortDate(request.verified_at)}
                    </TableCell>
                    <TableCell className="px-4 text-right">
                      <div className="flex justify-end gap-2">
                        <EtForm
                          action="eterc_administrators/submit_request_approve"
                          params={[Number(request.id)]}
                        >
                          <Button type="submit" size="sm">
                            Approve
                          </Button>
                        </EtForm>
                        <EtForm
                          action="eterc_administrators/submit_request_reject"
                          params={[Number(request.id)]}
                        >
                          <Button type="submit" size="sm" variant="outline">
                            Reject
                          </Button>
                        </EtForm>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={<Users className="size-5" strokeWidth={1.75} />}
          title="No administrators yet"

          action={
            <Button asChild>
              <a href={`${base}administrators/create`}>Create</a>
            </Button>
          }
 />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-row items-center justify-between gap-3 px-1">
            <h2 className="text-sm font-semibold text-muted-foreground">Administrators</h2>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              Records per page
              <PerPageSelect
                options={per_page_options}
                selected={selected_per_page}
 />
            </div>
          </div>
          <div className="overflow-hidden bg-background">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">User</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-24 px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={String(row.id)}>
                    <TableCell className="px-4">
                      <a
                        href={`${base}administrators/show/${row.id}`}
                        className="block font-semibold text-muted-foreground hover:underline"
                      >
                        {String(row.display_name ?? row.username ?? "")}
                      </a>
                      <span className="block font-mono text-xs text-muted-foreground">
                        {"@"}
                        {String(row.username ?? "")}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {String(row.email ?? "") || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {String(row.role_name ?? "Unassigned")}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          String(row.active_formatted ?? "").toLowerCase() ===
                          "active"
                            ? "success"
                            : "outline"
                        }
                      >
                        {String(row.active_formatted ?? "")}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 text-right">
                      <Button asChild variant="outline" size="sm">
                        <a href={`${base}administrators/show/${row.id}`}>
                          View
                        </a>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {has_pagination ? (
            <div className="flex justify-end">
              <Pagination
                data={{ ...pagination_data, include_showing_statement: false }}
 />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function shortDate(value: unknown): string {
  const seconds = Number(value ?? 0);
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  return new Date(seconds * 1000).toLocaleDateString();
}
