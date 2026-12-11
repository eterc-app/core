"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Loader2,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWidgetState } from "./widget-state";
import { cart_lines, cart_totals, format_money, type CartLine } from "./cart";
import { resolve_state_bindings } from "../bindings";
import type { AppRuntimeSettings } from "../app-settings";

export interface WidgetContext {
  appSlug: string;
  pageSlug: string;
  basePath: string;
  apiBase: string;
  csrfToken: string;
  settings?: AppRuntimeSettings;
}

type Props = Record<string, unknown>;

interface Envelope<T> {
  status?: string;
  data?: T;
  message?: string;
}

function text(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}

function numeric(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function bool(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function tender_id(): string {
  return `tender-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

async function call<T>(
  context: WidgetContext,
  method: string,
  payload: Record<string, unknown>
): Promise<T> {
  const response = await fetch(`${context.apiBase}/${method}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-et-csrf": context.csrfToken,
    },
    body: JSON.stringify({
      app: context.appSlug,
      page: context.pageSlug,
      ...payload,
    }),
  });
  let envelope: Envelope<T> | null = null;
  try {
    envelope = (await response.json()) as Envelope<T>;
  } catch {
    envelope = null;
  }
  if (!response.ok || envelope?.status === "error") {
    throw new Error(
      envelope?.message || `The request failed (HTTP ${response.status}).`
    );
  }
  return envelope?.data as T;
}

function image_src(value: unknown): string {
  const source = text(value);
  if (!source) return "";
  if (/^(?:https?:|data:|\/)/.test(source)) return source;
  return `/uploads/${source}`;
}

/* -------------------------------------------------------------------------- */
/* Collection grid                                                            */
/* -------------------------------------------------------------------------- */

