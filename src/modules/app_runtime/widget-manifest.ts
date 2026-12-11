export const APP_WIDGET_TYPES = [
  "heading",
  "text",
  "metric",
  "query_metric",
  "query_table",
  "query_record",
  "card",
  "columns",
  "container",
  "grid",
  "report",
  "spacer",
  "html",
  "button",
  "divider",
  "input",
  "select",
  "number_input",
  "collection_grid",
  "cart",
  "totals",
  "checkout",
  "register",
  "refund",
  "print",
  "overlay",
  "state_text",
  "ai_chat",
  "data_table",
  "chart",
  "stat_group",
  "record_header",
  "search",
  "filter_bar",
  "image",
  "html_embed",
  "form",
  "kanban",
  "calendar",
  "timeline",
  "relation_list",
  "activity_feed",
  "file_upload",
  "signature",
  "map",
  "qrcode",
  "approval",
  "comment_thread",
  "task_list",
] as const;

export type AppWidgetType = (typeof APP_WIDGET_TYPES)[number];

export type WidgetPropKind =
  | "text"
  | "textarea"
  | "number"
  | "boolean"
  | "select"
  | "json";

export type WidgetEventType =
  | "page"
  | "url"
  | "toast"
  | "query"
  | "set_state"
  | "overlay"
  | "close_overlay"
  | "capability"
  | "action";

export interface WidgetEventAction {
  type: WidgetEventType;
  page?: string;
  url?: string;
  message?: string;
  query?: string;
  key?: string;
  value?: string;
  target?: string;
  capability?: string;
  input?: Record<string, unknown>;
  action_id?: string;
  flow_id?: string;
  collection?: string;
  record_key?: string;
}

export type WidgetVisibilityOperator =
  | "eq"
  | "neq"
  | "contains"
  | "empty"
  | "not_empty";

export interface WidgetVisibilityCondition {
  key: string;
  operator: WidgetVisibilityOperator;
  value?: string;
}

export type WidgetWidth = "full" | "half" | "third" | "two_thirds";

