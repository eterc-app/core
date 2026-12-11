/**
 * A commerce profile maps the generic POS elements onto any set of collections.
 *
 * The defaults match the `pos_*` collections shipped by the POS template. A
 * workspace author can override any collection or field name from the page
 * designer (the `config` prop on the checkout, register and refund elements),
 * so the same elements can drive retail, restaurant, salon or any other POS.
 */

export interface CommerceProfile {
  title: string;
  currency: string;
  paid_status: string;
  partially_refunded_status: string;
  refunded_status: string;
  void_status: string;
  products: string;
  product: {
    id: string;
    name: string;
    price: string;
    tax: string;
    stock: string;
    active: string;
    image: string;
    category: string;
    store: string;
    sku: string;
    barcode: string;
  };
  sales: string;
  sale: {
    id: string;
    number: string;
    customer: string;
    subtotal: string;
    discount: string;
    tax: string;
    total: string;
    paid: string;
    status: string;
    cashier: string;
    idempotency: string;
    session: string;
    register: string;
    store: string;
    created: string;
  };
  lines: string;
  line: {
    sale: string;
    product: string;
    name: string;
    sku: string;
    quantity: string;
    price: string;
    discount: string;
    tax_rate: string;
    tax_amount: string;
    total: string;
  };
  payments: string;
  payment: {
    sale: string;
    method: string;
    amount: string;
    reference: string;
  };
  stock_movements: string;
  movement: {
    product: string;
    type: string;
    quantity: string;
    reference: string;
    notes: string;
    sale_value: string;
    return_value: string;
  };
  registers: string;
  register: {
    id: string;
    name: string;
    slug: string;
    location: string;
    active: string;
    store: string;
  };
  sessions: string;
  session: {
    id: string;
    register: string;
    cashier: string;
    opening: string;
    cash_in: string;
    cash_out: string;
    expected: string;
    closing: string;
    variance: string;
    status: string;
    opened: string;
    closed: string;
    open_key: string;
    open_value: string;
    closed_value: string;
  };
  cash_movements: string;
  cash_movement: {
    session: string;
    type: string;
    amount: string;
    reason: string;
    in_value: string;
    out_value: string;
  };
  returns: string;
  refund: {
    sale: string;
    reason: string;
    amount: string;
    method: string;
    status: string;
    completed_value: string;
  };
  return_lines: string;
  return_line: {
    return: string;
    sale_line: string;
    quantity: string;
    amount: string;
  };
  stores: string;
  store: {
    id: string;
    name: string;
    slug: string;
    address: string;
    active: string;
  };
}

export const DEFAULT_COMMERCE_PROFILE: CommerceProfile = {
  title: "POS",
  currency: "USD",
  paid_status: "paid",
  partially_refunded_status: "partially_refunded",
  refunded_status: "refunded",
  void_status: "void",
  products: "pos_products",
  product: {
    id: "id",
    name: "name",
    price: "price",
    tax: "tax_rate",
    stock: "stock",
    active: "active",
    image: "image",
    category: "category_id",
    store: "store_id",
    sku: "sku",
    barcode: "barcode",
  },
  sales: "pos_sales",
  sale: {
    id: "id",
    number: "sale_no",
    customer: "customer_name",
    subtotal: "subtotal",
    discount: "discount",
    tax: "tax",
    total: "total",
    paid: "paid",
    status: "status",
    cashier: "cashier_name",
    idempotency: "idempotency_key",
    session: "session_id",
    register: "register_id",
    store: "store_id",
    created: "created_at",
  },
  lines: "pos_sale_lines",
  line: {
    sale: "sale_id",
    product: "product_id",
    name: "name",
    sku: "sku",
    quantity: "quantity",
    price: "unit_price",
    discount: "discount",
    tax_rate: "tax_rate",
    tax_amount: "tax_amount",
    total: "line_total",
  },
  payments: "pos_payments",
  payment: {
    sale: "sale_id",
    method: "method",
    amount: "amount",
    reference: "reference",
  },
  stock_movements: "pos_stock_movements",
  movement: {
    product: "product_id",
    type: "type",
    quantity: "quantity",
    reference: "reference",
    notes: "notes",
    sale_value: "sale",
    return_value: "return",
  },
  registers: "pos_registers",
  register: {
    id: "id",
    name: "name",
    slug: "slug",
    location: "location",
    active: "active",
    store: "store_id",
  },
  sessions: "pos_register_sessions",
  session: {
    id: "id",
    register: "register_id",
    cashier: "cashier_name",
    opening: "opening_cash",
    cash_in: "cash_in",
    cash_out: "cash_out",
    expected: "expected_cash",
    closing: "closing_cash",
    variance: "variance",
    status: "status",
    opened: "opened_at",
    closed: "closed_at",
    open_key: "open_key",
    open_value: "open",
    closed_value: "closed",
  },
  cash_movements: "pos_cash_movements",
  cash_movement: {
    session: "session_id",
    type: "type",
    amount: "amount",
    reason: "reason",
    in_value: "in",
    out_value: "out",
  },
  returns: "pos_returns",
  refund: {
    sale: "sale_id",
    reason: "reason",
    amount: "amount",
    method: "refund_method",
    status: "status",
    completed_value: "completed",
  },
  return_lines: "pos_return_lines",
  return_line: {
    return: "return_id",
    sale_line: "sale_line_id",
    quantity: "quantity",
    amount: "amount",
  },
  stores: "pos_stores",
  store: {
    id: "id",
    name: "name",
    slug: "slug",
    address: "address",
    active: "active",
  },
};

