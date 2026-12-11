import assert from "node:assert/strict";
import {
  compute_record_formulas,
  evaluate_formula,
  formula_identifiers,
  validate_formula,
} from "../src/modules/cms/cms-formula";

const scope = {
  total: 100,
  paid: 40,
  first_name: "Ada",
  last_name: "Lovelace",
  price: 12.5,
  qty: 3,
  start_date: "2026-01-01",
  end_date: "2026-01-10",
  active: true,
  lines: [
    { description: "Setup", amount: 30 },
    { description: "Support", amount: 20 },
  ],
};

assert.equal(evaluate_formula("IF(total > paid, total - paid, 0)", scope), 60);
assert.equal(
  evaluate_formula('CONCAT(first_name, " ", last_name)', scope),
  "Ada Lovelace"
);
assert.equal(evaluate_formula("ROUND(price * qty, 2)", scope), 37.5);
assert.equal(
  evaluate_formula('DATEDIFF("days", start_date, end_date)', scope),
  9
);
assert.equal(evaluate_formula('DATEADD("days", 5, start_date)', scope), "2026-01-06");
assert.equal(evaluate_formula("AND(active, total >= 100)", scope), true);
assert.equal(evaluate_formula("COALESCE(missing, 'fallback')", scope), "fallback");
assert.equal(evaluate_formula("SUM(lines.amount)", scope), 50);
assert.equal(evaluate_formula("AVG(lines.amount)", scope), 25);
assert.equal(evaluate_formula("COUNT(lines.amount)", scope), 2);
assert.deepEqual(formula_identifiers("total - paid + ROUND(price, 2)"), [
  "total",
  "paid",
  "price",
]);
assert.throws(() => validate_formula("total - missing", ["total", "paid"]));

const row = compute_record_formulas(
  [
    {
      name: "balance",
      type: "alias",
      interface: "formula",
      options: { expression: "total - paid", outputType: "decimal" },
    },
    {
      name: "label",
      type: "alias",
      interface: "formula",
      options: {
        expression: 'CONCAT(first_name, " ", last_name)',
        outputType: "string",
      },
    },
    {
      name: "status",
      type: "alias",
      interface: "formula",
      options: {
        expression: "IF(balance > 0, \"open\", \"paid\")",
        outputType: "string",
      },
    },
  ],
  scope
);

assert.equal(row.balance, 60);
assert.equal(row.label, "Ada Lovelace");
assert.equal(row.status, "open");

console.log("formula checks passed");
