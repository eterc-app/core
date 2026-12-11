import { describe, expect, it } from "vitest";
import { evaluate_formula } from "@/modules/cms/cms-formula";

describe("formula engine", () => {
  it("evaluates arithmetic and functions", () => {
    expect(evaluate_formula("amount - paid", { amount: 100, paid: 40 })).toBe(60);
    expect(evaluate_formula('IF(balance > 0, "open", "paid")', { balance: 0 })).toBe(
      "paid"
    );
  });

  it("supports array projection", () => {
    expect(
      evaluate_formula("SUM(lines.amount)", {
        lines: [{ amount: 10 }, { amount: 15 }],
      })
    ).toBe(25);
  });
});
