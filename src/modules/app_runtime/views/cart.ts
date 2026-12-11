export interface CartLine {
  product_id: string;
  name: string;
  price: number;
  quantity: number;
  tax_rate: number;
  stock: number | null;
  image: string;
}

export interface CartTotals {
  count: number;
  quantity: number;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

function numeric(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function cart_lines(value: unknown): CartLine[] {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (entry): entry is Record<string, unknown> =>
        Boolean(entry) && typeof entry === "object" && !Array.isArray(entry)
    )
    .map((entry) => ({
      product_id: String(entry.product_id ?? ""),
      name: String(entry.name ?? ""),
      price: numeric(entry.price),
      quantity: Math.max(0, numeric(entry.quantity)),
      tax_rate: numeric(entry.tax_rate),
      stock:
        entry.stock === null || entry.stock === undefined
          ? null
          : numeric(entry.stock),
      image: typeof entry.image === "string" ? entry.image : "",
    }))
    .filter((line) => line.product_id && line.quantity > 0);
}

export function cart_totals(lines: CartLine[], discountValue: unknown): CartTotals {
  const currency_lines = lines.filter((line) => line.quantity > 0);
  const subtotal = round(
    currency_lines.reduce((total, line) => total + line.price * line.quantity, 0)
  );
  const tax = round(
    currency_lines.reduce(
      (total, line) =>
        total + line.price * line.quantity * (line.tax_rate / 100),
      0
    )
  );
  const discount = round(
    Math.max(0, Math.min(subtotal, numeric(discountValue)))
  );
  const total = round(Math.max(0, subtotal - discount + tax));
  return {
    count: currency_lines.length,
    quantity: currency_lines.reduce((total, line) => total + line.quantity, 0),
    subtotal,
    discount,
    tax,
    total,
  };
}

export function format_money(value: unknown, currency: string): string {
  const amount = numeric(value);
  const code = (currency || "USD").toUpperCase();
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: code,
    }).format(amount);
  } catch {
    return amount.toFixed(2);
  }
}