function is_object(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function merge_objects(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> {
  for (const [key, value] of Object.entries(source)) {
    const current = target[key];
    if (is_object(value) && is_object(current)) {
      target[key] = merge_objects({ ...current }, value);
    } else if (value !== undefined && value !== null && value !== "") {
      target[key] = value;
    }
  }
  return target;
}

function source_object(value: unknown): Record<string, unknown> {
  let parsed: unknown = value;
  if (typeof value === "string") {
    if (!value.trim()) return {};
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return {};
    }
  }
  if (!is_object(parsed)) return {};
  // The app-level profile wraps pack profiles under `commerce`; a widget may
  // also pass the commerce object directly.
  if (is_object(parsed.commerce)) return parsed.commerce;
  return parsed;
}

/**
 * Merge app settings, page settings and widget overrides into one commerce
 * profile. Later sources win; nested sections merge field by field.
 */
export function merge_commerce_sources(
  ...sources: unknown[]
): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const source of sources) {
    merge_objects(merged, source_object(source));
  }
  return merged;
}

function merge_section<T extends Record<string, string>>(
  defaults: T,
  value: unknown
): T {
  if (!is_object(value)) return { ...defaults };
  const next = { ...defaults };
  for (const key of Object.keys(defaults) as Array<keyof T>) {
    const entry = value[key as string];
    if (typeof entry === "string" && entry.trim()) {
      next[key] = entry.trim() as T[keyof T];
    }
  }
  return next;
}

/**
 * Accept app settings, page settings, a JSON string (stored in widget props) or
 * an object, merge them in order, and fill the retail defaults. Unknown keys are
 * ignored.
 */
export function resolve_commerce_profile(...sources: unknown[]): CommerceProfile {
  const parsed = merge_commerce_sources(...sources);
  const defaults = DEFAULT_COMMERCE_PROFILE;
  return {
    title: text(parsed.title, defaults.title),
    currency: text(parsed.currency, defaults.currency).toUpperCase(),
    paid_status: text(parsed.paid_status, defaults.paid_status),
    partially_refunded_status: text(
      parsed.partially_refunded_status,
      defaults.partially_refunded_status
    ),
    refunded_status: text(parsed.refunded_status, defaults.refunded_status),
    void_status: text(parsed.void_status, defaults.void_status),
    products: text(parsed.products, defaults.products),
    product: merge_section(defaults.product, parsed.product),
    sales: text(parsed.sales, defaults.sales),
    sale: merge_section(defaults.sale, parsed.sale),
    lines: text(parsed.lines, defaults.lines),
    line: merge_section(defaults.line, parsed.line),
    payments: text(parsed.payments, defaults.payments),
    payment: merge_section(defaults.payment, parsed.payment),
    stock_movements: text(
      parsed.stock_movements,
      defaults.stock_movements
    ),
    movement: merge_section(defaults.movement, parsed.movement),
    registers: text(parsed.registers, defaults.registers),
    register: merge_section(defaults.register, parsed.register),
    sessions: text(parsed.sessions, defaults.sessions),
    session: merge_section(defaults.session, parsed.session),
    cash_movements: text(parsed.cash_movements, defaults.cash_movements),
    cash_movement: merge_section(
      defaults.cash_movement,
      parsed.cash_movement
    ),
    returns: text(parsed.returns, defaults.returns),
    refund: merge_section(defaults.refund, parsed.refund),
    return_lines: text(parsed.return_lines, defaults.return_lines),
    return_line: merge_section(defaults.return_line, parsed.return_line),
    stores: text(parsed.stores, defaults.stores),
    store: merge_section(defaults.store, parsed.store),
  };
}
