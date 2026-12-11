"use client";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CmsCollectionWithFields } from "@/modules/cms/cms-types";

export interface ProfileIssueView {
  path: string;
  message: string;
}

interface MappingField {
  key: string;
  label: string;
}

interface MappingSection {
  key: string;
  section: string;
  label: string;
  fields: MappingField[];
}

const SECTIONS: MappingSection[] = [
  {
    key: "products",
    section: "product",
    label: "Products",
    fields: [
      { key: "id", label: "ID" },
      { key: "name", label: "Name" },
      { key: "price", label: "Price" },
      { key: "tax", label: "Tax rate" },
      { key: "stock", label: "Stock" },
      { key: "active", label: "Active" },
    ],
  },
  {
    key: "sales",
    section: "sale",
    label: "Sales",
    fields: [
      { key: "id", label: "ID" },
      { key: "number", label: "Number" },
      { key: "customer", label: "Customer" },
      { key: "subtotal", label: "Subtotal" },
      { key: "discount", label: "Discount" },
      { key: "tax", label: "Tax" },
      { key: "total", label: "Total" },
      { key: "paid", label: "Paid" },
      { key: "status", label: "Status" },
      { key: "cashier", label: "Cashier" },
      { key: "session", label: "Session" },
      { key: "register", label: "Register" },
    ],
  },
  {
    key: "lines",
    section: "line",
    label: "Sale lines",
    fields: [
      { key: "sale", label: "Sale" },
      { key: "product", label: "Product" },
      { key: "name", label: "Name" },
      { key: "quantity", label: "Quantity" },
      { key: "price", label: "Unit price" },
      { key: "total", label: "Line total" },
    ],
  },
  {
    key: "payments",
    section: "payment",
    label: "Payments",
    fields: [
      { key: "sale", label: "Sale" },
      { key: "method", label: "Method" },
      { key: "amount", label: "Amount" },
      { key: "reference", label: "Reference" },
    ],
  },
  {
    key: "registers",
    section: "register",
    label: "Registers",
    fields: [
      { key: "id", label: "ID" },
      { key: "name", label: "Name" },
      { key: "slug", label: "Slug" },
    ],
  },
  {
    key: "sessions",
    section: "session",
    label: "Register sessions",
    fields: [
      { key: "id", label: "ID" },
      { key: "register", label: "Register" },
      { key: "cashier", label: "Cashier" },
      { key: "opening", label: "Opening cash" },
      { key: "cash_in", label: "Cash in" },
      { key: "cash_out", label: "Cash out" },
      { key: "expected", label: "Expected cash" },
      { key: "closing", label: "Closing cash" },
      { key: "variance", label: "Variance" },
      { key: "status", label: "Status" },
      { key: "open_key", label: "Open key" },
    ],
  },
  {
    key: "cash_movements",
    section: "cash_movement",
    label: "Cash movements",
    fields: [
      { key: "session", label: "Session" },
      { key: "type", label: "Type" },
      { key: "amount", label: "Amount" },
    ],
  },
  {
    key: "returns",
    section: "refund",
    label: "Returns",
    fields: [
      { key: "sale", label: "Sale" },
      { key: "reason", label: "Reason" },
      { key: "amount", label: "Amount" },
      { key: "method", label: "Method" },
      { key: "status", label: "Status" },
    ],
  },
  {
    key: "stock_movements",
    section: "movement",
    label: "Stock movements",
    fields: [
      { key: "product", label: "Product" },
      { key: "type", label: "Type" },
      { key: "quantity", label: "Quantity" },
    ],
  },
];

function is_object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function AppProfileEditor({
  profile,
  collections,
  onChange,
  onValidate,
  validating = false,
  issues = [],
}: {
  profile: Record<string, unknown>;
  collections: CmsCollectionWithFields[];
  onChange: (profile: Record<string, unknown>) => void;
  onValidate: () => void;
  validating?: boolean;
  issues?: ProfileIssueView[];
}) {
  const commerce = is_object(profile.commerce) ? profile.commerce : profile;

  const writeCommerce = (next: Record<string, unknown>) => {
    onChange({ ...profile, commerce: next });
  };

  const setCollection = (sectionKey: string, value: string) => {
    writeCommerce({ ...commerce, [sectionKey]: value });
  };

  const setField = (section: string, field: string, value: string) => {
    const current = is_object(commerce[section]) ? commerce[section] : {};
    writeCommerce({
      ...commerce,
      [section]: { ...current, [field]: value },
    });
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-foreground">Schema mapping</p>
          <p className="text-xs text-muted-foreground">
            Map commerce fields to any collection. Defaults match the POS pack.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onValidate}
          disabled={validating}
        >
          {validating ? "Validating…" : "Validate"}
        </Button>
      </div>

      {issues.length > 0 ? (
        <ul className="grid gap-1 border border-border bg-background p-3 text-xs">
          {issues.slice(0, 8).map((issue) => (
            <li key={`${issue.path}-${issue.message}`} className="text-destructive">
              <span className="font-mono">{issue.path}</span> — {issue.message}
            </li>
          ))}
          {issues.length > 8 ? (
            <li className="text-muted-foreground">
              {issues.length - 8} more issue{issues.length - 8 === 1 ? "" : "s"}.
            </li>
          ) : null}
        </ul>
      ) : null}

      <div className="app-scrollbar max-h-[52vh] overflow-y-auto border border-border">
        {SECTIONS.map((section) => {
          const collectionName = String(commerce[section.key] ?? "");
          const collection = collections.find(
            (entry) => entry.name === collectionName
          );
          const rawValues = commerce[section.section];
          const values = is_object(rawValues) ? rawValues : {};
          return (
            <div
              key={section.key}
              className="grid gap-3 border-b border-border p-3 last:border-b-0"
            >
              <div className="grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                <Label htmlFor={`profile-${section.key}`} className="text-xs">
                  {section.label}
                </Label>
                <Select
                  value={collectionName}
                  onValueChange={(value) => setCollection(section.key, value)}
                >
                  <SelectTrigger id={`profile-${section.key}`} className="h-9">
                    <SelectValue placeholder="Choose a collection" />
                  </SelectTrigger>
                  <SelectContent>
                    {collections.map((entry) => (
                      <SelectItem key={entry.name} value={entry.name}>
                        {entry.label || entry.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {section.fields.map((field) => {
                  const value = String(values[field.key] ?? "");
                  return (
                    <div key={field.key} className="grid gap-1">
                      <Label
                        htmlFor={`profile-${section.key}-${field.key}`}
                        className="text-xs text-muted-foreground"
                      >
                        {field.label}
                      </Label>
                      <Select
                        value={value}
                        disabled={!collection}
                        onValueChange={(next) =>
                          setField(section.section, field.key, next)
                        }
                      >
                        <SelectTrigger
                          id={`profile-${section.key}-${field.key}`}
                          className="h-8"
                        >
                          <SelectValue placeholder="Default" />
                        </SelectTrigger>
                        <SelectContent>
                          {collection?.fields.map((entry) => (
                            <SelectItem key={entry.name} value={entry.name}>
                              {entry.label || entry.name}
                              <span className="ml-2 font-mono text-xs text-muted-foreground">
                                {entry.type}
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
