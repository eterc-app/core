import { EtHttpError } from "@/engine/signals";
import {
  authorize,
  filter_fields,
  row_matches_rule_group,
  rule_group_to_filter,
} from "@/modules/cms/cms-access";
import type {
  CmsAppMenuItem,
  CmsAppPage,
} from "@/modules/cms/cms-apps";
import {
  get_collection,
  get_record,
  list_collections,
  list_records,
} from "@/modules/cms/cms-store";
import type { CmsField, CmsPrincipal } from "@/modules/cms/cms-types";
import { sign_portal_media_record } from "@/modules/portal/portal-media";
import { normalize_table_columns } from "@/modules/app_runtime/table-columns";
import { list_comments } from "@/modules/flows/flow-tasks";
import { get_report, run_report } from "@/modules/reports/report-store";
import { list_print_formats } from "@/modules/reports/print-store";

const PORTAL_FORM_EXCLUDED = new Set([
  "many_to_one",
  "many_to_many",
  "many_to_many_junction",
  "one_to_many",
  "reverse_relation",
  "child_records",
  "child_table",
  "file",
  "image",
  "files",
  "hash",
]);

function query_value(
  query: Record<string, string | string[]>,
  name: string
): string {
  const value = query[name];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function visible_app_menu(
  menu: CmsAppMenuItem[],
  pages: CmsAppPage[],
  principal: CmsPrincipal,
  audience: "staff" | "portal"
): CmsAppMenuItem[] {
  const pageIds = new Set(
    pages.filter((page) => page.audience === audience).map((page) => page.id)
  );
  return menu.filter((item) => {
    if (item.page_id && !pageIds.has(item.page_id)) return false;
    if (item.url && /^\/app\//.test(item.url) && audience === "portal") return false;
    if (principal.role.admin_access) return true;
    return (
      item.roles.length === 0 ||
      item.roles.includes(principal.role.slug) ||
      item.roles.includes(String(principal.role.id))
    );
  });
}

export function app_menu_with_fallback(
  menu: CmsAppMenuItem[],
  pages: CmsAppPage[]
): CmsAppMenuItem[] {
  if (menu.length > 0) return menu;
  return pages.map((entry) => ({
    id: entry.id,
    app_id: entry.app_id,
    parent_id: null,
    label: entry.name,
    icon: null,
    page_id: entry.id,
    url: null,
    sort: entry.sort,
    roles: [],
    visible: true,
  }));
}

export function app_menu_href(
  item: CmsAppMenuItem,
  pages: CmsAppPage[],
  basePath: string
): string {
  const page = pages.find((entry) => entry.id === item.page_id);
  if (item.url) return item.url;
  if (!page) return basePath;
  return `${basePath}/${page.slug}`;
}

export async function load_app_page_data(input: {
  principal: CmsPrincipal;
  pages: CmsAppPage[];
  page: CmsAppPage;
  query: Record<string, string | string[]>;
  audience: "staff" | "portal";
  includeCollections?: boolean;
}): Promise<Record<string, unknown>> {
  const { principal, pages, page, query, audience } = input;
  const portal = audience === "portal";
  if (page.type === "list" && page.collection) {
    const policy = await authorize(principal, page.collection, "read");
    const accessFilter = await rule_group_to_filter(
      policy.filter,
      principal,
      page.collection
    );
    const currentPage = Math.max(1, Number(query_value(query, "p")) || 1);
    const configuredLimit = Number(page.settings.limit);
    const limit = Number.isFinite(configuredLimit)
      ? Math.max(1, Math.min(100, Math.trunc(configuredLimit)))
      : 25;
    const configuredFilter =
      page.settings.filter &&
      typeof page.settings.filter === "object" &&
      !Array.isArray(page.settings.filter)
        ? (page.settings.filter as Record<string, unknown>)
        : undefined;
    const sort =
      typeof page.settings.sort === "string" && page.settings.sort.trim()
        ? page.settings.sort.trim()
        : undefined;
    const direction = page.settings.direction === "asc" ? "asc" : "desc";
    const result = await list_records(page.collection, {
      page: currentPage,
      limit,
      search: query_value(query, "q") || undefined,
      filter: configuredFilter,
      sort,
      direction: sort ? direction : undefined,
      access_filter: accessFilter,
    });
    const collection = await get_collection(page.collection);
    const allowed = new Set(
      policy.fields.includes("*")
        ? collection.fields.map((field) => field.name)
        : [collection.primary_key, ...policy.fields]
    );
    const rawColumns = Array.isArray(page.settings.columns)
      ? page.settings.columns
      : [];
    const columnDefs = normalize_table_columns(
      rawColumns,
      collection.fields.map((field) => ({
        name: field.name,
        label: field.label || field.name,
      }))
    );
    const configuredColumns =
      rawColumns.length > 0
        ? new Set(columnDefs.map((entry) => entry.field))
        : null;
    const fields = collection.fields.filter(
      (field) =>
        allowed.has(field.name) &&
        !field.hidden &&
        (!configuredColumns ||
          configuredColumns.size === 0 ||
          configuredColumns.has(field.name))
    );
    return {
      rows: result.rows.map((row) =>
        portal
          ? sign_portal_media_record(
              filter_fields(policy.fields, row, collection.primary_key),
              principal
            )
          : filter_fields(policy.fields, row, collection.primary_key)
      ),
      fields,
      columns: columnDefs.filter(
        (entry) =>
          entry.visible &&
          allowed.has(entry.field) &&
          !collection.fields.find((field) => field.name === entry.field)?.hidden
      ),
      primary_key: collection.primary_key,
      collection_label: collection.label || collection.name,
      total: result.total,
      current_page: result.page,
      pages: result.pages,
      search: query_value(query, "q"),
      limit: result.limit,
    };
  }

  if (page.type === "detail" && page.collection) {
    const id = query_value(query, "id");
    if (!id) throw new EtHttpError(400, "A record id is required.");
    const policy = await authorize(principal, page.collection, "read");
    const row = await get_record(page.collection, id);
    if (
      !(await row_matches_rule_group(
        row,
        policy.filter,
        principal,
        page.collection
      ))
    ) {
      throw new EtHttpError(403, "This record is outside your access policy.");
    }
    const collection = await get_collection(page.collection);
    const allowed = new Set(
      policy.fields.includes("*")
        ? collection.fields.map((field) => field.name)
        : [collection.primary_key, ...policy.fields]
    );
    return {
      record: portal
        ? sign_portal_media_record(
            filter_fields(policy.fields, row, collection.primary_key),
            principal
          )
        : filter_fields(policy.fields, row, collection.primary_key),
      comments: await list_comments({
        collection: page.collection,
        recordKey: row[collection.primary_key] as string | number,
        audience: portal ? "portal" : "staff",
      }),
      fields: collection.fields.filter(
        (field) => allowed.has(field.name) && !field.hidden
      ),
      print_formats: portal
        ? []
        : (await list_print_formats())
            .filter(
              (format) =>
                format.collection === page.collection && format.status === "active"
            )
            .map((format) => ({ id: format.id, name: format.name, slug: format.slug })),
      primary_key: collection.primary_key,
      collection_label: collection.label || collection.name,
    };
  }

  if (page.type === "dashboard") {
    const collectionName = page.collection || "";
    let total = 0;
    if (collectionName) {
      try {
        const policy = await authorize(principal, collectionName, "read");
        const accessFilter = await rule_group_to_filter(
          policy.filter,
          principal,
          collectionName
        );
        const configuredFilter =
          page.settings.filter &&
          typeof page.settings.filter === "object" &&
          !Array.isArray(page.settings.filter)
            ? (page.settings.filter as Record<string, unknown>)
            : undefined;
        const result = await list_records(collectionName, {
          limit: 1,
          page: 1,
          filter: configuredFilter,
          access_filter: accessFilter,
        });
        total = result.total;
      } catch {
        total = 0;
      }
    }
    const reportIds = Array.isArray(page.settings.report_ids)
      ? page.settings.report_ids.filter(
          (entry): entry is string => typeof entry === "string"
        )
      : typeof page.settings.report_id === "string"
        ? [page.settings.report_id]
        : [];
    const reports = [];
    for (const id of reportIds) {
      try {
        const report = await get_report(id);
        reports.push(await run_report({ report, principal }));
      } catch {
        /* skip reports the viewer cannot run */
      }
    }
    return {
      total,
      collection_label: collectionName,
      page_count: pages.length,
      reports,
    };
  }

  if (page.type === "form") {
    if (!page.collection) {
      throw new EtHttpError(400, "This form page has no collection.");
    }
    const id = query_value(query, "id");
    const mode = id ? "update" : "create";
    let policy = await authorize(principal, page.collection, mode);
    if (id && mode === "update" && !(await can_read(principal, page.collection))) {
      throw new EtHttpError(403, "You cannot read this record.");
    }
    let record: Record<string, unknown> = {};
    if (id) {
      const collection = await get_collection(page.collection);
      const loaded = await get_record(page.collection, id);
      if (
        !(await row_matches_rule_group(
          loaded,
          policy.filter,
          principal,
          page.collection
        ))
      ) {
        throw new EtHttpError(
          403,
          "This record is outside your access policy."
        );
      }
      record = filter_fields(policy.fields, loaded, collection.primary_key);
    }
    const collection = await get_collection(page.collection);
    if (portal) {
      const readPolicy = await authorize(principal, page.collection, "read");
      policy = {
        ...policy,
        fields: policy.fields.includes("*")
          ? readPolicy.fields.includes("*")
            ? ["*"]
            : readPolicy.fields
          : policy.fields.filter((field) => readPolicy.fields.includes(field)),
      };
    }
    const allowed = new Set(
      policy.fields.includes("*")
        ? collection.fields.map((field) => field.name)
        : [collection.primary_key, ...policy.fields]
    );
    let fields = collection.fields.filter(
      (field) => allowed.has(field.name) && !field.hidden
    );
    if (portal) {
      fields = fields.filter(
        (field) =>
          !field.readonly &&
          !PORTAL_FORM_EXCLUDED.has(field.interface) &&
          !PORTAL_FORM_EXCLUDED.has(field.type)
      );
    }
    const listPage = pages.find(
      (entry) => entry.type === "list" && entry.collection === page.collection
    );
    const detailPage = pages.find(
      (entry) => entry.type === "detail" && entry.collection === page.collection
    );
    return {
      mode,
      record,
      fields,
      primary_key: collection.primary_key,
      collection_label: collection.label || collection.name,
      collections: input.includeCollections === false
        ? []
        : await list_collections({ include_hidden: false }),
      list_page_slug: listPage?.slug ?? pages[0]?.slug ?? "",
      detail_page_slug: detailPage?.slug ?? "",
    };
  }

  if (page.type === "custom") {
    return { message: "Custom pages must be registered in project code." };
  }

  if (page.type === "canvas") {
    return {};
  }

  return {};
}

export async function load_public_page_data(input: {
  page: CmsAppPage;
  query: Record<string, string | string[]>;
  publicFields: string[];
  pages: CmsAppPage[];
}): Promise<Record<string, unknown>> {
  const { page, query, publicFields, pages } = input;
  const allowed = publicFields.filter((entry) => entry.trim().length > 0);
  if (page.type === "form") {
    throw new EtHttpError(400, "Form pages cannot be shared publicly.");
  }
  if (page.type === "custom") {
    return { message: "This page cannot be shared publicly." };
  }
  if (page.type === "canvas") {
    // Canvas pages are composed entirely from widgets and never expose a
    // collection record through the public share runtime.
    return {};
  }
  if (!page.collection) return {};

  const collection = await get_collection(page.collection);
  const primaryKey = collection.primary_key;
  const fieldAllowed = (name: string) =>
    name === primaryKey || allowed.includes(name);
  const pick = (row: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(row).filter(([key]) => fieldAllowed(key))
    );
  const fields = collection.fields.filter(
    (field) => !field.hidden && fieldAllowed(field.name)
  );
  const columnDefs = normalize_table_columns(
    Array.isArray(page.settings.columns) ? page.settings.columns : [],
    collection.fields.map((field) => ({
      name: field.name,
      label: field.label || field.name,
    }))
  ).filter((entry) => fieldAllowed(entry.field));

  if (page.type === "list") {
    const currentPage = Math.max(1, Number(query_value(query, "p")) || 1);
    const limit = 25;
    const result = await list_records(page.collection, {
      page: currentPage,
      limit,
      search: query_value(query, "q") || undefined,
      sort:
        typeof page.settings.sort === "string" && page.settings.sort.trim()
          ? page.settings.sort.trim()
          : undefined,
      direction: page.settings.direction === "asc" ? "asc" : "desc",
    });
    return {
      rows: result.rows.map(pick),
      fields,
      columns: columnDefs.filter((entry) => entry.visible),
      primary_key: primaryKey,
      collection_label: collection.label || collection.name,
      total: result.total,
      current_page: result.page,
      pages: result.pages,
      limit: result.limit,
      search: query_value(query, "q"),
    };
  }

  if (page.type === "detail") {
    const id = query_value(query, "id");
    const record = id ? await get_record(page.collection, id) : {};
    return {
      record: pick(record),
      fields,
      primary_key: primaryKey,
      collection_label: collection.label || collection.name,
    };
  }

  if (page.type === "dashboard") {
    const result = await list_records(page.collection, { page: 1, limit: 1 });
    return {
      total: result.total,
      collection_label: collection.label || collection.name,
      page_count: pages.length,
    };
  }

  return {};
}

async function can_read(
  principal: CmsPrincipal,
  collection: string
): Promise<boolean> {
  try {
    await authorize(principal, collection, "read");
    return true;
  } catch {
    return false;
  }
}

export function portal_readonly_fields(fields: CmsField[]): CmsField[] {
  return fields.map((field) => ({ ...field, readonly: true }));
}