export function CollectionGridWidget({
  props,
  context,
}: {
  props: Props;
  context: WidgetContext;
}) {
  const { addToCart } = useWidgetState();
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const collection = text(props.collection, "pos_products");
  const filter = object(props.filter);
  const filterKey = JSON.stringify(filter);
  const limit = Math.max(1, Math.min(200, numeric(props.limit, 60)));
  const columns = Math.max(1, Math.min(4, numeric(props.columns, 3)));
  const action = text(props.action, "add_to_cart");
  const currency =
    text(props.currency) || context.settings?.currency || "USD";
  const idField = text(props.id_field, "id");
  const titleField = text(props.title_field, "name");
  const subtitleField = text(props.subtitle_field, "sku");
  const priceField = text(props.price_field, "price");
  const imageField = text(props.image_field, "image");
  const stockField = text(props.stock_field, "stock");
  const taxField = text(props.tax_field, "tax_rate");
  const appearance = text(props.appearance, "card") === "row" ? "row" : "card";
  const scanEnter = bool(props.scan_enter, false);

  async function load_rows(term: string) {
    const result = await call<{ rows: Array<Record<string, unknown>> }>(
      context,
      "data_commerce_rows",
      { collection, search: term, limit, filter }
    );
    return Array.isArray(result?.rows) ? result.rows : [];
  }

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      () => {
        setLoading(true);
        void load_rows(search)
          .then((next) => {
            if (cancelled) return;
            setRows(next);
            setError("");
          })
          .catch((reason: unknown) => {
            if (cancelled) return;
            setRows([]);
            setError(
              reason instanceof Error ? reason.message : "Could not load records."
            );
          })
          .finally(() => {
            if (!cancelled) setLoading(false);
          });
      },
      search ? 250 : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collection, search, limit, filterKey, context.apiBase]);

  const add = (row: Record<string, unknown>): boolean => {
    if (action !== "add_to_cart") return false;
    const stock = row[stockField];
    if (stock !== undefined && stock !== null && numeric(stock) <= 0) {
      toast.error("This item is out of stock.");
      return false;
    }
    const line: CartLine = {
      product_id: String(row[idField] ?? ""),
      name: String(row[titleField] ?? ""),
      price: numeric(row[priceField]),
      quantity: 1,
      tax_rate: numeric(row[taxField]),
      stock: stock === undefined || stock === null ? null : numeric(stock),
      image: image_src(row[imageField]),
    };
    addToCart(line);
    toast.success(`${line.name || "Item"} added`, { duration: 900 });
    return true;
  };

  const add_on_enter = async () => {
    setLoading(true);
    try {
      const next = await load_rows(search);
      setRows(next);
      setError("");
      if (scanEnter && search.trim() && next.length === 1 && add(next[0])) {
        setSearch("");
      }
    } catch (reason) {
      setRows([]);
      setError(
        reason instanceof Error ? reason.message : "Could not load records."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      className={
        appearance === "row"
          ? "flex min-h-0 max-h-[72vh] flex-col gap-3 bg-background"
          : "flex min-h-0 max-h-[72vh] flex-col gap-3 border border-border bg-background p-3"
      }
      data-appearance={appearance}
      data-testid="collection-grid"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {text(props.title) ? (
          <h3 className="text-sm font-semibold">{text(props.title)}</h3>
        ) : null}
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              void add_on_enter();
            }}
            placeholder={text(props.search_placeholder, "Searchâ€¦")}
            aria-label="Search products"
            className="h-9 pl-8"
          />
        </div>
      </div>
      {error ? (
        <p className="border border-border bg-background p-3 text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div
        className={
          appearance === "row"
            ? "flex min-h-0 flex-1 flex-col overflow-y-auto"
            : `grid min-h-0 flex-1 auto-rows-min gap-2 overflow-y-auto ${
                columns === 1
                  ? "grid-cols-1"
                  : columns === 2
                    ? "grid-cols-1 sm:grid-cols-2"
                    : columns === 3
                      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                      : "grid-cols-2 lg:grid-cols-4"
              }`
        }
      >
        {loading && rows.length === 0 ? (
          <p className="col-span-full flex items-center gap-2 p-3 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Loadingâ€¦
          </p>
        ) : null}
        {!loading && rows.length === 0 ? (
          <p className="col-span-full p-3 text-xs text-muted-foreground">
            {text(props.empty_text, "No records found.")}
          </p>
        ) : null}
        {rows.map((row, index) => {
          const id = String(row[idField] ?? index);
          const title = text(row[titleField], "Record");
          const stock = row[stockField];
          const soldOut =
            stock !== undefined && stock !== null && numeric(stock) <= 0;
          const row_mode = appearance === "row";
          return (
            <button
              key={id}
              type="button"
              onClick={() => add(row)}
              disabled={soldOut || action !== "add_to_cart"}
              className={
                row_mode
                  ? "group flex w-full items-center gap-3 border-b border-border py-2.5 text-left transition-colors last:border-b-0 hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-60"
                  : "group flex min-h-20 items-center gap-3 border border-border bg-surface-subtle p-2 text-left transition-colors hover:border-foreground/40 disabled:cursor-not-allowed disabled:opacity-60"
              }
              data-appearance={appearance}
              data-testid="collection-grid-item"
            >
              {image_src(row[imageField]) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={image_src(row[imageField])}
                  alt=""
                  className={`${
                    row_mode ? "size-10" : "size-12"
                  } shrink-0 border border-border object-cover`}
                />
              ) : (
                <span
                  className={`${
                    row_mode ? "size-10 text-xs" : "size-12 text-sm"
                  } grid shrink-0 place-items-center border border-border bg-background font-semibold text-muted-foreground`}
                >
                  {title.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium" title={title}>
                  {title}
                </span>
                {subtitleField && row[subtitleField] ? (
                  <span
                    className={`block truncate text-xs text-muted-foreground ${
                      row_mode ? "font-mono" : ""
                    }`}
                  >
                    {text(row[subtitleField])}
                  </span>
                ) : null}
                {row_mode ? null : (
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                    <span className="whitespace-nowrap font-semibold">
                      {format_money(row[priceField], currency)}
                    </span>
                    {stock !== undefined && stock !== null ? (
                      <span className="whitespace-nowrap text-muted-foreground">
                        {soldOut ? "Out" : `${numeric(stock)} left`}
                      </span>
                    ) : null}
                  </span>
                )}
              </span>
              {row_mode ? (
                <span className="flex shrink-0 items-center gap-2">
                  {stock !== undefined && stock !== null ? (
                    <span className="whitespace-nowrap text-xs text-muted-foreground">
                      {soldOut ? "Out" : `${numeric(stock)} left`}
                    </span>
                  ) : null}
                  <Badge
                    variant="outline"
                    className="shrink-0 rounded-md text-xs"
                  >
                    {format_money(row[priceField], currency)}
                  </Badge>
                </span>
              ) : (
                <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border bg-control">
                  <Plus className="size-3.5" />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {loading && rows.length > 0 ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" /> Updatingâ€¦
        </p>
      ) : null}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Cart                                                                       */
/* -------------------------------------------------------------------------- */

export function CartWidget({
  props,
  context,
}: {
  props: Props;
  context?: WidgetContext;
}) {
  const { cart, setCartQuantity, removeFromCart, clearCart, state } =
    useWidgetState();
  const currency =
    text(props.currency) || context?.settings?.currency || "USD";
  const lines = cart_lines(cart);
  const showTax = bool(props.show_tax, true);
  const totals = cart_totals(lines, state.discount);
  const rowMode = text(props.orientation, "column") === "row";

  if (rowMode) {
    return (
      <section
        className="flex h-14 min-h-0 items-center gap-2 overflow-x-auto border border-border bg-background px-3"
        data-testid="cart"
      >
        <h3 className="flex shrink-0 items-center gap-2 text-sm font-semibold">
          <ShoppingCart className="size-4" />
          {text(props.title, "Cart")}
        </h3>
        {lines.length === 0 ? (
          <p className="truncate text-xs text-muted-foreground">
            {text(props.empty_text, "Add products to start a sale.")}
          </p>
        ) : (
          <ul className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
            {lines.map((line) => (
              <li
                key={line.product_id}
                className="flex h-9 shrink-0 items-center gap-2 border border-border bg-surface-subtle pl-2 pr-1"
                data-testid="cart-line"
              >
                <span className="max-w-36 truncate text-xs font-medium">
                  {line.name}
                </span>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="outline"
                    aria-label="Decrease quantity"
                    onClick={() =>
                      setCartQuantity(line.product_id, line.quantity - 1)
                    }
                  >
                    <Minus className="size-3" />
                  </Button>
                  <span className="w-5 text-center text-xs tabular-nums">
                    {line.quantity}
                  </span>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="outline"
                    aria-label="Increase quantity"
                    disabled={line.stock !== null && line.quantity >= line.stock}
                    onClick={() =>
                      setCartQuantity(line.product_id, line.quantity + 1)
                    }
                  >
                    <Plus className="size-3" />
                  </Button>
                </div>
                <span className="w-14 shrink-0 text-right text-xs font-medium tabular-nums">
                  {format_money(line.price * line.quantity, currency)}
                </span>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Remove line"
                  onClick={() => removeFromCart(line.product_id)}
                >
                  <Trash2 className="size-3" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {totals.quantity} item{totals.quantity === 1 ? "" : "s"} Â·{" "}
            {format_money(totals.subtotal, currency)}
          </span>
          {lines.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => clearCart()}
            >
              Clear
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section
      className="flex min-h-0 max-h-[52vh] flex-col gap-2 border border-border bg-background p-3"
      data-testid="cart"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <ShoppingCart className="size-4" />
          {text(props.title, "Cart")}
        </h3>
        {lines.length > 0 ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => clearCart()}
          >
            Clear
          </Button>
        ) : null}
      </div>
      {lines.length === 0 ? (
        <p className="p-3 text-xs text-muted-foreground">
          {text(props.empty_text, "Add products to start a sale.")}
        </p>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
          {lines.map((line) => (
            <li
              key={line.product_id}
              className="flex items-center gap-2 py-2"
              data-testid="cart-line"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{line.name}</p>
                <p className="text-xs text-muted-foreground">
                  {format_money(line.price, currency)}
                  {showTax && line.tax_rate > 0
                    ? ` Â· tax ${line.tax_rate}%`
                    : ""}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon-xs"
                  variant="outline"
                  aria-label="Decrease quantity"
                  onClick={() =>
                    setCartQuantity(line.product_id, line.quantity - 1)
                  }
                >
                  <Minus className="size-3" />
                </Button>
                <span className="w-6 text-center text-xs tabular-nums">
                  {line.quantity}
                </span>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="outline"
                  aria-label="Increase quantity"
                  disabled={line.stock !== null && line.quantity >= line.stock}
                  onClick={() =>
                    setCartQuantity(line.product_id, line.quantity + 1)
                  }
                >
                  <Plus className="size-3" />
                </Button>
              </div>
              <span className="w-16 text-right text-xs font-medium tabular-nums">
                {format_money(line.price * line.quantity, currency)}
              </span>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label="Remove line"
                onClick={() => removeFromCart(line.product_id)}
              >
                <Trash2 className="size-3" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className="flex justify-between border-t border-border pt-2 text-xs text-muted-foreground">
        <span>
          {totals.quantity} item{totals.quantity === 1 ? "" : "s"}
        </span>
        <span>{format_money(totals.subtotal, currency)}</span>
      </p>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Totals                                                                     */
/* -------------------------------------------------------------------------- */

export function TotalsWidget({
  props,
  context,
}: {
  props: Props;
  context?: WidgetContext;
}) {
  const { cart, state, setValue } = useWidgetState();
  const currency =
    text(props.currency) || context?.settings?.currency || "USD";
  const discountKey = text(props.discount_key, "discount");
  const details = text(props.details, "none");
  const [detailsOpen, setDetailsOpen] = useState(details === "inline");
  const totals = cart_totals(cart_lines(cart), state[discountKey]);
  const paid = numeric(state[text(props.paid_key, "paid")], 0);
  const change = Math.max(0, paid - totals.total);

  const row = (label: string, value: number, strong = false) => (
    <div
      key={label}
      className={`flex items-center justify-between ${
        strong ? "text-sm font-semibold" : "text-xs text-muted-foreground"
      }`}
    >
      <span>{label}</span>
      <span className="tabular-nums">{format_money(value, currency)}</span>
    </div>
  );

  return (
    <section
      className="flex flex-col gap-1.5 border border-border bg-background p-3"
      data-details={details}
      data-testid="totals"
    >
      {row("Subtotal", totals.subtotal)}
      {totals.discount > 0 ? row("Discount", -totals.discount) : null}
      {bool(props.show_tax, true) && totals.tax > 0
        ? row("Tax", totals.tax)
        : null}
      {row("Total", totals.total, true)}
      {bool(props.show_paid, true) && paid > 0
        ? row("Paid", paid)
        : null}
      {bool(props.show_change, true) && paid > 0
        ? row("Change", change)
        : null}
      {details === "none" ? null : (
        <div className="border-t border-border pt-1.5">
          <button
            type="button"
            data-testid="totals-details-toggle"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-2 py-1 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>{text(props.details_label, "Details")}</span>
            <ChevronDown
              className={`size-4 transition-transform ${
                detailsOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          {detailsOpen ? (
            <div className="mt-1 grid gap-1" data-testid="totals-details">
              <label className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Discount</span>
                <Input
                  inputMode="decimal"
                  aria-label="Discount"
                  value={String(state[discountKey] ?? "0")}
                  onChange={(event) =>
                    setValue(discountKey, event.target.value)
                  }
                  className="h-8 w-24 text-right"
                />
              </label>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Number input                                                               */
/* -------------------------------------------------------------------------- */

export function NumberInputWidget({ props }: { props: Props }) {
  const { state, setValue } = useWidgetState();
  const key = text(props.name, "amount");
  const value = state[key] ?? props.value ?? "0";
  const currency = text(props.currency);
  return (
    <label className="grid gap-1 border border-border bg-background p-3">
      <span className="text-xs font-medium text-muted-foreground">
        {text(props.label, "Amount")}
      </span>
      <span className="flex items-center gap-2">
        {currency ? (
          <span className="text-xs text-muted-foreground">{currency}</span>
        ) : null}
        <Input
          type="number"
          inputMode="decimal"
          value={String(value)}
          min={numeric(props.min, 0)}
          step={text(props.step, "0.01")}
          onChange={(event) => setValue(key, event.target.value)}
          className="h-9"
        />
      </span>
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/* Checkout                                                                   */
/* -------------------------------------------------------------------------- */

export function CheckoutWidget({
  props,
  context,
}: {
  props: Props;
  context: WidgetContext;
}) {
  const { cart, state, setValue, clearCart } = useWidgetState();
  const methods = useMemo(() => {
    const raw = props.payment_methods;
    if (Array.isArray(raw)) {
      return raw
        .map((entry) =>
          typeof entry === "string"
            ? { value: entry, label: entry }
            : {
                value: text((entry as Record<string, unknown>).value),
                label: text((entry as Record<string, unknown>).label),
              }
        )
        .filter((entry) => entry.value);
    }
    return [
      { value: "cash", label: "Cash" },
      { value: "card", label: "Card" },
      { value: "mobile", label: "Mobile" },
    ];
  }, [props.payment_methods]);
  const [customer, setCustomer] = useState("");
  const [tenders, setTenders] = useState<
    Array<{ id: string; method: string; amount: string; reference: string }>
  >(() => [
    {
      id: "tender-1",
      method: methods[0]?.value ?? "cash",
      amount: "",
      reference: "",
    },
  ]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const idempotencyRef = useRef("");
  const [receipt, setReceipt] = useState<{
    sale_id: string;
    sale_no: string;
    change: number;
    payments: Array<{ method: string; amount: number; tendered?: number }>;
  } | null>(null);
  const currency =
    text(object(props.config).currency) ||
    context.settings?.currency ||
    "USD";
  const totals = cart_totals(cart_lines(cart), state.discount);
  const fill = bool(props.fill, false);
  const tenderedTotal = useMemo(
    () =>
      Math.round(
        tenders.reduce(
          (sum, tender) => sum + Math.max(0, numeric(tender.amount, 0)),
          0
        ) * 100
      ) / 100,
    [tenders]
  );
  useEffect(() => {
    setValue("paid", tenderedTotal > 0 ? String(tenderedTotal) : "");
  }, [setValue, tenderedTotal]);
  const printFormat = text(props.print_format);
  const printCollection = text(props.print_collection, "pos_sales");

  const submit = async () => {
    if (busyRef.current) return;
    const lines = cart_lines(cart);
    if (lines.length === 0) {
      toast.error("Add at least one product to the cart.");
      return;
    }
    if (tenders.length > 1 && tenders.some((tender) => tender.amount.trim() === "")) {
      toast.error("Enter an amount for every payment.");
      return;
    }
    const payments = tenders
      .map((tender) => ({
        method: tender.method,
        amount:
          tender.amount.trim() === ""
            ? totals.total
            : numeric(tender.amount, 0),
        reference: tender.reference,
      }))
      .filter((payment) => payment.amount > 0);
    if (payments.length === 0) {
      toast.error("Enter a payment amount.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      let idempotency =
        idempotencyRef.current || text(state.sale_idempotency_key);
      if (!idempotency) {
        idempotency =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `sale-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        idempotencyRef.current = idempotency;
        setValue("sale_idempotency_key", idempotency);
      }
      const result = await call<{
        sale_id: string;
        sale_no: string;
        change: number;
        payments?: Array<{
          method: string;
          amount: number;
          tendered?: number;
        }>;
      }>(context, "data_checkout", {
        items: lines.map((line) => ({
          product_id: line.product_id,
          quantity: line.quantity,
        })),
        customer_name: customer,
        discount: numeric(state.discount, 0),
        payments,
        session_id: state.session_id ?? null,
        register_id: state.register_id ?? null,
        store_id: state.store_id ?? null,
        idempotency_key: idempotency,
        config: props.config,
      });
      // Only a confirmed sale releases the key. clearCart() also resets it.
      idempotencyRef.current = "";
      setValue("sale_idempotency_key", "");
      setValue("last_sale_id", result?.sale_id ?? "");
      setValue("last_sale_no", result?.sale_no ?? "");
      setValue("last_change", result?.change ?? 0);
      clearCart();
      setValue("discount", "0");
      setValue("paid", "");
      setTenders([
        {
          id: tender_id(),
          method: methods[0]?.value ?? "cash",
          amount: "",
          reference: "",
        },
      ]);
      setReceipt({
        sale_id: String(result?.sale_id ?? ""),
        sale_no: String(result?.sale_no ?? ""),
        change: numeric(result?.change),
        payments: Array.isArray(result?.payments)
          ? result.payments.map((payment) => ({
              method: String(payment.method ?? ""),
              amount: numeric(payment.amount),
              tendered:
                payment.tendered === undefined
                  ? undefined
                  : numeric(payment.tendered),
            }))
          : [],
      });
      toast.success(text(props.success_message, "Sale completed."));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The sale could not be saved."
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const updateTender = (
    id: string,
    patch: Partial<{ method: string; amount: string; reference: string }>
  ) => {
    setTenders((current) =>
      current.map((tender) =>
        tender.id === id ? { ...tender, ...patch } : tender
      )
    );
  };

  const addTender = () => {
    setTenders((current) => [
      ...current,
      {
        id: tender_id(),
        method: methods[0]?.value ?? "cash",
        amount: "",
        reference: "",
      },
    ]);
  };

  const removeTender = (id: string) => {
    setTenders((current) =>
      current.length > 1
        ? current.filter((tender) => tender.id !== id)
        : current
    );
  };

  return (
    <section
      className={`flex flex-col gap-3 border border-border bg-background p-3 ${
        fill ? "h-full" : ""
      }`}
      data-fill={fill ? "true" : "false"}
      data-testid="checkout"
    >
      <h3 className="text-sm font-semibold">{text(props.title, "Payment")}</h3>
      {receipt ? (
        <div className="grid gap-2 border border-border bg-surface-subtle p-3 text-xs">
          <p className="font-medium">
            Sale {receipt.sale_no || receipt.sale_id} completed.
          </p>
          <p className="text-muted-foreground">
            Change due {format_money(receipt.change, currency)}
          </p>
          {receipt.payments.length > 0 ? (
            <div className="grid gap-1 border-t border-border pt-2 text-muted-foreground">
              {receipt.payments.map((payment, index) => (
                <div
                  key={`${payment.method}-${index}`}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="capitalize">{payment.method.replace(/_/g, " ")}</span>
                  <span className="tabular-nums">
                    {format_money(payment.tendered ?? payment.amount, currency)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {printFormat && receipt.sale_id ? (
              <a
                href={`/print/${encodeURIComponent(printFormat)}/${encodeURIComponent(printCollection)}/${encodeURIComponent(receipt.sale_id)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-control px-3 text-xs"
              >
                <Printer className="size-3.5" />
                Receipt
              </a>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setReceipt(null)}
            >
              Reset
            </Button>
          </div>
        </div>
      ) : (
        <>
          {bool(props.collect_customer, true) ? (
            <label className="grid gap-1">
              <span className="text-xs text-muted-foreground">Customer</span>
              <Input
                value={customer}
                onChange={(event) => setCustomer(event.target.value)}
                placeholder="Walk-in customer"
                className="h-9"
              />
            </label>
          ) : null}
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Payments</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addTender}
                disabled={busy}
              >
                <Plus className="size-3.5" />
                Add
              </Button>
            </div>
            {tenders.map((tender, index) => (
              <div
                key={tender.id}
                className="grid gap-2 border border-border bg-background p-2"
              >
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Payment ${index + 1} method`}
                    value={tender.method}
                    onChange={(event) =>
                      updateTender(tender.id, { method: event.target.value })
                    }
                    className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-control px-3 text-sm"
                  >
                    {methods.map((entry) => (
                      <option key={entry.value} value={entry.value}>
                        {entry.label || entry.value}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    inputMode="decimal"
                    aria-label={`Payment ${index + 1} amount`}
                    value={tender.amount}
                    onChange={(event) =>
                      updateTender(tender.id, { amount: event.target.value })
                    }
                    placeholder={
                      tenders.length === 1
                        ? totals.total.toFixed(2)
                        : "0.00"
                    }
                    className="h-9 w-28"
                  />
                  {tenders.length > 1 ? (
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Remove payment"
                      onClick={() => removeTender(tender.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  ) : null}
                </div>
                <Input
                  value={tender.reference}
                  aria-label={`Payment ${index + 1} reference`}
                  onChange={(event) =>
                    updateTender(tender.id, { reference: event.target.value })
                  }
                  placeholder="Reference (optional)"
                  className="h-8"
                />
              </div>
            ))}
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Tendered</span>
              <span className="tabular-nums">
                {format_money(tenderedTotal, currency)}
              </span>
            </div>
          </div>
          <div
            className={
              fill
                ? "sticky bottom-0 z-10 mt-auto grid gap-2 border-t border-border bg-background pt-2"
                : "contents"
            }
          >
            <div
              className={`flex items-center justify-between text-sm font-semibold ${
                fill ? "" : "border-t border-border pt-2"
              }`}
            >
              <span>Total</span>
              <span className="tabular-nums">
                {format_money(totals.total, currency)}
              </span>
            </div>
            <Button
              type="button"
              onClick={() => void submit()}
              disabled={busy || cart_lines(cart).length === 0}
              className="w-full"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {text(props.button_label, "Charge")}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Register                                                                   */
/* -------------------------------------------------------------------------- */

interface RegisterRow extends Record<string, unknown> {
  session?: Record<string, unknown> | null;
  summary?: {
    cash_sales: number;
    cash_in: number;
    cash_out: number;
    expected_cash: number;
    sales_count: number;
  } | null;
}

export function RegisterWidget({
  props,
  context,
}: {
  props: Props;
  context: WidgetContext;
}) {
  const { state, setValue } = useWidgetState();
  const [rows, setRows] = useState<RegisterRow[]>([]);
  const [stores, setStores] = useState<Array<Record<string, unknown>>>([]);
  const [storeId, setStoreId] = useState(String(state.store_id ?? ""));
  const [selected, setSelected] = useState("");
  const [openingCash, setOpeningCash] = useState("0");
  const [closingCash, setClosingCash] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const display_currency =
    text(object(props.config).currency) ||
    context.settings?.currency ||
    "USD";
  const appearance =
    text(props.appearance, "select") === "rows" ? "rows" : "select";
  const metrics = text(props.metrics, "list") === "tiles" ? "tiles" : "list";

  const refresh = async (registerId: string, storeOverride?: string) => {
    try {
      const result = await call<{ registers: RegisterRow[] }>(
        context,
        "data_register_state",
        {
          register_id: registerId || null,
          store_id: (storeOverride ?? storeId) || null,
          config: props.config,
        }
      );
      const next = Array.isArray(result?.registers) ? result.registers : [];
      setRows(next);
      setError("");
      const active =
        next.find((row) => String(row.id) === registerId) ?? next[0];
      if (active) {
        const id = String(active.id ?? "");
        setSelected(id);
        setValue("register_id", id);
        setValue(
          "session_id",
          active.session ? String(active.session.id ?? "") : ""
        );
      }
    } catch (reasonValue) {
      setRows([]);
      setError(
        reasonValue instanceof Error
          ? reasonValue.message
          : "Could not load registers."
      );
    }
  };

  useEffect(() => {
    let cancelled = false;
    void call<{ rows: Array<Record<string, unknown>> }>(
      context,
      "data_commerce_rows",
      {
        collection: text(props.store_collection, "pos_stores"),
        limit: 100,
      }
    )
      .then((result) => {
        if (!cancelled) {
          setStores(Array.isArray(result?.rows) ? result.rows : []);
        }
      })
      .catch(() => {
        if (!cancelled) setStores([]);
      });
    const timer = setTimeout(() => {
      void refresh(String(state.register_id ?? ""));
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context.apiBase]);

  const current = rows.find((row) => String(row.id) === selected) ?? rows[0];
  const session = current?.session ?? null;
  const summary = current?.summary ?? null;

  const run = async (method: string, payload: Record<string, unknown>) => {
    setBusy(true);
    try {
      await call(context, method, { ...payload, config: props.config });
      await refresh(selected);
      toast.success("Register updated.");
    } catch (errorValue) {
      toast.error(
        errorValue instanceof Error
          ? errorValue.message
          : "The register could not be updated."
      );
    } finally {
      setBusy(false);
    }
  };

  const select_register = (id: string) => {
    setSelected(id);
    setValue("register_id", id);
    const row = rows.find((entry) => String(entry.id) === id);
    setValue("session_id", row?.session ? String(row.session.id ?? "") : "");
  };

  const metric_tiles = [
    {
      label: "Opening",
      value: format_money(session?.opening_cash ?? 0, display_currency),
    },
    {
      label: "Cash sales",
      value: format_money(summary?.cash_sales, display_currency),
    },
    { label: "Cash in", value: format_money(summary?.cash_in, display_currency) },
    { label: "Cash out", value: format_money(summary?.cash_out, display_currency) },
    {
      label: "Expected",
      value: format_money(summary?.expected_cash, display_currency),
    },
    { label: "Sales", value: String(summary?.sales_count ?? 0) },
  ];

  return (
    <section
      className="flex flex-col gap-2 border border-border bg-background p-3"
      data-appearance={appearance}
      data-metrics={metrics}
      data-testid="register-panel"
    >
      <h3 className="text-sm font-semibold">{text(props.title, "Register")}</h3>
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">No registers configured.</p>
      ) : (
        <>
          {stores.length > 0 ? (
            <label className="grid gap-1">
              <span className="text-xs text-muted-foreground">Store</span>
              <select
                value={storeId}
                onChange={(event) => {
                  const value = event.target.value;
                  setStoreId(value);
                  setValue("store_id", value);
                  setSelected("");
                  setValue("register_id", "");
                  setValue("session_id", "");
                  void refresh("", value);
                }}
                className="h-9 rounded-lg border border-border bg-control px-3 text-sm"
              >
                <option value="">All stores</option>
                {stores.map((store) => (
                  <option key={String(store.id)} value={String(store.id)}>
                    {String(store.name ?? store.id)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {appearance === "rows" ? (
            <ul className="divide-y divide-border border border-border bg-background">
              {rows.map((row) => {
                const id = String(row.id ?? "");
                const isSelected =
                  id === (selected || String(current?.id ?? ""));
                const rowSession = row.session ?? null;
                const rowSummary = row.summary ?? null;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      data-register-id={id}
                      data-testid="register-row"
                      aria-pressed={isSelected}
                      onClick={() => select_register(id)}
                      className={`flex w-full flex-wrap items-center gap-2 px-2 py-2 text-left text-sm transition-colors ${
                        isSelected
                          ? "bg-surface-subtle"
                          : "hover:bg-surface-subtle"
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">
                            {String(row.name ?? id)}
                          </span>
                          {row.location ? (
                            <span className="truncate text-xs text-muted-foreground">
                              Â· {String(row.location)}
                            </span>
                          ) : null}
                          {row.active === false ? (
                            <Badge
                              variant="outline"
                              className="rounded-md text-xs"
                            >
                              Inactive
                            </Badge>
                          ) : null}
                        </span>
                        {row.slug ? (
                          <span className="block truncate font-mono text-xs text-muted-foreground">
                            {String(row.slug)}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-right text-xs text-muted-foreground">
                        {rowSession ? (
                          <>
                            {numeric(rowSummary?.sales_count)} sales Â·{" "}
                            {format_money(
                              rowSummary?.expected_cash ?? 0,
                              display_currency
                            )}
                          </>
                        ) : (
                          <Badge
                            variant="outline"
                            className="rounded-md text-xs"
                          >
                            Closed
                          </Badge>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <select
              value={selected}
              onChange={(event) => select_register(event.target.value)}
              className="h-9 rounded-lg border border-border bg-control px-3 text-sm"
            >
              {rows.map((row) => (
                <option key={String(row.id)} value={String(row.id)}>
                  {String(row.name ?? row.id)}
                  {row.session ? " Â· open" : ""}
                </option>
              ))}
            </select>
          )}
          {session ? (
            <>
              {metrics === "tiles" ? (
                <div
                  className="grid grid-cols-2 gap-1.5"
                  data-testid="register-metrics"
                >
                  {metric_tiles.map((metric) => (
                    <div
                      key={metric.label}
                      className="border border-border bg-background p-2"
                      data-testid="register-metric"
                    >
                      <p className="text-xs text-muted-foreground">
                        {metric.label}
                      </p>
                      <p className="text-base font-semibold tabular-nums">
                        {metric.value}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1 text-xs text-muted-foreground">
                  <span>Cash sales</span>
                  <span className="text-right tabular-nums">
                    {format_money(summary?.cash_sales, display_currency)}
                  </span>
                  <span>Cash in</span>
                  <span className="text-right tabular-nums">
                    {format_money(summary?.cash_in, display_currency)}
                  </span>
                  <span>Cash out</span>
                  <span className="text-right tabular-nums">
                    {format_money(summary?.cash_out, display_currency)}
                  </span>
                  <span className="font-medium text-foreground">Expected</span>
                  <span className="text-right font-medium tabular-nums text-foreground">
                    {format_money(summary?.expected_cash, display_currency)}
                  </span>
                </div>
              )}
              <div className="grid gap-1 border-t border-border pt-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Cash movement
                </span>
                <div className="flex gap-1">
                  <Input
                    type="number"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    placeholder="Amount"
                    aria-label="Cash movement amount"
                    className="h-8"
                  />
                  <Input
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Reason"
                    aria-label="Cash movement reason"
                    className="h-8"
                  />
                </div>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Cash in"
                    disabled={busy}
                    onClick={() =>
                      void run("data_cash_movement", {
                        session_id: session.id,
                        type: "in",
                        amount: numeric(amount),
                        reason,
                      }).then(() => setAmount(""))
                    }
                  >
                    In
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Cash out"
                    disabled={busy}
                    onClick={() =>
                      void run("data_cash_movement", {
                        session_id: session.id,
                        type: "out",
                        amount: numeric(amount),
                        reason,
                      }).then(() => setAmount(""))
                    }
                  >
                    Out
                  </Button>
                </div>
              </div>
              <div className="grid gap-1 border-t border-border pt-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Close register
                </span>
                <div className="flex gap-1">
                  <Input
                    type="number"
                    value={closingCash}
                    onChange={(event) => setClosingCash(event.target.value)}
                    placeholder="Counted cash"
                    aria-label="Counted cash"
                    className="h-8"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run("data_register_close", {
                        session_id: session.id,
                        closing_cash: numeric(closingCash),
                      }).then(() => setClosingCash(""))
                    }
                  >
                    Close
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="grid gap-1 border-t border-border pt-2">
              <span className="text-xs font-medium text-muted-foreground">
                Open register
              </span>
              <div className="flex gap-1">
                <Input
                  type="number"
                  value={openingCash}
                  onChange={(event) => setOpeningCash(event.target.value)}
                  placeholder="Opening cash"
                  aria-label="Opening cash"
                  className="h-8"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || !current}
                  onClick={() =>
                    void run("data_register_open", {
                      register_id: current?.id,
                      opening_cash: numeric(openingCash),
                    })
                  }
                >
                  Open
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Refund                                                                     */
/* -------------------------------------------------------------------------- */

export function RefundWidget({
  props,
  context,
}: {
  props: Props;
  context: WidgetContext;
}) {
  const { state } = useWidgetState();
  const saleId = text(
    resolve_state_bindings(props.sale_id, state),
    ""
  );
  const [manualId, setManualId] = useState("");
  const effectiveSaleId = saleId || manualId.trim();
  const [reason, setReason] = useState("");
  const [method, setMethod] = useState("cash");
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<Array<Record<string, unknown>>>([]);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const linesCollection = text(props.lines_collection, "pos_sale_lines");

  useEffect(() => {
    if (!effectiveSaleId) {
      setLines([]);
      return;
    }
    let cancelled = false;
    void call<{ rows: Array<Record<string, unknown>> }>(
      context,
      "data_commerce_rows",
      {
        collection: linesCollection,
        filter: { sale_id: { _eq: effectiveSaleId } },
        limit: 200,
      }
    )
      .then((result) => {
        if (cancelled) return;
        setLines(Array.isArray(result?.rows) ? result.rows : []);
        setQuantities({});
      })
      .catch(() => {
        if (!cancelled) setLines([]);
      });
    return () => {
      cancelled = true;
    };
  }, [context, effectiveSaleId, linesCollection]);

  const refundLines = Object.entries(quantities)
    .map(([line_id, quantity]) => ({
      line_id,
      quantity: numeric(quantity, 0),
    }))
    .filter((entry) => entry.quantity > 0);

  return (
    <section
      className="flex flex-col gap-2 border border-border bg-background p-3"
      data-testid="refund"
    >
      <h3 className="text-sm font-semibold">{text(props.title, "Refund sale")}</h3>
      {!saleId ? (
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Sale ID</span>
          <Input
            value={manualId}
            onChange={(event) => setManualId(event.target.value)}
            placeholder="Paste the sale ID"
            className="h-9"
          />
        </label>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Sale {effectiveSaleId || "â€”"}
      </p>
      {lines.length > 0 ? (
        <div className="grid gap-1 border border-border bg-background p-2">
          <span className="text-xs text-muted-foreground">
            Lines to refund (leave blank to refund the whole sale)
          </span>
          {lines.map((line, index) => {
            const id = String(line.id ?? index);
            const sold = numeric(line.quantity);
            const checked = quantities[id] !== undefined;
            return (
              <div
                key={id}
                className="flex items-center gap-2 text-xs"
              >
                <input
                  type="checkbox"
                  aria-label={`Refund ${String(line.name ?? `line ${index + 1}`)}`}
                  checked={checked}
                  onChange={(event) =>
                    setQuantities((current) => {
                      const next = { ...current };
                      if (event.target.checked) next[id] = String(sold);
                      else delete next[id];
                      return next;
                    })
                  }
                />
                <span className="min-w-0 flex-1 truncate">
                  {String(line.name ?? `Line ${index + 1}`)}
                </span>
                <span className="text-muted-foreground">/ {sold}</span>
                <Input
                  type="number"
                  min={0}
                  max={sold}
                  step="1"
                  aria-label={`Refund quantity for ${String(line.name ?? `line ${index + 1}`)}`}
                  value={quantities[id] ?? ""}
                  onChange={(event) =>
                    setQuantities((current) => ({
                      ...current,
                      [id]: event.target.value,
                    }))
                  }
                  className="h-8 w-16"
                  disabled={!checked}
                />
              </div>
            );
          })}
        </div>
      ) : null}
      <label className="grid gap-1">
        <span className="text-xs text-muted-foreground">Reason</span>
        <Input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className="h-9"
        />
      </label>
      <label className="grid gap-1">
        <span className="text-xs text-muted-foreground">Refund method</span>
        <select
          value={method}
          onChange={(event) => setMethod(event.target.value)}
          className="h-9 rounded-lg border border-border bg-control px-3 text-sm"
        >
          <option value="cash">Cash</option>
          <option value="card">Card</option>
          <option value="credit">Store credit</option>
        </select>
      </label>
      <Button
        type="button"
        disabled={busy || !effectiveSaleId}
        onClick={async () => {
          setBusy(true);
          try {
            await call(context, "data_return", {
              sale_id: effectiveSaleId,
              reason,
              refund_method: method,
              lines: refundLines,
              config: props.config,
            });
            toast.success(text(props.success_message, "Sale refunded."));
            setQuantities({});
          } catch (error) {
            toast.error(
              error instanceof Error
                ? error.message
                : "The sale could not be refunded."
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : null}
        Refund
      </Button>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Print                                                                      */
/* -------------------------------------------------------------------------- */

export function PrintWidget({ props }: { props: Props }) {
  const { state } = useWidgetState();
  const recordId = text(resolve_state_bindings(props.record_id, state));
  const format = text(props.format);
  const collection = text(props.collection, "pos_sales");
  const href =
    format && recordId
      ? `/print/${encodeURIComponent(format)}/${encodeURIComponent(collection)}/${encodeURIComponent(recordId)}`
      : "";
  return (
    <div>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-control px-3 text-sm"
        >
          <Printer className="size-3.5" />
          {text(props.label, "Print")}
        </a>
      ) : (
        <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-control px-3 text-sm text-muted-foreground opacity-60">
          <Printer className="size-3.5" />
          {text(props.label, "Print")}
        </span>
      )}
    </div>
  );
}

