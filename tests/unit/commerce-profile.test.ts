import { describe, expect, it } from "vitest";
import {
  DEFAULT_COMMERCE_PROFILE,
  resolve_commerce_profile,
} from "../../src/modules/app_runtime/commerce/profile";
import {
  cart_lines,
  cart_totals,
} from "../../src/modules/app_runtime/views/cart";

describe("commerce profile", () => {
  it("defaults to the shipped pos_* collections", () => {
    const profile = resolve_commerce_profile({});
    expect(profile.products).toBe("pos_products");
    expect(profile.sales).toBe("pos_sales");
    expect(profile.product.price).toBe("price");
  });

  it("merges a partial profile without dropping sibling fields", () => {
    const profile = resolve_commerce_profile({
      products: "shop_items",
      product: { name: "title", price: "amount" },
      currency: "eur",
    });
    expect(profile.products).toBe("shop_items");
    expect(profile.product.name).toBe("title");
    expect(profile.product.price).toBe("amount");
    expect(profile.product.stock).toBe("stock");
    expect(profile.currency).toBe("EUR");
  });

  it("accepts a JSON string and ignores unknown keys", () => {
    const profile = resolve_commerce_profile(
      JSON.stringify({ sales: "orders", unknown: "ignored" })
    );
    expect(profile.sales).toBe("orders");
    expect("unknown" in profile).toBe(false);
  });

  it("falls back to the defaults for invalid JSON", () => {
    expect(resolve_commerce_profile("{nope")).toEqual(DEFAULT_COMMERCE_PROFILE);
  });
});

describe("cart totals", () => {
  const lines = [
    {
      product_id: "1",
      name: "Coffee",
      price: 3.5,
      quantity: 2,
      tax_rate: 0,
      stock: 10,
      image: "",
    },
    {
      product_id: "2",
      name: "Sandwich",
      price: 5,
      quantity: 1,
      tax_rate: 10,
      stock: 4,
      image: "",
    },
  ];

  it("sums subtotal, tax, discount and total", () => {
    const totals = cart_totals(cart_lines(lines), "2");
    expect(totals.quantity).toBe(3);
    expect(totals.subtotal).toBe(12);
    expect(totals.tax).toBe(0.5);
    expect(totals.discount).toBe(2);
    expect(totals.total).toBe(10.5);
  });

  it("clamps the discount to the subtotal", () => {
    const totals = cart_totals(cart_lines(lines), 100);
    expect(totals.discount).toBe(12);
    expect(totals.total).toBe(0.5);
  });

  it("drops zero-quantity lines and parses JSON state", () => {
    const parsed = cart_lines(
      JSON.stringify([...lines, { ...lines[0], quantity: 0 }])
    );
    expect(parsed).toHaveLength(2);
  });
});
