"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  FileSpreadsheet,
  FileText,
  Loader2,
  Play,
  Plus,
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
import { Checkbox } from "@/components/ui/checkbox";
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
import { cn } from "@/lib/utils";
import type { EtViewProps } from "@/engine/views-registry";
import type { CmsCollectionWithFields } from "@/modules/cms/cms-types";
import type {
  CmsReport,
  ReportAggregate,
  ReportResult,
  ReportType,
} from "@/modules/reports/report-store";
import { EmptyState, cms_call } from "./ui";
import { PageSidebarNav } from "./PageSidebarNav";

interface ReportsState {
  reports: CmsReport[];
  collections: CmsCollectionWithFields[];
  types: ReportType[];
  aggregates: ReportAggregate[];
}

const TYPE_LABELS: Record<ReportType, string> = {
  table: "Table",
  bar: "Bar chart",
  line: "Line chart",
  pie: "Pie chart",
  number: "Single number",
};

const FILTER_OPERATORS = [
  { value: "_eq", label: "Equals" },
  { value: "_neq", label: "Not equal" },
  { value: "_contains", label: "Contains" },
  { value: "_not_contains", label: "Not contains" },
  { value: "_starts_with", label: "Starts with" },
  { value: "_ends_with", label: "Ends with" },
  { value: "_gt", label: "Greater than" },
  { value: "_gte", label: "Greater or equal" },
  { value: "_lt", label: "Less than" },
  { value: "_lte", label: "Less or equal" },
  { value: "_null", label: "Is empty" },
  { value: "_in", label: "In list" },
] as const;

interface CalculatedColumnDraft {
  name: string;
  label: string;
  expression: string;
}

interface FilterDraft {
  field: string;
  operator: string;
  value?: unknown;
}

