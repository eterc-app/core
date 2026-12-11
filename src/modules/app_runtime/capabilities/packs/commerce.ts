import { z } from "zod";
import { commerce_checkout } from "../../commerce/checkout";
import {
  commerce_cash_movement,
  commerce_register_close,
  commerce_register_open,
  commerce_register_state,
  commerce_return,
} from "../../commerce/register";
import { registerCapability } from "../registry";
import { assert_valid_commerce_profile } from "../../profile/validator";

const identifier = z.union([z.string().min(1), z.number()]);
const optional_identifier = identifier.nullish();
const money = z.coerce.number();

const row = z.record(z.string(), z.unknown());

const checkout_output = z.object({
  sale: row,
  sale_id: z.string(),
  sale_no: z.string(),
  lines: z.array(row),
  payment: row,
  payments: z.array(row),
  change: z.number(),
  replayed: z.boolean(),
  currency: z.string(),
});

const checkout_input = z.object({
  items: z
    .array(
      z.object({
        product_id: identifier,
        quantity: z.coerce.number().positive(),
        discount: money.min(0).optional(),
      })
    )
    .min(1),
  customer_name: z.string().optional(),
  discount: money.min(0).optional(),
  paid: money.min(0).nullish(),
  payment_method: z.string().optional(),
  payments: z
    .array(
      z.object({
        method: z.string().min(1),
        amount: money.min(0),
        reference: z.string().optional(),
      })
    )
    .optional(),
  cashier_name: z.string().optional(),
  idempotency_key: z.string().optional(),
  session_id: optional_identifier,
  register_id: optional_identifier,
  store_id: optional_identifier,
});

registerCapability({
  id: "commerce.checkout",
  title: "Complete a sale",
  description:
    "Validate stock, write the sale, lines, payments and stock movements in one transaction.",
  pack: "commerce",
  inputFields: [
    { key: "items", label: "Items", type: "json", required: true },
    { key: "customer_name", label: "Customer", type: "text" },
    { key: "discount", label: "Discount", type: "number" },
    { key: "payments", label: "Payments", type: "json" },
    { key: "session_id", label: "Session", type: "relation" },
    { key: "register_id", label: "Register", type: "relation" },
    { key: "store_id", label: "Store", type: "relation" },
  ],
  input: checkout_input,
  output: checkout_output,
  collections: [
    "pos_sales",
    "pos_sale_lines",
    "pos_payments",
    "pos_stock_movements",
  ],
  writes: true,
  // commerce_checkout owns its transaction so the adapter is never nested.
  transaction: false,
  audit: true,
  validateProfile: assert_valid_commerce_profile,
  run: async (ctx, input) =>
    commerce_checkout({
      principal: ctx.principal,
      items: input.items.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        discount: item.discount ?? 0,
      })),
      customerName: input.customer_name ?? "",
      discount: input.discount ?? 0,
      paid: input.paid ?? undefined,
      paymentMethod: input.payment_method ?? "cash",
      payments: input.payments?.map((payment) => ({
        method: payment.method,
        amount: payment.amount,
        reference: payment.reference,
      })),
      cashierName: input.cashier_name || ctx.principal.label,
      idempotencyKey: input.idempotency_key ?? "",
      sessionId: input.session_id ?? null,
      registerId: input.register_id ?? null,
      storeId: input.store_id ?? null,
      profile: ctx.profile,
    }),
});

const register_open_input = z.object({
  register_id: identifier,
  opening_cash: money.min(0).optional(),
  cashier_name: z.string().optional(),
});

registerCapability({
  id: "commerce.register.open",
  title: "Open a register session",
  description: "Open one session for a register and snapshot its cash float.",
  pack: "commerce",
  input: register_open_input,
  output: row,
  collections: ["pos_register_sessions"],
  writes: true,
  transaction: false,
  audit: true,
  validateProfile: assert_valid_commerce_profile,
  run: async (ctx, input) =>
    commerce_register_open({
      principal: ctx.principal,
      registerId: input.register_id,
      openingCash: input.opening_cash ?? 0,
      cashierName: input.cashier_name || ctx.principal.label,
      profile: ctx.profile,
    }),
});

const register_close_input = z.object({
  session_id: identifier,
  closing_cash: money.min(0).optional(),
});

registerCapability({
  id: "commerce.register.close",
  title: "Close a register session",
  description: "Count cash, reconcile expected cash and close the session.",
  pack: "commerce",
  input: register_close_input,
  output: row,
  collections: ["pos_register_sessions"],
  writes: true,
  transaction: false,
  audit: true,
  validateProfile: assert_valid_commerce_profile,
  run: async (ctx, input) =>
    commerce_register_close({
      principal: ctx.principal,
      sessionId: input.session_id,
      closingCash: input.closing_cash ?? 0,
      profile: ctx.profile,
    }),
});

const cash_movement_input = z.object({
  session_id: identifier,
  type: z.enum(["in", "out"]),
  amount: money.positive(),
  reason: z.string().optional(),
});

registerCapability({
  id: "commerce.register.cash_movement",
  title: "Record a cash movement",
  description: "Add a cash-in or cash-out entry to an open register session.",
  pack: "commerce",
  input: cash_movement_input,
  output: row,
  collections: ["pos_cash_movements"],
  writes: true,
  transaction: false,
  audit: true,
  validateProfile: assert_valid_commerce_profile,
  run: async (ctx, input) =>
    commerce_cash_movement({
      principal: ctx.principal,
      sessionId: input.session_id,
      type: input.type,
      amount: input.amount,
      reason: input.reason ?? "",
      profile: ctx.profile,
    }),
});

const refund_input = z.object({
  sale_id: identifier,
  reason: z.string().optional(),
  refund_method: z.string().optional(),
  lines: z
    .array(
      z.object({
        line_id: identifier,
        quantity: z.coerce.number().positive(),
      })
    )
    .optional(),
});

registerCapability({
  id: "commerce.refund",
  title: "Refund a sale",
  description:
    "Reverse a paid sale, restock its lines, write the return and refund payment.",
  pack: "commerce",
  inputFields: [
    { key: "sale_id", label: "Sale", type: "relation", required: true },
    { key: "reason", label: "Reason", type: "text" },
    { key: "refund_method", label: "Refund method", type: "text" },
    { key: "lines", label: "Lines", type: "json" },
  ],
  input: refund_input,
  output: row,
  collections: [
    "pos_returns",
    "pos_payments",
    "pos_sales",
    "pos_stock_movements",
  ],
  writes: true,
  transaction: false,
  audit: true,
  validateProfile: assert_valid_commerce_profile,
  run: async (ctx, input) =>
    commerce_return({
      principal: ctx.principal,
      saleId: input.sale_id,
      reason: input.reason ?? "",
      refundMethod: input.refund_method ?? "cash",
      lines: input.lines?.map((line) => ({
        line_id: line.line_id,
        quantity: line.quantity,
      })),
      profile: ctx.profile,
    }),
});

const register_state_input = z.object({
  register_id: optional_identifier,
  store_id: optional_identifier,
});

registerCapability({
  id: "commerce.register.state",
  title: "Read register state",
  description: "List registers with their open sessions and cash summaries.",
  pack: "commerce",
  input: register_state_input,
  output: z.unknown(),
  collections: [
    "pos_registers",
    "pos_register_sessions",
    "pos_payments",
    "pos_cash_movements",
  ],
  writes: false,
  transaction: false,
  audit: false,
  run: async (ctx, input) =>
    commerce_register_state({
      principal: ctx.principal,
      registerId: input.register_id ?? null,
      storeId: input.store_id ?? null,
      profile: ctx.profile,
    }),
});
