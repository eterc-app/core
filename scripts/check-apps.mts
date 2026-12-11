/**
 * Validate every shipped app pack without creating a database.
 *
 * Checks:
 *  - app settings (currency, locale, timezone, country)
 *  - managed collection capability ids are registered
 *  - page capability declarations are registered
 *  - commerce profile collection/field mappings exist in the manifest
 *
 * Installed app profiles are validated from the builder with `app_profile_validate`.
 */
import assert from "node:assert/strict";
import { TEMPLATE_MANIFESTS } from "../src/modules/templates/manifests";
import type { TemplateManifest } from "../src/modules/templates/installer";
import { validate_app_settings } from "../src/modules/app_runtime/app-settings";
import { merge_commerce_sources } from "../src/modules/app_runtime/commerce/profile";
import { listCapabilities } from "../src/modules/app_runtime/capabilities";

const VALUE_KEYS = new Set([
  "sale_value",
  "return_value",
  "open_value",
  "closed_value",
  "in_value",
  "out_value",
  "completed_value",
]);

const SECTION_COLLECTIONS: Record<string, string> = {
  product: "products",
  sale: "sales",
  line: "lines",
  payment: "payments",
  movement: "stock_movements",
  register: "registers",
  session: "sessions",
  cash_movement: "cash_movements",
  refund: "returns",
};

const failures: string[] = [];
const capabilityIds = new Set(listCapabilities().map((entry) => entry.id));

function fail(manifest: TemplateManifest, message: string) {
  failures.push(`${manifest.id}: ${message}`);
}

function collection_fields(manifest: TemplateManifest): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const collection of manifest.collections) {
    map.set(
      collection.name,
      new Set((collection.fields ?? []).map((field) => field.name))
    );
  }
  return map;
}

for (const manifest of TEMPLATE_MANIFESTS) {
  const fields = collection_fields(manifest);

  for (const capability of manifest.requires ?? []) {
    if (!capabilityIds.has(capability)) {
      fail(manifest, `requires unknown capability '${capability}'.`);
    }
  }
  for (const collection of manifest.managed_collections ?? []) {
    if (!fields.has(collection)) {
      fail(manifest, `managed collection '${collection}' is missing from the pack.`);
    }
  }

  for (const collection of manifest.collections) {
    if (!collection.settings?.managed) continue;
    for (const capability of collection.settings.managed_by ?? []) {
      if (!capabilityIds.has(capability)) {
        fail(
          manifest,
          `collection '${collection.name}' is managed by unknown capability '${capability}'.`
        );
      }
    }
  }

  for (const app of manifest.apps ?? []) {
    const settingsCheck = validate_app_settings(app.settings ?? {});
    for (const issue of settingsCheck.issues) {
      fail(manifest, `app '${app.name}' settings.${issue.path}: ${issue.message}`);
    }

    const profile = merge_commerce_sources(app.settings?.profile);
    for (const [section, collectionKey] of Object.entries(SECTION_COLLECTIONS)) {
      const collectionName = String(profile[collectionKey] ?? "");
      if (collectionName && !fields.has(collectionName)) {
        fail(
          manifest,
          `app '${app.name}' profile.${collectionKey} points at missing collection '${collectionName}'.`
        );
        continue;
      }
      const sectionProfile = profile[section];
      if (!sectionProfile || typeof sectionProfile !== "object" || Array.isArray(sectionProfile)) {
        continue;
      }
      for (const [key, value] of Object.entries(sectionProfile)) {
        if (VALUE_KEYS.has(key)) continue;
        if (typeof value !== "string" || !value.trim()) continue;
        const field = value.trim();
        if (!collectionName) continue;
        if (!fields.get(collectionName)?.has(field)) {
          fail(
            manifest,
            `app '${app.name}' profile.${section}.${key} field '${field}' is missing from '${collectionName}'.`
          );
        }
      }
    }

    for (const page of app.pages) {
      const declared = page.settings?.capabilities;
      if (!Array.isArray(declared)) continue;
      for (const entry of declared) {
        const id =
          typeof entry === "string"
            ? entry
            : entry && typeof entry === "object" && typeof (entry as { id?: unknown }).id === "string"
              ? (entry as { id: string }).id
              : "";
        if (id && !capabilityIds.has(id)) {
          fail(
            manifest,
            `page '${page.name}' declares unknown capability '${id}'.`
          );
        }
      }
    }
  }
}

assert.deepEqual(failures, [], failures.join("\n"));
console.log(`app pack checks passed (${TEMPLATE_MANIFESTS.length} packs, ${capabilityIds.size} capabilities)`);