export interface WidgetBreakpointLayout {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

export interface WidgetLayout {
  width?: WidgetWidth;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  breakpoints?: {
    md?: WidgetBreakpointLayout;
    sm?: WidgetBreakpointLayout;
  };
}

export const WIDGET_WIDTH_OPTIONS: Array<{
  value: WidgetWidth;
  label: string;
}> = [
  { value: "full", label: "Full" },
  { value: "two_thirds", label: "Two thirds" },
  { value: "half", label: "Half" },
  { value: "third", label: "Third" },
];

export interface WidgetPropOption {
  value: string;
  label: string;
}

export interface WidgetPropDefinition {
  key: string;
  label: string;
  kind: WidgetPropKind;
  defaultValue?: unknown;
  options?: WidgetPropOption[];
  /** Populate options from the current app's queries or reports. */
  source?: "queries" | "reports" | "collections";
}

export interface AppWidgetDefinition {
  type: AppWidgetType;
  label: string;
  category?: string;
  props: WidgetPropDefinition[];
  capabilities?: string[];
  bindings?: string[];
  events?: WidgetEventType[];
  profileFields?: string[];
}

export const APP_WIDGET_DEFINITIONS: AppWidgetDefinition[] = [
  {
    type: "heading",
    label: "Heading",
    props: [
      { key: "text", label: "Text", kind: "text", defaultValue: "Heading" },
      { key: "level", label: "Level", kind: "number", defaultValue: 2 },
    ],
  },
  {
    type: "text",
    label: "Text",
    props: [
      {
        key: "text",
        label: "Text",
        kind: "textarea",
        defaultValue: "Text paragraph",
      },
    ],
  },
  {
    type: "metric",
    label: "Metric",
    props: [
      { key: "label", label: "Label", kind: "text", defaultValue: "Metric" },
      { key: "value", label: "Value", kind: "text", defaultValue: "0" },
    ],
  },
  {
    type: "query_metric",
    label: "Query metric",
    props: [
      { key: "label", label: "Label", kind: "text", defaultValue: "Query" },
      { key: "query", label: "Query", kind: "select", source: "queries" },
    ],
  },
  {
    type: "query_table",
    label: "Query table",
    props: [
      { key: "query", label: "Query", kind: "select", source: "queries" },
      { key: "columns", label: "Columns", kind: "json", defaultValue: [] },
    ],
  },
  {
    type: "query_record",
    label: "Query record",
    props: [
      { key: "query", label: "Query", kind: "select", source: "queries" },
      { key: "columns", label: "Columns", kind: "json", defaultValue: [] },
    ],
  },
  {
    type: "card",
    label: "Card",
    props: [
      { key: "title", label: "Title", kind: "text", defaultValue: "Card" },
      { key: "text", label: "Text", kind: "textarea", defaultValue: "" },
      { key: "href", label: "Link", kind: "text", defaultValue: "" },
    ],
  },
  {
    type: "columns",
    label: "Columns",
    props: [
      {
        key: "items",
        label: "Items",
        kind: "json",
        defaultValue: [
          { title: "Column one", text: "First column" },
          { title: "Column two", text: "Second column" },
        ],
      },
    ],
  },
  {
    type: "container",
    label: "Container",
    props: [
      { key: "widgets", label: "Widgets", kind: "json", defaultValue: [] },
      { key: "padding", label: "Padding", kind: "number", defaultValue: 0 },
      { key: "gap", label: "Gap", kind: "number", defaultValue: 24 },
    ],
  },
  {
    type: "grid",
    label: "Grid",
    props: [
      { key: "columns", label: "Columns", kind: "number", defaultValue: 2 },
      { key: "widgets", label: "Widgets", kind: "json", defaultValue: [] },
    ],
  },
  {
    type: "report",
    label: "Report",
    props: [
      { key: "report_id", label: "Report", kind: "select", source: "reports" },
    ],
  },
  {
    type: "spacer",
    label: "Spacer",
    props: [{ key: "height", label: "Height", kind: "number", defaultValue: 24 }],
  },
  {
    type: "html",
    label: "HTML",
    props: [
      { key: "html", label: "HTML", kind: "textarea", defaultValue: "<p>HTML</p>" },
    ],
  },
  {
    type: "button",
    label: "Button",
    props: [
      { key: "label", label: "Label", kind: "text", defaultValue: "Open" },
      { key: "href", label: "Link", kind: "text", defaultValue: "" },
    ],
  },
  {
    type: "divider",
    label: "Divider",
    props: [],
  },
  {
    type: "input",
    label: "Input",
    props: [
      { key: "label", label: "Label", kind: "text", defaultValue: "Input" },
      { key: "name", label: "Name", kind: "text", defaultValue: "input" },
      { key: "value", label: "Default value", kind: "text", defaultValue: "" },
    ],
  },
  {
    type: "select",
    label: "Select",
    props: [
      { key: "label", label: "Label", kind: "text", defaultValue: "Select" },
      { key: "name", label: "Name", kind: "text", defaultValue: "select" },
      { key: "value", label: "Default value", kind: "text", defaultValue: "" },
      {
        key: "options",
        label: "Options",
        kind: "json",
        defaultValue: [
          { label: "One", value: "one" },
          { label: "Two", value: "two" },
        ],
      },
    ],
  },
  {
    type: "number_input",
    label: "Number input",
    props: [
      { key: "label", label: "Label", kind: "text", defaultValue: "Amount" },
      { key: "name", label: "State key", kind: "text", defaultValue: "amount" },
      { key: "value", label: "Default value", kind: "text", defaultValue: "0" },
      { key: "min", label: "Minimum", kind: "number", defaultValue: 0 },
      { key: "step", label: "Step", kind: "text", defaultValue: "0.01" },
      { key: "currency", label: "Currency", kind: "text", defaultValue: "" },
    ],
  },
  {
    type: "collection_grid",
    label: "Collection grid",
    props: [
      { key: "collection", label: "Collection", kind: "text", defaultValue: "pos_products", source: "collections" },
      { key: "title", label: "Title", kind: "text", defaultValue: "Products" },
      { key: "search_placeholder", label: "Search placeholder", kind: "text", defaultValue: "Search…" },
      { key: "limit", label: "Limit", kind: "number", defaultValue: 60 },
      { key: "columns", label: "Columns", kind: "number", defaultValue: 3 },
      { key: "action", label: "Action", kind: "select", defaultValue: "add_to_cart", options: [
        { value: "add_to_cart", label: "Add to cart" },
        { value: "none", label: "None" },
      ] },
      { key: "filter", label: "Filter", kind: "json", defaultValue: {} },
      { key: "id_field", label: "ID field", kind: "text", defaultValue: "id" },
      { key: "title_field", label: "Title field", kind: "text", defaultValue: "name" },
      { key: "subtitle_field", label: "Subtitle field", kind: "text", defaultValue: "sku" },
      { key: "price_field", label: "Price field", kind: "text", defaultValue: "price" },
      { key: "image_field", label: "Image field", kind: "text", defaultValue: "image" },
      { key: "stock_field", label: "Stock field", kind: "text", defaultValue: "stock" },
      { key: "tax_field", label: "Tax field", kind: "text", defaultValue: "tax_rate" },
      { key: "currency", label: "Currency", kind: "text", defaultValue: "" },
      { key: "empty_text", label: "Empty text", kind: "text", defaultValue: "No records found." },
      { key: "appearance", label: "Appearance", kind: "select", defaultValue: "card", options: [
        { value: "card", label: "Cards" },
        { value: "row", label: "Rows" },
      ] },
      { key: "scan_enter", label: "Add single match on Enter", kind: "boolean", defaultValue: false },
    ],
  },
  {
    type: "cart",
    label: "Cart",
    props: [
      { key: "title", label: "Title", kind: "text", defaultValue: "Cart" },
      { key: "currency", label: "Currency", kind: "text", defaultValue: "" },
      { key: "empty_text", label: "Empty text", kind: "text", defaultValue: "Add products to start a sale." },
      { key: "show_tax", label: "Show tax", kind: "boolean", defaultValue: true },
      {
        key: "orientation",
        label: "Orientation",
        kind: "text",
        defaultValue: "column",
      },
    ],
  },
  {
    type: "totals",
    label: "Totals",
    props: [
      { key: "currency", label: "Currency", kind: "text", defaultValue: "" },
      { key: "discount_key", label: "Discount state key", kind: "text", defaultValue: "discount" },
      { key: "paid_key", label: "Paid state key", kind: "text", defaultValue: "paid" },
      { key: "show_tax", label: "Show tax", kind: "boolean", defaultValue: true },
      { key: "show_paid", label: "Show paid", kind: "boolean", defaultValue: true },
      { key: "show_change", label: "Show change", kind: "boolean", defaultValue: true },
      { key: "details", label: "Details disclosure", kind: "select", defaultValue: "none", options: [
        { value: "none", label: "Hidden" },
        { value: "collapsed", label: "Collapsed" },
        { value: "inline", label: "Open" },
      ] },
      { key: "details_label", label: "Details label", kind: "text", defaultValue: "Details" },
    ],
  },
  {
    type: "checkout",
    label: "Checkout",
    category: "Commerce",
    capabilities: ["commerce.checkout"],
    bindings: ["state.session_id", "state.register_id", "state.store_id"],
    events: [],
    profileFields: ["products", "product", "sales", "sale", "lines", "line", "payments", "payment"],
    props: [
      { key: "title", label: "Title", kind: "text", defaultValue: "Payment" },
      { key: "button_label", label: "Button label", kind: "text", defaultValue: "Charge" },
      { key: "config", label: "Commerce config", kind: "json", defaultValue: {} },
      { key: "payment_methods", label: "Payment methods", kind: "json", defaultValue: [
        { value: "cash", label: "Cash" },
        { value: "card", label: "Card" },
        { value: "mobile", label: "Mobile" },
      ] },
      { key: "collect_customer", label: "Collect customer", kind: "boolean", defaultValue: true },
      { key: "collect_paid", label: "Collect amount paid", kind: "boolean", defaultValue: true },
      { key: "print_format", label: "Receipt format slug", kind: "text", defaultValue: "" },
      { key: "print_collection", label: "Receipt collection", kind: "text", defaultValue: "pos_sales", source: "collections" },
      { key: "success_message", label: "Success message", kind: "text", defaultValue: "Sale completed." },
      { key: "fill", label: "Fill canvas row", kind: "boolean", defaultValue: false },
    ],
  },
  {
    type: "register",
    label: "Register panel",
    props: [
      { key: "title", label: "Title", kind: "text", defaultValue: "Register" },
      { key: "config", label: "Commerce config", kind: "json", defaultValue: {} },
      { key: "terminal_page", label: "Terminal page slug", kind: "text", defaultValue: "" },
      { key: "appearance", label: "Appearance", kind: "select", defaultValue: "select", options: [
        { value: "select", label: "Select" },
        { value: "rows", label: "Rows" },
      ] },
      { key: "metrics", label: "Metrics", kind: "select", defaultValue: "list", options: [
        { value: "list", label: "List" },
        { value: "tiles", label: "Tiles" },
      ] },
    ],
  },
  {
    type: "refund",
    label: "Refund",
    props: [
      { key: "title", label: "Title", kind: "text", defaultValue: "Refund sale" },
      { key: "config", label: "Commerce config", kind: "json", defaultValue: {} },
      { key: "sale_id", label: "Sale ID", kind: "text", defaultValue: "{{ params.id }}" },
      { key: "success_message", label: "Success message", kind: "text", defaultValue: "Sale refunded." },
    ],
  },
  {
    type: "print",
    label: "Print button",
    props: [
      { key: "label", label: "Label", kind: "text", defaultValue: "Print" },
      { key: "format", label: "Print format slug", kind: "text", defaultValue: "" },
      { key: "collection", label: "Collection", kind: "text", defaultValue: "pos_sales", source: "collections" },
      { key: "record_id", label: "Record ID", kind: "text", defaultValue: "{{ state.last_sale_id }}" },
    ],
  },
  {
    type: "overlay",
    label: "Overlay",
    props: [
      { key: "title", label: "Title", kind: "text", defaultValue: "Overlay" },
      { key: "trigger", label: "Trigger label", kind: "text", defaultValue: "" },
      {
        key: "placement",
        label: "Trigger placement",
        kind: "text",
        defaultValue: "inline",
      },
      { key: "icon", label: "Trigger icon", kind: "text", defaultValue: "" },
      { key: "widgets", label: "Widgets", kind: "json", defaultValue: [] },
    ],
  },
  {
    type: "state_text",
    label: "State text",
    props: [
      {
        key: "text",
        label: "Text",
        kind: "textarea",
        defaultValue: "{{ state.value }}",
      },
    ],
  },
  {
    type: "ai_chat",
    label: "AI chat",
    category: "AI",
    capabilities: ["ai.thread.create", "ai.chat.send"],
    bindings: ["params.id", "record.id"],
    events: [],
    profileFields: [],
    props: [
      { key: "title", label: "Title", kind: "text", defaultValue: "Chat" },
      {
        key: "thread_id",
        label: "Thread ID",
        kind: "text",
        defaultValue: "{{ params.id }}",
      },
      {
        key: "agent_id",
        label: "Agent ID",
        kind: "text",
        defaultValue: "",
      },
      {
        key: "messages_collection",
        label: "Messages collection",
        kind: "text",
        defaultValue: "ai_messages",
      },
    ],
  },
  {
    type: "data_table",
    label: "Data table",
    category: "Data",
    props: [
      { key: "query", label: "Query", kind: "text", defaultValue: "" },
      { key: "columns", label: "Columns", kind: "json", defaultValue: [] },
      { key: "page_size", label: "Page size", kind: "number", defaultValue: 25 },
    ],
  },
  {
    type: "chart",
    label: "Chart",
    category: "Data",
    props: [
      { key: "report_id", label: "Report", kind: "text", defaultValue: "" },
    ],
  },
  {
    type: "stat_group",
    label: "Stat group",
    category: "Data",
    props: [
      { key: "items", label: "Items", kind: "json", defaultValue: [] },
    ],
  },
  {
    type: "record_header",
    label: "Record header",
    category: "Data",
    props: [
      { key: "title", label: "Title", kind: "text", defaultValue: "{{ record.name }}" },
      { key: "subtitle", label: "Subtitle", kind: "text", defaultValue: "" },
      { key: "image", label: "Image field", kind: "text", defaultValue: "" },
    ],
  },
  {
    type: "search",
    label: "Search",
    category: "Input",
    props: [
      { key: "placeholder", label: "Placeholder", kind: "text", defaultValue: "Search" },
      { key: "state_key", label: "State key", kind: "text", defaultValue: "search" },
    ],
  },
  {
    type: "filter_bar",
    label: "Filter bar",
    category: "Input",
    props: [
      { key: "placeholder", label: "Placeholder", kind: "text", defaultValue: "Filter" },
      { key: "state_key", label: "State key", kind: "text", defaultValue: "filter" },
    ],
  },
  {
    type: "image",
    label: "Image",
    category: "Media",
    props: [
      { key: "src", label: "Source", kind: "text", defaultValue: "" },
      { key: "alt", label: "Alt text", kind: "text", defaultValue: "" },
      { key: "height", label: "Height", kind: "number", defaultValue: 240 },
    ],
  },
  {
    type: "html_embed",
    label: "HTML embed",
    category: "Layout",
    props: [
      { key: "html", label: "HTML", kind: "textarea", defaultValue: "" },
    ],
  },
  {
    type: "form",
    label: "Form",
    category: "Input",
    props: [
      { key: "collection", label: "Collection", kind: "text", defaultValue: "" },
      { key: "record_id", label: "Record ID", kind: "text", defaultValue: "" },
      { key: "submit_label", label: "Submit label", kind: "text", defaultValue: "Save" },
    ],
  },
  {
    type: "kanban",
    label: "Kanban",
    category: "Data",
    props: [
      { key: "query", label: "Query", kind: "text", defaultValue: "" },
      { key: "group_by", label: "Group by", kind: "text", defaultValue: "status" },
      { key: "title_field", label: "Title field", kind: "text", defaultValue: "name" },
    ],
  },
  {
    type: "calendar",
    label: "Calendar",
    category: "Data",
    props: [
      { key: "query", label: "Query", kind: "text", defaultValue: "" },
      { key: "date_field", label: "Date field", kind: "text", defaultValue: "date" },
      { key: "title_field", label: "Title field", kind: "text", defaultValue: "name" },
    ],
  },
  {
    type: "timeline",
    label: "Timeline",
    category: "Data",
    props: [
      { key: "query", label: "Query", kind: "text", defaultValue: "" },
      { key: "date_field", label: "Date field", kind: "text", defaultValue: "created_at" },
      { key: "title_field", label: "Title field", kind: "text", defaultValue: "name" },
    ],
  },
  {
    type: "relation_list",
    label: "Relation list",
    category: "Data",
    props: [
      { key: "query", label: "Query", kind: "text", defaultValue: "" },
      { key: "title_field", label: "Title field", kind: "text", defaultValue: "name" },
      { key: "subtitle_field", label: "Subtitle field", kind: "text", defaultValue: "" },
    ],
  },
  {
    type: "activity_feed",
    label: "Activity feed",
    category: "Data",
    props: [
      { key: "query", label: "Query", kind: "text", defaultValue: "" },
      { key: "text_field", label: "Text field", kind: "text", defaultValue: "body" },
      { key: "date_field", label: "Date field", kind: "text", defaultValue: "created_at" },
    ],
  },
  {
    type: "file_upload",
    label: "File upload",
    category: "Input",
    props: [
      { key: "label", label: "Label", kind: "text", defaultValue: "Upload" },
      { key: "state_key", label: "State key", kind: "text", defaultValue: "file" },
    ],
  },
  {
    type: "signature",
    label: "Signature",
    category: "Input",
    props: [
      { key: "label", label: "Label", kind: "text", defaultValue: "Signature" },
      { key: "state_key", label: "State key", kind: "text", defaultValue: "signature" },
    ],
  },
  {
    type: "map",
    label: "Map",
    category: "Media",
    props: [
      { key: "label", label: "Label", kind: "text", defaultValue: "Location" },
      { key: "latitude", label: "Latitude", kind: "text", defaultValue: "" },
      { key: "longitude", label: "Longitude", kind: "text", defaultValue: "" },
    ],
  },
  {
    type: "qrcode",
    label: "QR code",
    category: "Media",
    props: [
      { key: "value", label: "Value", kind: "text", defaultValue: "" },
      { key: "size", label: "Size", kind: "number", defaultValue: 160 },
    ],
  },
  {
    type: "approval",
    label: "Approval",
    category: "Workflow",
    props: [
      { key: "title", label: "Title", kind: "text", defaultValue: "Approval" },
      { key: "task_id", label: "Task ID", kind: "text", defaultValue: "" },
    ],
  },
  {
    type: "comment_thread",
    label: "Comments",
    category: "Workflow",
    props: [
      { key: "collection", label: "Collection", kind: "text", defaultValue: "" },
      { key: "record_key", label: "Record key", kind: "text", defaultValue: "{{ record.id }}" },
    ],
  },
  {
    type: "task_list",
    label: "Task list",
    category: "Workflow",
    props: [
      { key: "status", label: "Status", kind: "text", defaultValue: "pending" },
    ],
  },
];

export function app_widget_definition(
  type: string
): AppWidgetDefinition | undefined {
  return APP_WIDGET_DEFINITIONS.find((definition) => definition.type === type);
}

export function new_app_widget(type: string): {
  id: string;
  type: string;
  props: Record<string, unknown>;
  roles: string[];
} {
  const definition = app_widget_definition(type);
  const props = Object.fromEntries(
    (definition?.props ?? [])
      .filter((prop) => prop.defaultValue !== undefined)
      .map((prop) => [prop.key, prop.defaultValue])
  );
  return {
    id: `widget_${Math.random().toString(36).slice(2, 10)}`,
    type: definition?.type ?? type,
    props,
    roles: [],
  };
}