function parse_json_rows<T>(value: string): T[] {
  try {
    const parsed = JSON.parse(value || "[]") as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export default function ReportsBuilder(_props: EtViewProps) {
  const { confirm, dialog } = useConfirm();
  const [state, setState] = useState<ReportsState>({
    reports: [],
    collections: [],
    types: [],
    aggregates: [],
  });
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCollection, setNewCollection] = useState("");
  const [newType, setNewType] = useState<ReportType>("table");
  const [result, setResult] = useState<ReportResult | null>(null);

  const [name, setName] = useState("");
  const [collection, setCollection] = useState("");
  const [type, setType] = useState<ReportType>("table");
  const [groupBy, setGroupBy] = useState("");
  const [aggregate, setAggregate] = useState<ReportAggregate>("count");
  const [aggregateField, setAggregateField] = useState("");
  const [labelField, setLabelField] = useState("");
  const [sortField, setSortField] = useState("");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [limit, setLimit] = useState("500");
  const [columns, setColumns] = useState("");
  const [calculatedJson, setCalculatedJson] = useState("[]");
  const [filtersJson, setFiltersJson] = useState("[]");
  const [status, setStatus] = useState("active");

  const selected = useMemo(
    () => state.reports.find((report) => report.id === selectedId) ?? null,
    [selectedId, state.reports]
  );
  const collectionMeta = useMemo(
    () => state.collections.find((entry) => entry.name === collection),
    [collection, state.collections]
  );
  const calculatedRows = useMemo(
    () => parse_json_rows<CalculatedColumnDraft>(calculatedJson),
    [calculatedJson]
  );
  const filterRows = useMemo(
    () => parse_json_rows<FilterDraft>(filtersJson),
    [filtersJson]
  );
  const columnNames = useMemo(
    () =>
      columns
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean),
    [columns]
  );
  const availableColumns = useMemo(() => {
    const fields = (collectionMeta?.fields ?? []).map((field) => ({
      name: field.name,
      label: field.label || field.name,
    }));
    const known = new Set(fields.map((field) => field.name));
    return [
      ...fields,
      ...columnNames
        .filter((name) => !known.has(name))
        .map((name) => ({ name, label: name })),
    ];
  }, [collectionMeta, columnNames]);
  const effectiveColumns = useMemo(() => {
    if (columnNames.length > 0) return new Set(columnNames);
    return new Set(availableColumns.map((field) => field.name));
  }, [availableColumns, columnNames]);

  const updateCalculatedRows = useCallback(
    (rows: CalculatedColumnDraft[]) => {
      setCalculatedJson(JSON.stringify(rows, null, 2));
    },
    []
  );
  const updateFilterRows = useCallback((rows: FilterDraft[]) => {
    setFiltersJson(JSON.stringify(rows, null, 2));
  }, []);
  const toggleColumn = useCallback(
    (name: string, checked: boolean) => {
      const all = availableColumns.map((field) => field.name);
      const next = new Set(effectiveColumns);
      if (checked) next.add(name);
      else next.delete(name);
      const selected = all.filter((field) => next.has(field));
      if (selected.length === 0) return;
      setColumns(selected.length === all.length ? "" : selected.join(", "));
    },
    [availableColumns, effectiveColumns]
  );
  useSetNavbarMeta(
    useMemo(
      () => ({
        pageSidebar: true,
        section: "Reports",
        title: selected?.name || "Reports",
        rightSidebarPanel: selected
          ? {
              title: "Export",
              icon: <FileSpreadsheet className="size-4" />,
              active: true,
              onOpen: () => {},
              onClose: () => {},
              content: (
                <div className="app-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                  <p className="truncate text-sm font-medium">
                    {selected.name}
                  </p>
                  <div className="grid gap-2">
                    <Button
                      asChild
                      variant="outline"
                      className="w-full justify-start"
                    >
                      <a
                        href={`/api/admin/reports/export/${selected.id}?format=csv`}
                      >
                        <FileText className="size-4" />
                        CSV
                      </a>
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      className="w-full justify-start"
                    >
                      <a
                        href={`/api/admin/reports/export/${selected.id}?format=xlsx`}
                      >
                        <FileSpreadsheet className="size-4" />
                        Excel
                      </a>
                    </Button>
                  </div>
                </div>
              ),
            }
          : undefined,
      }),
      [selected]
    )
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const loaded = await cms_call<ReportsState>("reports_state");
      setState({
        reports: Array.isArray(loaded.reports) ? loaded.reports : [],
        collections: Array.isArray(loaded.collections) ? loaded.collections : [],
        types: Array.isArray(loaded.types) ? loaded.types : [],
        aggregates: Array.isArray(loaded.aggregates) ? loaded.aggregates : [],
      });
      setSelectedId((current) =>
        loaded.reports.some((report) => report.id === current)
          ? current
          : loaded.reports[0]?.id ?? ""
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load reports.");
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
    setType(selected.type);
    setGroupBy(selected.config.group_by);
    setAggregate(selected.config.aggregate);
    setAggregateField(selected.config.aggregate_field);
    setLabelField(selected.config.label_field);
    setSortField(selected.config.sort_field);
    setSortDirection(selected.config.sort_direction);
    setLimit(String(selected.config.limit));
    setColumns(selected.config.columns.join(", "));
    setCalculatedJson(
      JSON.stringify(selected.config.calculated_columns ?? [], null, 2)
    );
    setFiltersJson(JSON.stringify(selected.config.filters, null, 2));
    setStatus(selected.status);
    setResult(null);
  }, [selected]);

  const create = useCallback(async () => {
    if (!newName.trim() || !newCollection) {
      toast.error("Enter a report name and collection.");
      return;
    }
    setBusy(true);
    try {
      const created = await cms_call<CmsReport>("report_create", {
        name: newName,
        collection: newCollection,
        type: newType,
        config: { aggregate: "count", limit: 500 },
      });
      toast.success("Report created.");
      setDialogOpen(false);
      setNewName("");
      setNewCollection("");
      await load();
      setSelectedId(created.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the report.");
    } finally {
      setBusy(false);
    }
  }, [load, newCollection, newName, newType]);

  const parseFilters = useCallback(() => {
    try {
      const parsed = JSON.parse(filtersJson || "[]") as unknown;
      if (!Array.isArray(parsed)) throw new Error("Filters must be a list.");
      return parsed;
    } catch {
      toast.error("Filters must be a JSON array of { field, operator, value }.");
      return null;
    }
  }, [filtersJson]);

  const save = useCallback(async () => {
    if (!selected) return;
    const filters = parseFilters();
    if (filters === null) return;
    let calculatedColumns: unknown[] = [];
    try {
      const parsed = JSON.parse(calculatedJson || "[]") as unknown;
      if (!Array.isArray(parsed)) throw new Error("Calculated columns must be a list.");
      calculatedColumns = parsed;
    } catch {
      toast.error(
        'Calculated columns must be a JSON array of { name, label, expression }.'
      );
      return;
    }
    setBusy(true);
    try {
      await cms_call("report_update", {
        id: selected.id,
        name,
        collection,
        type,
        status,
        config: {
          group_by: groupBy,
          aggregate,
          aggregate_field: aggregateField,
          label_field: labelField,
          sort_field: sortField,
          sort_direction: sortDirection,
          limit: Number(limit) || 500,
          columns: columns
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean),
          calculated_columns: calculatedColumns,
          filters,
        },
      });
      toast.success("Report saved.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the report.");
    } finally {
      setBusy(false);
    }
  }, [
    aggregate,
    aggregateField,
    calculatedJson,
    columns,
    groupBy,
    labelField,
    limit,
    name,
    parseFilters,
    selected,
    sortDirection,
    sortField,
    status,
    type,
    collection,
    load,
  ]);

  const run = useCallback(async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const preview = await cms_call<ReportResult>("report_run", {
        id: selected.id,
      });
      setResult(preview);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not run the report.");
    } finally {
      setBusy(false);
    }
  }, [selected]);

  const remove = useCallback(async () => {
    if (!selected) return;
    const approved = await confirm({
      title: "Delete report?",
      description: `“${selected.name}” will stop working in dashboards.`,
      confirmLabel: "Delete",
      tone: "destructive",
    });
    if (!approved) return;
    setBusy(true);
    try {
      await cms_call("report_delete", { id: selected.id });
      toast.success("Report deleted.");
      setResult(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the report.");
    } finally {
      setBusy(false);
    }
  }, [confirm, load, selected]);

  const pageSidebar = (
    <PageSidebarNav
      title="Reports"
      count={state.reports.length}
      emptyText="No reports yet."
      items={state.reports.map((report) => ({
        id: report.id,
        label: report.name,
        icon: <BarChart3 className="size-3.5" strokeWidth={1.75} />,
        active: report.id === selectedId,
        onSelect: () => setSelectedId(report.id),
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
        {selected ? (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            title="Preview"
            aria-label="Preview"
            onClick={() => void run()}
            disabled={busy}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Play className="size-4" />
            )}
          </Button>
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
              icon={<BarChart3 className="size-5" />}
              title="Select a report"
            />
          ) : (
            <div className="space-y-5">

              <div className="grid gap-4 bg-background p-4 sm:grid-cols-2">
                <div className="min-w-0 grid gap-3">
                  <Label htmlFor="report-name">Name</Label>
                  <Input id="report-name" value={name} onChange={(event) => setName(event.target.value)} />
                </div>
                <div className="min-w-0 grid gap-3">
                  <Label htmlFor="report-collection">Collection</Label>
                  <Select value={collection} onValueChange={setCollection}>
                    <SelectTrigger id="report-collection" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {state.collections.map((entry) => (
                        <SelectItem key={entry.name} value={entry.name}>
                          {entry.label || entry.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 grid gap-3">
                  <Label htmlFor="report-type">Display</Label>
                  <Select value={type} onValueChange={(value) => setType(value as ReportType)}>
                    <SelectTrigger id="report-type" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(state.types.length ? state.types : (Object.keys(TYPE_LABELS) as ReportType[])).map((entry) => (
                        <SelectItem key={entry} value={entry}>{TYPE_LABELS[entry]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 grid gap-3">
                  <Label htmlFor="report-status">Status</Label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger id="report-status" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 grid gap-3">
                  <Label htmlFor="report-group">Group by</Label>
                  <Select value={groupBy || "__none"} onValueChange={(value) => setGroupBy(value === "__none" ? "" : value)}>
                    <SelectTrigger id="report-group" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none">No grouping</SelectItem>
                      {(collectionMeta?.fields ?? []).map((field) => (
                        <SelectItem key={field.name} value={field.name}>{field.label || field.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 grid gap-3">
                  <Label htmlFor="report-aggregate">Aggregate</Label>
                  <Select value={aggregate} onValueChange={(value) => setAggregate(value as ReportAggregate)}>
                    <SelectTrigger id="report-aggregate" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="count">Count</SelectItem>
                      <SelectItem value="sum">Sum</SelectItem>
                      <SelectItem value="avg">Average</SelectItem>
                      <SelectItem value="min">Minimum</SelectItem>
                      <SelectItem value="max">Maximum</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 grid gap-3">
                  <Label htmlFor="report-sort">Sort field</Label>
                  <Select value={sortField || "__none"} onValueChange={(value) => setSortField(value === "__none" ? "" : value)}>
                    <SelectTrigger id="report-sort" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none">Default</SelectItem>
                      {(collectionMeta?.fields ?? []).map((field) => (
                        <SelectItem key={field.name} value={field.name}>{field.label || field.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0 grid gap-3">
                  <Label htmlFor="report-direction">Direction</Label>
                  <Select value={sortDirection} onValueChange={(value) => setSortDirection(value === "asc" ? "asc" : "desc")}>
                    <SelectTrigger id="report-direction" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="desc">Descending</SelectItem>
                      <SelectItem value="asc">Ascending</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {aggregate !== "count" ? (
                  <div className="min-w-0 grid gap-3">
                    <Label htmlFor="report-aggregate-field">Number field</Label>
                    <Select value={aggregateField || "__none"} onValueChange={(value) => setAggregateField(value === "__none" ? "" : value)}>
                      <SelectTrigger id="report-aggregate-field" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none">Choose a field</SelectItem>
                        {(collectionMeta?.fields ?? []).map((field) => (
                          <SelectItem key={field.name} value={field.name}>{field.label || field.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                <div className={cn("min-w-0 grid gap-3", aggregate === "count" && "sm:col-span-2")}>
                  <Label htmlFor="report-limit">Row limit</Label>
                  <Input id="report-limit" type="number" value={limit} onChange={(event) => setLimit(event.target.value)} />
                </div>
                </div>

              <section className="grid gap-3 bg-background p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Columns</h3>
                  <Badge variant="outline" className="rounded-md text-xs">
                    {effectiveColumns.size}
                  </Badge>
                </div>
                <div className="app-scrollbar grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
                  {availableColumns.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No fields.</p>
                  ) : (
                    availableColumns.map((field) => (
                      <label
                        key={field.name}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={effectiveColumns.has(field.name)}
                          onCheckedChange={(checked) =>
                            toggleColumn(field.name, checked === true)
                          }
                        />
                        <span className="min-w-0 truncate">{field.label}</span>
                      </label>
                    ))
                  )}
                </div>
              </section>

              <section className="grid gap-3 bg-background p-4">
                <h3 className="text-sm font-semibold">Calculated columns</h3>
                {calculatedRows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No calculated columns.
                  </p>
                ) : (
                  <div className="grid gap-3">
                    {calculatedRows.map((row, index) => (
                      <div
                        key={index}
                        className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-end"
                      >
                        <div className="grid gap-2">
                          <Label htmlFor={`calculated-name-${index}`}>
                            Name
                          </Label>
                          <Input
                            id={`calculated-name-${index}`}
                            value={row.name}
                            onChange={(event) => {
                              const next = [...calculatedRows];
                              next[index] = {
                                ...next[index]!,
                                name: event.target.value,
                              };
                              updateCalculatedRows(next);
                            }}
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor={`calculated-label-${index}`}>
                            Label
                          </Label>
                          <Input
                            id={`calculated-label-${index}`}
                            value={row.label}
                            onChange={(event) => {
                              const next = [...calculatedRows];
                              next[index] = {
                                ...next[index]!,
                                label: event.target.value,
                              };
                              updateCalculatedRows(next);
                            }}
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor={`calculated-expression-${index}`}>
                            Expression
                          </Label>
                          <Input
                            id={`calculated-expression-${index}`}
                            value={row.expression}
                            onChange={(event) => {
                              const next = [...calculatedRows];
                              next[index] = {
                                ...next[index]!,
                                expression: event.target.value,
                              };
                              updateCalculatedRows(next);
                            }}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Delete calculated column"
                          title="Delete calculated column"
                          onClick={() =>
                            updateCalculatedRows(
                              calculatedRows.filter(
                                (_, entry) => entry !== index
                              )
                            )
                          }
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      updateCalculatedRows([
                        ...calculatedRows,
                        { name: "", label: "", expression: "" },
                      ])
                    }
                  >
                    <Plus className="size-3.5" />
                    Add
                  </Button>
                </div>
              </section>

              <section className="grid gap-3 bg-background p-4">
                <h3 className="text-sm font-semibold">Filters</h3>
                {filterRows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No filters.</p>
                ) : (
                  <div className="grid gap-3">
                    {filterRows.map((row, index) => (
                      <div
                        key={index}
                        className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
                      >
                        <div className="grid gap-2">
                          <Label>Field</Label>
                          <Select
                            value={row.field}
                            onValueChange={(value) => {
                              const next = [...filterRows];
                              next[index] = { ...next[index]!, field: value };
                              updateFilterRows(next);
                            }}
                          >
                            <SelectTrigger
                              className="w-full"
                              aria-label="Filter field"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {(collectionMeta?.fields ?? []).map((field) => (
                                <SelectItem key={field.name} value={field.name}>
                                  {field.label || field.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="grid gap-2">
                          <Label>Operator</Label>
                          <Select
                            value={row.operator}
                            onValueChange={(value) => {
                              const next = [...filterRows];
                              const current = next[index]!;
                              next[index] = {
                                ...current,
                                operator: value,
                                value:
                                  value === "_null"
                                    ? undefined
                                    : value === "_in"
                                      ? Array.isArray(current.value)
                                        ? current.value
                                        : []
                                      : typeof current.value === "string"
                                        ? current.value
                                        : "",
                              };
                              updateFilterRows(next);
                            }}
                          >
                            <SelectTrigger
                              className="w-full"
                              aria-label="Filter operator"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {FILTER_OPERATORS.map((operator) => (
                                <SelectItem
                                  key={operator.value}
                                  value={operator.value}
                                >
                                  {operator.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="grid gap-2">
                          <Label>Value</Label>
                          {row.operator === "_null" ? (
                            <div className="h-13 rounded-lg border border-border bg-muted/40" />
                          ) : (
                            <Input
                              aria-label="Filter value"
                              value={
                                Array.isArray(row.value)
                                  ? row.value.join(", ")
                                  : row.value === undefined ||
                                      row.value === null
                                    ? ""
                                    : String(row.value)
                              }
                              onChange={(event) => {
                                const next = [...filterRows];
                                const current = next[index]!;
                                next[index] = {
                                  ...current,
                                  value:
                                    current.operator === "_in"
                                      ? event.target.value
                                          .split(",")
                                          .map((entry) => entry.trim())
                                          .filter(Boolean)
                                      : event.target.value,
                                };
                                updateFilterRows(next);
                              }}
                            />
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Delete filter"
                          title="Delete filter"
                          onClick={() =>
                            updateFilterRows(
                              filterRows.filter((_, entry) => entry !== index)
                            )
                          }
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      updateFilterRows([
                        ...filterRows,
                        {
                          field: collectionMeta?.fields[0]?.name ?? "",
                          operator: "_eq",
                          value: "",
                        },
                      ])
                    }
                  >
                    <Plus className="size-3.5" />
                    Add
                  </Button>
                </div>
              </section>

              <div className="flex justify-end">
                <Button onClick={() => void save()} disabled={busy}>
                  Save
                </Button>
              </div>

              {result ? (
                <ReportPreview result={result} />
              ) : null}

              <details className="bg-background p-4">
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New report</DialogTitle>

          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3">
              <Label htmlFor="new-report-name">Name</Label>
              <Input id="new-report-name" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Open invoices by status" />
            </div>
            <div className="grid gap-3">
              <Label htmlFor="new-report-collection">Collection</Label>
              <Select value={newCollection} onValueChange={setNewCollection}>
                <SelectTrigger id="new-report-collection" className="w-full"><SelectValue placeholder="Choose a collection" /></SelectTrigger>
                <SelectContent>
                  {state.collections.map((entry) => (
                    <SelectItem key={entry.name} value={entry.name}>{entry.label || entry.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3">
              <Label htmlFor="new-report-type">Display</Label>
              <Select value={newType} onValueChange={(value) => setNewType(value as ReportType)}>
                <SelectTrigger id="new-report-type" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(TYPE_LABELS) as ReportType[]).map((entry) => (
                    <SelectItem key={entry} value={entry}>{TYPE_LABELS[entry]}</SelectItem>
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

export function ReportPreview({ result }: { result: ReportResult }) {
  if (result.report.type === "table") {
    return (
      <div className="overflow-hidden bg-background">
        <div className="border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold">{result.report.name}</h3>
          <p className="text-xs text-muted-foreground">{result.total} matching records</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-surface-subtle text-left">
              <tr>
                {result.columns.map((column) => (
                  <th key={column} className="px-3 py-2 font-medium">{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.length === 0 ? (
                <tr><td colSpan={Math.max(1, result.columns.length)} className="px-3 py-8 text-center text-muted-foreground">No data.</td></tr>
              ) : result.rows.map((row, index) => (
                <tr key={index} className="border-b border-border last:border-b-0">
                  {result.columns.map((column) => (
                    <td key={column} className="max-w-52 truncate px-3 py-2">{String(row[column] ?? "—")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  if (result.report.type === "number") {
    return (
      <div className="bg-background p-6">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{result.report.name}</p>
        <p className="mt-2 text-4xl font-semibold">{result.values[0] ?? 0}</p>
        <p className="text-xs text-muted-foreground">{result.total} matching records</p>
      </div>
    );
  }
  const max = Math.max(1, ...result.values.map((value) => Math.abs(value)));
  return (
    <div className="bg-background p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{result.report.name}</h3>
        <Badge variant="outline" className="rounded-md text-xs">{result.report.type}</Badge>
      </div>
      <div className="mt-4 space-y-3">
        {result.labels.length === 0 ? (
          <p className="text-sm text-muted-foreground">No data.</p>
        ) : result.labels.map((label, index) => (
          <div key={`${label}-${index}`} className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
            <span className="truncate text-muted-foreground">{label}</span>
            <span className="h-2 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-foreground"
                style={{ width: `${Math.max(2, (Math.abs(result.values[index] ?? 0) / max) * 100)}%` }}
 />
            </span>
            <span className="tabular-nums">{result.values[index] ?? 0}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
