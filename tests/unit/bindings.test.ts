import { describe, expect, it } from "vitest";
import {
  evaluate_expression,
  render_binding,
  resolve_bindings,
} from "@/modules/app_runtime/bindings";

describe("app bindings", () => {
  const scope = {
    user: { email: "ada@example.com", name: "Ada" },
    queries: { invoices: { total: 4, rows: [{ id: 1 }] } },
  };

  it("evaluates scoped expressions", () => {
    expect(evaluate_expression("user.email", scope)).toBe("ada@example.com");
    expect(evaluate_expression("queries.invoices.total", scope)).toBe(4);
  });

  it("renders filters", () => {
    expect(render_binding("Hi {{ user.name | upper }}", scope)).toBe("Hi ADA");
  });

  it("preserves structured values", () => {
    expect(resolve_bindings({ rows: "{{ queries.invoices.rows }}" }, scope)).toEqual({
      rows: [{ id: 1 }],
    });
  });
});
