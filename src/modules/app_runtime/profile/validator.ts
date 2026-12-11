import { EtHttpError } from "@/engine/signals";
import { get_collection } from "@/modules/cms/cms-store";
import type { CmsFieldType } from "@/modules/cms/cms-types";
import {
  merge_commerce_sources,
  resolve_commerce_profile,
  type CommerceProfile,
} from "../commerce/profile";

export interface ProfileIssue {
  path: string;
  message: string;
  collection?: string;
  field?: string;
}

export interface ProfileValidationResult {
  valid: boolean;
  issues: ProfileIssue[];
  profile: CommerceProfile;
}

type Expected = "number" | "text" | "date" | "relation" | "any";

interface FieldMapping {
  key: string;
  label: string;
  expected: Expected;
  /** Missing fields are allowed for older installations that predate the field. */
  optional?: boolean;
}

interface SectionMapping {
  section: "product" | "sale" | "line" | "payment" | "movement" | "register" | "session" | "cash_movement" | "refund";
  collection: keyof Pick<
    CommerceProfile,
    | "products"
    | "sales"
    | "lines"
    | "payments"
    | "stock_movements"
    | "registers"
    | "sessions"
    | "cash_movements"
    | "returns"
  >;
  label: string;
  fields: FieldMapping[];
}

const SECTIONS: SectionMapping[] = [
  {
    section: "product",
    collection: "products",
    label: "Product",
    fields: [
      { key: "id", label: "ID", expected: "any" },
      { key: "name", label: "Name", expected: "text" },
      { key: "price", label: "Price", expected: "number" },
      { key: "tax", label: "Tax rate", expected: "number" },
      { key: "stock", label: "Stock", expected: "number" },
      { key: "active", label: "Active", expected: "any" },
      { key: "image", label: "Image", expected: "any" },
      { key: "category", label: "Category", expected: "relation" },
      { key: "store", label: "Store", expected: "relation", optional: true },
      { key: "sku", label: "SKU", expected: "text" },
      { key: "barcode", label: "Barcode", expected: "text" },
    ],
  },
  {
    section: "sale",
    collection: "sales",
    label: "Sale",
    fields: [
      { key: "id", label: "ID", expected: "any" },
      { key: "number", label: "Number", expected: "text" },
      { key: "customer", label: "Customer", expected: "text" },
      { key: "subtotal", label: "Subtotal", expected: "number" },
      { key: "discount", label: "Discount", expected: "number" },
      { key: "tax", label: "Tax", expected: "number" },
      { key: "total", label: "Total", expected: "number" },
      { key: "paid", label: "Paid", expected: "number" },
      { key: "status", label: "Status", expected: "text" },
      { key: "cashier", label: "Cashier", expected: "text" },
      { key: "idempotency", label: "Idempotency key", expected: "text" },
      { key: "session", label: "Session", expected: "relation" },
      { key: "register", label: "Register", expected: "relation" },
      { key: "store", label: "Store", expected: "relation", optional: true },
      { key: "created", label: "Created", expected: "date" },
    ],
  },
  {
    section: "line",
    collection: "lines",
    label: "Sale line",
    fields: [
      { key: "sale", label: "Sale", expected: "relation" },
      { key: "product", label: "Product", expected: "relation" },
      { key: "name", label: "Name", expected: "text" },
      { key: "sku", label: "SKU", expected: "text", optional: true },
      { key: "quantity", label: "Quantity", expected: "number" },
      { key: "price", label: "Unit price", expected: "number" },
      { key: "discount", label: "Discount", expected: "number", optional: true },
      { key: "tax_rate", label: "Tax rate", expected: "number", optional: true },
      {
        key: "tax_amount",
        label: "Tax amount",
        expected: "number",
        optional: true,
      },
      { key: "total", label: "Line total", expected: "number" },
    ],
  },
  {
    section: "payment",
    collection: "payments",
    label: "Payment",
    fields: [
      { key: "sale", label: "Sale", expected: "relation" },
      { key: "method", label: "Method", expected: "text" },
      { key: "amount", label: "Amount", expected: "number" },
      { key: "reference", label: "Reference", expected: "text" },
    ],
  },
  {
    section: "movement",
    collection: "stock_movements",
    label: "Stock movement",
    fields: [
      { key: "product", label: "Product", expected: "relation" },
      { key: "type", label: "Type", expected: "text" },
      { key: "quantity", label: "Quantity", expected: "number" },
      { key: "reference", label: "Reference", expected: "text" },
      { key: "notes", label: "Notes", expected: "text" },
    ],
  },
  {
    section: "register",
    collection: "registers",
    label: "Register",
    fields: [
      { key: "id", label: "ID", expected: "any" },
      { key: "name", label: "Name", expected: "text" },
      { key: "slug", label: "Slug", expected: "text" },
      { key: "location", label: "Location", expected: "text" },
      { key: "active", label: "Active", expected: "any" },
      { key: "store", label: "Store", expected: "relation", optional: true },
    ],
  },
  {
    section: "session",
    collection: "sessions",
    label: "Register session",
    fields: [
      { key: "id", label: "ID", expected: "any" },
      { key: "register", label: "Register", expected: "relation" },
      { key: "cashier", label: "Cashier", expected: "text" },
      { key: "opening", label: "Opening cash", expected: "number" },
      { key: "cash_in", label: "Cash in", expected: "number" },
      { key: "cash_out", label: "Cash out", expected: "number" },
      { key: "expected", label: "Expected cash", expected: "number" },
      { key: "closing", label: "Closing cash", expected: "number" },
      { key: "variance", label: "Variance", expected: "number" },
      { key: "status", label: "Status", expected: "text" },
      { key: "opened", label: "Opened", expected: "date" },
      { key: "closed", label: "Closed", expected: "date" },
      { key: "open_key", label: "Open key", expected: "text", optional: true },
    ],
  },
  {
    section: "cash_movement",
    collection: "cash_movements",
    label: "Cash movement",
    fields: [
      { key: "session", label: "Session", expected: "relation" },
      { key: "type", label: "Type", expected: "text" },
      { key: "amount", label: "Amount", expected: "number" },
      { key: "reason", label: "Reason", expected: "text" },
    ],
  },
  {
    section: "refund",
    collection: "returns",
    label: "Return",
    fields: [
      { key: "sale", label: "Sale", expected: "relation" },
      { key: "reason", label: "Reason", expected: "text" },
      { key: "amount", label: "Amount", expected: "number" },
      { key: "method", label: "Method", expected: "text" },
      { key: "status", label: "Status", expected: "text" },
    ],
  },
];

