"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CmsField } from "@/modules/cms/cms-types";
import { cms_call } from "./ui";

interface ImportSheetSummary {
  name: string;
  headers: string[];
  total_rows: number;
  stored_rows: number;
  truncated: boolean;
  preview: unknown[][];
}

interface ImportResult {
  dry_run: boolean;
  imported: number;
  failed: number;
  total: number;
  errors: Array<{ row: number; message: string }>;
}

interface ExcelImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collection: string;
  fields: CmsField[];
  csrfToken: string;
  onImported: () => void;
}

function importable_fields(fields: CmsField[]): CmsField[] {
  return fields.filter(
    (field) =>
      field.type !== "alias" &&
      !field.readonly &&
      field.interface !== "formula" &&
      field.interface !== "rollup" &&
      field.interface !== "lookup" &&
      field.interface !== "child_records"
  );
}

function auto_mapping(
  headers: string[],
  fields: CmsField[]
): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const header of headers) {
    const normalized = header.trim().toLowerCase();
    const match =
      fields.find((field) => field.name.toLowerCase() === normalized) ??
      fields.find((field) => (field.label || "").toLowerCase() === normalized);
    if (match) mapping[header] = match.name;
  }
  return mapping;
}

function cell(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") {
    const text = JSON.stringify(value);
    return text.length > 40 ? `${text.slice(0, 40)}…` : text;
  }
  const text = String(value);
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

export function ExcelImportDialog({
  open,
  onOpenChange,
  collection,
  fields,
  csrfToken,
  onImported,
}: ExcelImportDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [importId, setImportId] = useState("");
  const [sheets, setSheets] = useState<ImportSheetSummary[]>([]);
  const [sheetName, setSheetName] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");

  const availableFields = useMemo(() => importable_fields(fields), [fields]);
  const sheet = sheets.find((entry) => entry.name === sheetName) ?? null;

  useEffect(() => {
    if (!open) return;
    setFile(null);
    setParsing(false);
    setImportId("");
    setSheets([]);
    setSheetName("");
    setMapping({});
    setLoading(false);
    setResult(null);
    setError("");
  }, [open, collection]);

  useEffect(() => {
    if (!sheet) return;
    setMapping(auto_mapping(sheet.headers, availableFields));
    setResult(null);
  }, [availableFields, sheet]);

  const parse = useCallback(async () => {
    if (!file) {
      toast.error("Choose an .xlsx file.");
      return;
    }
    setParsing(true);
    setError("");
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("csrf_token", csrfToken);
      form.append("collection", collection);
      const response = await fetch("/api/admin/import/parse", {
        method: "POST",
        body: form,
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        import_id?: string;
        sheets?: ImportSheetSummary[];
      };
      if (!response.ok || !payload.ok || !payload.import_id) {
        throw new Error(payload.error || "The workbook could not be parsed.");
      }
      setImportId(payload.import_id);
      const nextSheets = Array.isArray(payload.sheets) ? payload.sheets : [];
      setSheets(nextSheets);
      const first = nextSheets[0];
      if (first) {
        setSheetName(first.name);
        setMapping(auto_mapping(first.headers, availableFields));
      }
    } catch (parseError) {
      setError(
        parseError instanceof Error
          ? parseError.message
          : "The workbook could not be parsed."
      );
    } finally {
      setParsing(false);
    }
  }, [availableFields, collection, csrfToken, file]);

  const run = useCallback(
    async (dryRun: boolean) => {
      if (!importId || !sheetName) return;
      setLoading(true);
      setError("");
      try {
        const response = await cms_call<ImportResult>("data_import_run", {
          import_id: importId,
          sheet: sheetName,
          mapping,
          dry_run: dryRun,
        });
        setResult(response);
        if (!dryRun && response.imported > 0) {
          toast.success(
            `Imported ${response.imported} record${response.imported === 1 ? "" : "s"}.`
          );
          onImported();
        }
      } catch (runError) {
        setError(
          runError instanceof Error ? runError.message : "The import failed."
        );
      } finally {
        setLoading(false);
      }
    },
    [importId, mapping, onImported, sheetName]
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="size-5" />
            Import Excel
          </DialogTitle>

        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div className="grid gap-3">
              <Label htmlFor="excel-import-file">Workbook</Label>
              <Input
                id="excel-import-file"
                type="file"
                accept=".xlsx"
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  setImportId("");
                  setSheets([]);
                  setResult(null);
                  setError("");
                }}
              />
            </div>
            <Button
              className="self-start"
              onClick={() => void parse()}
              disabled={!file || parsing}
            >
              {parsing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              {parsing ? "Parsing…" : "Parse"}
            </Button>
          </div>

          {error ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          {sheets.length > 0 ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-3">
                  <Label htmlFor="excel-import-sheet">Sheet</Label>
                  <Select value={sheetName} onValueChange={setSheetName}>
                    <SelectTrigger id="excel-import-sheet">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {sheets.map((entry) => (
                        <SelectItem key={entry.name} value={entry.name}>
                          {entry.name} · {entry.total_rows} rows
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <p className="text-xs text-muted-foreground">
                    {sheet?.truncated
                      ? `Only the first ${sheet.stored_rows} of ${sheet.total_rows} rows were stored.`
                      : "All rows were stored."}
                  </p>
                </div>
              </div>

              {sheet ? (
                <>
                  <div className="overflow-hidden rounded-lg border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[42%]">Workbook column</TableHead>
                          <TableHead>Eterc field</TableHead>
                          <TableHead className="hidden md:table-cell">
                            Preview
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sheet.headers.map((header, index) => (
                          <TableRow key={`${header}-${index}`}>
                            <TableCell className="text-xs font-medium">
                              {header}
                            </TableCell>
                            <TableCell>
                              <Select
                                value={mapping[header] ?? "__skip"}
                                onValueChange={(value) => {
                                  setResult(null);
                                  setMapping((current) => ({
                                    ...current,
                                    [header]: value === "__skip" ? "" : value,
                                  }));
                                }}
                              >
                                <SelectTrigger className="h-8">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__skip">Skip</SelectItem>
                                  {availableFields.map((field) => (
                                    <SelectItem key={field.name} value={field.name}>
                                      {field.label || field.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                              {cell(sheet.preview[0]?.[index])}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => void run(true)}
                      disabled={loading || !importId}
                    >
                      {loading ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : null}
                      Validate
                    </Button>
                    <Button
                      onClick={() => void run(false)}
                      disabled={
                        loading ||
                        !importId ||
                        (result?.dry_run === true && result.failed > 0)
                      }
                    >
                      {loading ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : null}
                      Import
                    </Button>
                  </div>

                  {result ? (
                    <div className="space-y-2 rounded-lg border border-border p-3">
                      <div className="flex flex-wrap gap-3 text-sm">
                        <span>
                          {result.dry_run ? "Validation" : "Import"}:{" "}
                          <strong>
                            {result.dry_run
                              ? result.total - result.failed
                              : result.imported}
                          </strong>{" "}
                          {result.dry_run ? "valid" : "imported"} ·{" "}
                          <strong>{result.failed}</strong> failed ·{" "}
                          <strong>{result.total}</strong> total
                        </span>
                      </div>
                      {result.errors.length > 0 ? (
                        <div className="max-h-40 space-y-1 overflow-y-auto text-xs text-destructive">
                          {result.errors.slice(0, 30).map((entry) => (
                            <p key={`${entry.row}-${entry.message}`}>
                              Row {entry.row}: {entry.message}
                            </p>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-success">
                          No row errors found.
                        </p>
                      )}
                    </div>
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