const NUMERIC_TYPES = new Set<CmsFieldType>(["integer", "decimal"]);
const TEXT_TYPES = new Set<CmsFieldType>(["string", "text", "select"]);
const DATE_TYPES = new Set<CmsFieldType>(["datetime", "string"]);
const RELATION_TYPES = new Set<CmsFieldType>(["relation", "string", "integer"]);

function compatible(expected: Expected, type: CmsFieldType): boolean {
  if (expected === "any" || type === "alias") return true;
  if (expected === "number") return NUMERIC_TYPES.has(type);
  if (expected === "text") return TEXT_TYPES.has(type);
  if (expected === "date") return DATE_TYPES.has(type);
  return RELATION_TYPES.has(type);
}

function expected_label(expected: Expected): string {
  if (expected === "number") return "a number field";
  if (expected === "text") return "a text field";
  if (expected === "date") return "a date field";
  if (expected === "relation") return "a relation or ID field";
  return "any field";
}

const cache = new Map<
  string,
  { at: number; result: ProfileValidationResult }
>();
const CACHE_TTL_MS = 30_000;

export async function validate_commerce_profile(
  profileValue: unknown,
  options: { fresh?: boolean } = {}
): Promise<ProfileValidationResult> {
  const resolved = resolve_commerce_profile(profileValue);
  const key = JSON.stringify({
    collections: [
      resolved.products,
      resolved.sales,
      resolved.lines,
      resolved.payments,
      resolved.stock_movements,
      resolved.registers,
      resolved.sessions,
      resolved.cash_movements,
      resolved.returns,
    ],
    fields: resolved,
  });
  const now = Date.now();
  if (!options.fresh) {
    const hit = cache.get(key);
    if (hit && now - hit.at < CACHE_TTL_MS) return hit.result;
  }

  const issues: ProfileIssue[] = [];
  const collectionCache = new Map<
    string,
    Awaited<ReturnType<typeof get_collection>> | null
  >();

  for (const section of SECTIONS) {
    const collectionName = String(
      resolved[section.collection] ?? ""
    ).trim();
    if (!collectionName) {
      issues.push({
        path: section.collection,
        message: `${section.label} collection is empty.`,
      });
      continue;
    }
    let collection = collectionCache.get(collectionName) ?? null;
    if (!collectionCache.has(collectionName)) {
      try {
        collection = await get_collection(collectionName);
      } catch {
        collection = null;
      }
      collectionCache.set(collectionName, collection);
    }
    if (!collection) {
      issues.push({
        path: section.collection,
        message: `${section.label} collection '${collectionName}' was not found.`,
        collection: collectionName,
      });
      continue;
    }
    const fields = new Map(
      collection.fields.map((field) => [field.name, field])
    );
    const sectionProfile = resolved[section.section] as unknown as Record<
      string,
      unknown
    >;
    for (const mapping of section.fields) {
      const fieldName = String(sectionProfile?.[mapping.key] ?? "").trim();
      const path = `${section.section}.${mapping.key}`;
      if (!fieldName) {
        issues.push({
          path,
          message: `${section.label} ${mapping.label} field is empty.`,
          collection: collectionName,
        });
        continue;
      }
      const field = fields.get(fieldName);
      if (!field) {
        if (mapping.optional) continue;
        issues.push({
          path,
          message: `${section.label} ${mapping.label} field '${fieldName}' was not found in '${collectionName}'.`,
          collection: collectionName,
          field: fieldName,
        });
        continue;
      }
      if (!compatible(mapping.expected, field.type)) {
        issues.push({
          path,
          message: `${section.label} ${mapping.label} field '${fieldName}' is ${field.type}; expected ${expected_label(mapping.expected)}.`,
          collection: collectionName,
          field: fieldName,
        });
      }
    }
  }

  const result: ProfileValidationResult = {
    valid: issues.length === 0,
    issues,
    profile: resolved,
  };
  cache.set(key, { at: now, result });
  return result;
}

/** Runtime gate used by commerce capabilities before they write. */
export async function assert_valid_commerce_profile(
  profile: unknown
): Promise<void> {
  const result = await validate_commerce_profile(profile);
  if (result.valid) return;
  const first = result.issues[0];
  throw new EtHttpError(
    422,
    `Profile mapping is invalid: ${first.path} — ${first.message}`,
    "VALIDATION"
  );
}

/** The merged object without defaults, for builder previews and diagnostics. */
export function profile_sources(profile: unknown): Record<string, unknown> {
  return merge_commerce_sources(profile);
}
