/**
 * Safe formula evaluation for computed CMS fields.
 *
 * Formulas are parsed into a small AST and evaluated against a scope of field
 * values. There is no `eval`, no `new Function`, and no access to globals.
 * The same module is safe to import from the server and the client.
 */

export type FormulaValue = string | number | boolean | null;
export type FormulaScope = Record<string, unknown>;

export class FormulaError extends Error {
  readonly position: number;

  constructor(message: string, position = 0) {
    super(message);
    this.name = "FormulaError";
    this.position = position;
  }
}

const MAX_EXPRESSION_LENGTH = 2_000;
const MAX_NODES = 500;
const MAX_DEPTH = 48;

type TokenType =
  | "number"
  | "string"
  | "identifier"
  | "operator"
  | "punctuation"
  | "eof";

interface Token {
  type: TokenType;
  value: string;
  position: number;
}

type Node =
  | { type: "literal"; value: FormulaValue }
  | { type: "identifier"; name: string }
  | { type: "unary"; operator: string; operand: Node }
  | { type: "binary"; operator: string; left: Node; right: Node }
  | { type: "call"; name: string; args: Node[] }
  | { type: "member"; object: Node; property: string };

const OPERATORS = [
  "==",
  "!=",
  "<>",
  ">=",
  "<=",
  "&&",
  "||",
  "=",
  ">",
  "<",
  "+",
  "-",
  "*",
  "/",
  "%",
  "!",
] as const;

const PUNCTUATION = new Set(["(", ")", ",", "."]);

function isDigit(character: string): boolean {
  return character >= "0" && character <= "9";
}

function isIdentifierStart(character: string): boolean {
  return /[A-Za-z_]/.test(character);
}

function isIdentifierPart(character: string): boolean {
  return /[A-Za-z0-9_]/.test(character);
}

function tokenize(expression: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < expression.length) {
    const character = expression[index];

    if (/\s/.test(character)) {
      index += 1;
      continue;
    }

    if (character === '"' || character === "'") {
      const quote = character;
      const start = index;
      index += 1;
      let value = "";
      let closed = false;
      while (index < expression.length) {
        const current = expression[index];
        if (current === "\\") {
          const escaped = expression[index + 1];
          if (escaped === undefined) {
            throw new FormulaError("A string ends with an escape character.", index);
          }
          value +=
            escaped === "n"
              ? "\n"
              : escaped === "t"
                ? "\t"
                : escaped === "r"
                  ? "\r"
                  : escaped;
          index += 2;
          continue;
        }
        if (current === quote) {
          closed = true;
          index += 1;
          break;
        }
        value += current;
        index += 1;
      }
      if (!closed) {
        throw new FormulaError("A string is not closed.", start);
      }
      tokens.push({ type: "string", value, position: start });
      continue;
    }

    if (isDigit(character) || (character === "." && isDigit(expression[index + 1]))) {
      const start = index;
      let value = "";
      let hasDot = false;
      while (index < expression.length) {
        const current = expression[index];
        if (isDigit(current)) {
          value += current;
          index += 1;
          continue;
        }
        if (current === "." && !hasDot) {
          hasDot = true;
          value += current;
          index += 1;
          continue;
        }
        if ((current === "e" || current === "E") && index + 1 < expression.length) {
          const next = expression[index + 1];
          const after = expression[index + 2];
          if (isDigit(next) || ((next === "+" || next === "-") && isDigit(after))) {
            value += current;
            index += 1;
            if (expression[index] === "+" || expression[index] === "-") {
              value += expression[index];
              index += 1;
            }
            while (index < expression.length && isDigit(expression[index])) {
              value += expression[index];
              index += 1;
            }
            break;
          }
        }
        break;
      }
      tokens.push({ type: "number", value, position: start });
      continue;
    }

    if (isIdentifierStart(character)) {
      const start = index;
      let value = "";
      while (index < expression.length && isIdentifierPart(expression[index])) {
        value += expression[index];
        index += 1;
      }
      tokens.push({ type: "identifier", value, position: start });
      continue;
    }

    const operator = OPERATORS.find((candidate) =>
      expression.startsWith(candidate, index)
    );
    if (operator) {
      tokens.push({ type: "operator", value: operator, position: index });
      index += operator.length;
      continue;
    }

    if (PUNCTUATION.has(character)) {
      tokens.push({ type: "punctuation", value: character, position: index });
      index += 1;
      continue;
    }

    throw new FormulaError(`Unexpected character '${character}'.`, index);
  }

  tokens.push({ type: "eof", value: "", position: expression.length });
  return tokens;
}

class Parser {
  private readonly tokens: Token[];
  private index = 0;
  private nodeCount = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): Node {
    const node = this.parseOr(0);
    this.expect("eof");
    return node;
  }

  private current(): Token {
    return this.tokens[this.index];
  }

  private advance(): Token {
    const token = this.tokens[this.index];
    this.index += 1;
    return token;
  }

  private match(type: TokenType, value?: string): boolean {
    const token = this.current();
    return token.type === type && (value === undefined || token.value === value);
  }

  private consume(type: TokenType, value?: string): Token | null {
    if (this.match(type, value)) return this.advance();
    return null;
  }

  private expect(type: TokenType, value?: string): Token {
    const token = this.consume(type, value);
    if (!token) {
      const current = this.current();
      throw new FormulaError(
        `Expected ${value ?? type}, found '${current.value || "end of formula"}'.`,
        current.position
      );
    }
    return token;
  }

  private node(node: Node, depth: number): Node {
    if (depth > MAX_DEPTH) {
      throw new FormulaError("The formula is nested too deeply.", this.current().position);
    }
    this.nodeCount += 1;
    if (this.nodeCount > MAX_NODES) {
      throw new FormulaError("The formula is too complex.", this.current().position);
    }
    return node;
  }

  private parseOr(depth: number): Node {
    let left = this.parseAnd(depth + 1);
    while (this.match("operator", "||")) {
      this.advance();
      const right = this.parseAnd(depth + 1);
      left = this.node({ type: "binary", operator: "||", left, right }, depth);
    }
    return left;
  }

  private parseAnd(depth: number): Node {
    let left = this.parseEquality(depth + 1);
    while (this.match("operator", "&&")) {
      this.advance();
      const right = this.parseEquality(depth + 1);
      left = this.node({ type: "binary", operator: "&&", left, right }, depth);
    }
    return left;
  }

  private parseEquality(depth: number): Node {
    let left = this.parseComparison(depth + 1);
    while (
      this.match("operator", "==") ||
      this.match("operator", "=") ||
      this.match("operator", "!=") ||
      this.match("operator", "<>")
    ) {
      const operator = this.advance().value;
      const right = this.parseComparison(depth + 1);
      left = this.node(
        {
          type: "binary",
          operator: operator === "=" ? "==" : operator === "<>" ? "!=" : operator,
          left,
          right,
        },
        depth
      );
    }
    return left;
  }

  private parseComparison(depth: number): Node {
    let left = this.parseAdditive(depth + 1);
    while (
      this.match("operator", ">") ||
      this.match("operator", ">=") ||
      this.match("operator", "<") ||
      this.match("operator", "<=")
    ) {
      const operator = this.advance().value;
      const right = this.parseAdditive(depth + 1);
      left = this.node({ type: "binary", operator, left, right }, depth);
    }
    return left;
  }

  private parseAdditive(depth: number): Node {
    let left = this.parseMultiplicative(depth + 1);
    while (this.match("operator", "+") || this.match("operator", "-")) {
      const operator = this.advance().value;
      const right = this.parseMultiplicative(depth + 1);
      left = this.node({ type: "binary", operator, left, right }, depth);
    }
    return left;
  }

  private parseMultiplicative(depth: number): Node {
    let left = this.parseUnary(depth + 1);
    while (
      this.match("operator", "*") ||
      this.match("operator", "/") ||
      this.match("operator", "%")
    ) {
      const operator = this.advance().value;
      const right = this.parseUnary(depth + 1);
      left = this.node({ type: "binary", operator, left, right }, depth);
    }
    return left;
  }

  private parseUnary(depth: number): Node {
    if (
      this.match("operator", "!") ||
      this.match("operator", "-") ||
      this.match("operator", "+")
    ) {
      const operator = this.advance().value;
      const operand = this.parseUnary(depth + 1);
      return this.node({ type: "unary", operator, operand }, depth);
    }
    return this.parsePostfix(depth + 1);
  }

  private parsePostfix(depth: number): Node {
    let node = this.parsePrimary(depth + 1);
    while (this.match("punctuation", ".")) {
      this.advance();
      const property = this.expect("identifier");
      node = this.node(
        { type: "member", object: node, property: property.value },
        depth
      );
    }
    return node;
  }

  private parsePrimary(depth: number): Node {
    const token = this.current();

    if (token.type === "number") {
      this.advance();
      const value = Number(token.value);
      if (!Number.isFinite(value)) {
        throw new FormulaError(`Invalid number '${token.value}'.`, token.position);
      }
      return this.node({ type: "literal", value }, depth);
    }

    if (token.type === "string") {
      this.advance();
      return this.node({ type: "literal", value: token.value }, depth);
    }

    if (token.type === "identifier") {
      this.advance();
      const normalized = token.value.toLowerCase();
      if (normalized === "true") {
        return this.node({ type: "literal", value: true }, depth);
      }
      if (normalized === "false") {
        return this.node({ type: "literal", value: false }, depth);
      }
      if (normalized === "null" || normalized === "none") {
        return this.node({ type: "literal", value: null }, depth);
      }
      if (this.match("punctuation", "(")) {
        this.advance();
        const args: Node[] = [];
        if (!this.match("punctuation", ")")) {
          while (true) {
            args.push(this.parseOr(depth + 1));
            if (!this.match("punctuation", ",")) break;
            this.advance();
          }
        }
        this.expect("punctuation", ")");
        return this.node({ type: "call", name: token.value, args }, depth);
      }
      return this.node({ type: "identifier", name: token.value }, depth);
    }

    if (this.match("punctuation", "(")) {
      this.advance();
      const node = this.parseOr(depth + 1);
      this.expect("punctuation", ")");
      return node;
    }

    throw new FormulaError(
      `Unexpected token '${token.value || "end of formula"}'.`,
      token.position
    );
  }
}

function isTruthy(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0 && !Number.isNaN(value);
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized !== "" && normalized !== "0" && normalized !== "false";
  }
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function isNumeric(value: unknown): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string" && value.trim() !== "") {
    return Number.isFinite(Number(value));
  }
  return false;
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function valuesEqual(left: unknown, right: unknown): boolean {
  if (left === null || left === undefined) {
    return right === null || right === undefined || right === "";
  }
  if (right === null || right === undefined) return left === "";
  if (typeof left === "boolean" || typeof right === "boolean") {
    return isTruthy(left) === isTruthy(right);
  }
  if (isNumeric(left) && isNumeric(right)) {
    return Number(left) === Number(right);
  }
  return toText(left) === toText(right);
}

function compareValues(left: unknown, right: unknown): number {
  if (isNumeric(left) && isNumeric(right)) {
    return Number(left) - Number(right);
  }
  const leftText = toText(left);
  const rightText = toText(right);
  return leftText === rightText ? 0 : leftText < rightText ? -1 : 1;
}

function flattenNumbers(values: unknown[]): number[] {
  const result: number[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (value === null || value === undefined || value === "") return;
    const number = Number(value);
    if (Number.isFinite(number)) result.push(number);
  };
  for (const value of values) visit(value);
  return result;
}

function toDate(value: unknown): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new FormulaError("Invalid date.");
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  throw new FormulaError("A valid date is required.");
}

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function isoDateTime(value: Date): string {
  return value.toISOString();
}

function addDate(value: Date, unit: string, amount: number): Date {
  const next = new Date(value.getTime());
  const normalized = unit.toLowerCase();
  if (normalized === "day" || normalized === "days") {
    next.setUTCDate(next.getUTCDate() + amount);
    return next;
  }
  if (normalized === "week" || normalized === "weeks") {
    next.setUTCDate(next.getUTCDate() + amount * 7);
    return next;
  }
  if (normalized === "month" || normalized === "months") {
    next.setUTCMonth(next.getUTCMonth() + amount);
    return next;
  }
  if (normalized === "year" || normalized === "years") {
    next.setUTCFullYear(next.getUTCFullYear() + amount);
    return next;
  }
  if (normalized === "hour" || normalized === "hours") {
    next.setUTCHours(next.getUTCHours() + amount);
    return next;
  }
  if (normalized === "minute" || normalized === "minutes") {
    next.setUTCMinutes(next.getUTCMinutes() + amount);
    return next;
  }
  if (normalized === "second" || normalized === "seconds") {
    next.setUTCSeconds(next.getUTCSeconds() + amount);
    return next;
  }
  throw new FormulaError(`Unsupported date unit '${unit}'.`);
}

function diffDates(left: Date, right: Date, unit: string): number {
  const normalized = unit.toLowerCase();
  if (normalized === "second" || normalized === "seconds") {
    return Math.trunc((right.getTime() - left.getTime()) / 1_000);
  }
  if (normalized === "minute" || normalized === "minutes") {
    return Math.trunc((right.getTime() - left.getTime()) / 60_000);
  }
  if (normalized === "hour" || normalized === "hours") {
    return Math.trunc((right.getTime() - left.getTime()) / 3_600_000);
  }
  if (normalized === "day" || normalized === "days") {
    return Math.trunc((right.getTime() - left.getTime()) / 86_400_000);
  }
  if (normalized === "week" || normalized === "weeks") {
    return Math.trunc((right.getTime() - left.getTime()) / (86_400_000 * 7));
  }
  if (normalized === "month" || normalized === "months") {
    return (
      (right.getUTCFullYear() - left.getUTCFullYear()) * 12 +
      (right.getUTCMonth() - left.getUTCMonth())
    );
  }
  if (normalized === "year" || normalized === "years") {
    return right.getUTCFullYear() - left.getUTCFullYear();
  }
  throw new FormulaError(`Unsupported date unit '${unit}'.`);
}

function memberValue(object: unknown, property: string): unknown {
  if (object === null || object === undefined) return null;
  if (Array.isArray(object)) {
    if (property === "length") return object.length;
    const index = Number(property);
    if (Number.isInteger(index) && index >= 0 && index < object.length) {
      return object[index];
    }
    // Array projection: lines.amount -> [line.amount, ...]. This lets SUM(),
    // AVG(), MIN(), MAX() and COUNT() work on child-table rows.
    return object.map((entry) => memberValue(entry, property));
  }
  if (typeof object === "object") {
    return (object as Record<string, unknown>)[property] ?? null;
  }
  return null;
}

function evaluateNode(
  node: Node,
  scope: FormulaScope,
  depth = 0
): unknown {
  if (depth > MAX_DEPTH) {
    throw new FormulaError("The formula is nested too deeply.");
  }

  switch (node.type) {
    case "literal":
      return node.value;

    case "identifier": {
      if (Object.prototype.hasOwnProperty.call(scope, node.name)) {
        return scope[node.name];
      }
      // Unknown fields resolve to null at runtime. Saving a field validates
      // references, so this is only a safety net for schema drift.
      return null;
    }

    case "member":
      return memberValue(evaluateNode(node.object, scope, depth + 1), node.property);

    case "unary": {
      const value = evaluateNode(node.operand, scope, depth + 1);
      if (node.operator === "!") return !isTruthy(value);
      if (node.operator === "-") return -toNumber(value);
      if (node.operator === "+") return toNumber(value);
      throw new FormulaError(`Unsupported unary operator '${node.operator}'.`);
    }

    case "binary": {
      if (node.operator === "&&") {
        return isTruthy(evaluateNode(node.left, scope, depth + 1)) &&
          isTruthy(evaluateNode(node.right, scope, depth + 1));
      }
      if (node.operator === "||") {
        return isTruthy(evaluateNode(node.left, scope, depth + 1)) ||
          isTruthy(evaluateNode(node.right, scope, depth + 1));
      }

      const left = evaluateNode(node.left, scope, depth + 1);
      const right = evaluateNode(node.right, scope, depth + 1);

      switch (node.operator) {
        case "+":
          if (typeof left === "string" || typeof right === "string") {
            return toText(left) + toText(right);
          }
          return toNumber(left) + toNumber(right);
        case "-":
          return toNumber(left) - toNumber(right);
        case "*":
          return toNumber(left) * toNumber(right);
        case "/": {
          const divisor = toNumber(right);
          if (divisor === 0) throw new FormulaError("Division by zero.");
          return toNumber(left) / divisor;
        }
        case "%": {
          const divisor = toNumber(right);
          if (divisor === 0) throw new FormulaError("Division by zero.");
          return toNumber(left) % divisor;
        }
        case "==":
          return valuesEqual(left, right);
        case "!=":
          return !valuesEqual(left, right);
        case ">":
          return compareValues(left, right) > 0;
        case ">=":
          return compareValues(left, right) >= 0;
        case "<":
          return compareValues(left, right) < 0;
        case "<=":
          return compareValues(left, right) <= 0;
        default:
          throw new FormulaError(`Unsupported operator '${node.operator}'.`);
      }
    }

    case "call":
      return evaluateCall(node, scope, depth + 1);
  }
}

function evaluateCall(
  node: Extract<Node, { type: "call" }>,
  scope: FormulaScope,
  depth: number
): unknown {
  const name = node.name.toLowerCase();
  const args = node.args;

  if (name === "if") {
    if (args.length < 2) throw new FormulaError("IF needs at least two arguments.");
    const condition = evaluateNode(args[0], scope, depth);
    if (isTruthy(condition)) {
      return args[1] ? evaluateNode(args[1], scope, depth) : null;
    }
    return args[2] ? evaluateNode(args[2], scope, depth) : null;
  }

  if (name === "and") {
    if (args.length === 0) return true;
    return args.every((arg) => isTruthy(evaluateNode(arg, scope, depth)));
  }

  if (name === "or") {
    if (args.length === 0) return false;
    return args.some((arg) => isTruthy(evaluateNode(arg, scope, depth)));
  }

  if (name === "not") {
    if (args.length !== 1) throw new FormulaError("NOT needs one argument.");
    return !isTruthy(evaluateNode(args[0], scope, depth));
  }

  const values = args.map((arg) => evaluateNode(arg, scope, depth));

  switch (name) {
    case "coalesce":
    case "ifnull":
      for (const value of values) {
        if (value !== null && value !== undefined && value !== "") return value;
      }
      return null;

    case "sum": {
      const numbers = flattenNumbers(values);
      return numbers.reduce((total, value) => total + value, 0);
    }
    case "avg":
    case "average": {
      const numbers = flattenNumbers(values);
      return numbers.length === 0
        ? null
        : numbers.reduce((total, value) => total + value, 0) / numbers.length;
    }
    case "min": {
      const numbers = flattenNumbers(values);
      if (numbers.length === 0) {
        const textValues = values.filter((value) => value !== null && value !== undefined);
        if (textValues.length === 0) return null;
        return textValues.reduce((left, right) =>
          compareValues(left, right) <= 0 ? left : right
        );
      }
      return Math.min(...numbers);
    }
    case "max": {
      const numbers = flattenNumbers(values);
      if (numbers.length === 0) {
        const textValues = values.filter((value) => value !== null && value !== undefined);
        if (textValues.length === 0) return null;
        return textValues.reduce((left, right) =>
          compareValues(left, right) >= 0 ? left : right
        );
      }
      return Math.max(...numbers);
    }
    case "count": {
      if (values.length === 1 && Array.isArray(values[0])) return values[0].length;
      return values.filter((value) => value !== null && value !== undefined && value !== "").length;
    }
    case "round": {
      const value = toNumber(values[0]);
      const digits = Math.max(0, Math.min(10, Math.trunc(toNumber(values[1], 0))));
      const factor = 10 ** digits;
      return Math.round(value * factor) / factor;
    }
    case "abs":
      return Math.abs(toNumber(values[0]));
    case "ceil":
    case "ceiling":
      return Math.ceil(toNumber(values[0]));
    case "floor":
      return Math.floor(toNumber(values[0]));
    case "power":
    case "pow":
      return toNumber(values[0]) ** toNumber(values[1]);
    case "sqrt":
      return Math.sqrt(toNumber(values[0]));
    case "concat":
      return values.map((value) => toText(value)).join("");
    case "upper":
    case "uppercase":
      return toText(values[0]).toUpperCase();
    case "lower":
    case "lowercase":
      return toText(values[0]).toLowerCase();
    case "len":
    case "length":
      return toText(values[0]).length;
    case "trim":
      return toText(values[0]).trim();
    case "text":
    case "string":
      return toText(values[0]);
    case "number":
      return toNumber(values[0]);
    case "boolean":
    case "bool":
      return isTruthy(values[0]);
    case "today":
      return isoDate(new Date());
    case "now":
      return isoDateTime(new Date());
    case "year":
      return toDate(values[0]).getUTCFullYear();
    case "month":
      return toDate(values[0]).getUTCMonth() + 1;
    case "day":
      return toDate(values[0]).getUTCDate();
    case "date":
      return isoDate(toDate(values[0]));
    case "datetime":
      return isoDateTime(toDate(values[0]));
    case "format_date": {
      const date = toDate(values[0]);
      const style = toText(values[1]).toLowerCase();
      if (style === "datetime") return isoDateTime(date);
      return isoDate(date);
    }
    case "datediff": {
      const unit = toText(values[0]);
      return diffDates(toDate(values[1]), toDate(values[2]), unit);
    }
    case "dateadd": {
      const unit = toText(values[0]);
      const amount = Math.trunc(toNumber(values[1]));
      return isoDate(addDate(toDate(values[2]), unit, amount));
    }
    default:
      throw new FormulaError(`Unknown function '${node.name}'.`);
  }
}

function parseFormula(expression: string): Node {
  const trimmed = expression.trim();
  if (trimmed === "") throw new FormulaError("The formula is empty.");
  if (trimmed.length > MAX_EXPRESSION_LENGTH) {
    throw new FormulaError(`The formula cannot exceed ${MAX_EXPRESSION_LENGTH} characters.`);
  }
  return new Parser(tokenize(trimmed)).parse();
}

/** Evaluate a formula against a flat scope of field values. */
export function evaluate_formula(
  expression: string,
  scope: FormulaScope
): FormulaValue {
  const result = evaluateNode(parseFormula(expression), scope);
  if (result === null || result === undefined) return null;
  if (result instanceof Date) return isoDateTime(result);
  if (typeof result === "string" || typeof result === "boolean") return result;
  if (typeof result === "number") {
    if (!Number.isFinite(result)) return null;
    return result;
  }
  if (Array.isArray(result) || typeof result === "object") {
    try {
      return JSON.stringify(result);
    } catch {
      return null;
    }
  }
  return String(result);
}

/** Field identifiers referenced by a formula, excluding function names. */
export function formula_identifiers(expression: string): string[] {
  const identifiers = new Set<string>();
  const visit = (node: Node) => {
    switch (node.type) {
      case "identifier":
        identifiers.add(node.name);
        return;
      case "unary":
        visit(node.operand);
        return;
      case "binary":
        visit(node.left);
        visit(node.right);
        return;
      case "call":
        for (const arg of node.args) visit(arg);
        return;
      case "member":
        visit(node.object);
        return;
      case "literal":
        return;
    }
  };
  visit(parseFormula(expression));
  return [...identifiers];
}

/** Validate a formula and its field references before saving a field. */
export function validate_formula(
  expression: string,
  fieldNames: Iterable<string>
): void {
  const known = new Set(fieldNames);
  for (const identifier of formula_identifiers(expression)) {
    if (!known.has(identifier)) {
      throw new FormulaError(`Unknown field '${identifier}'.`);
    }
  }
}

function convert_output(value: FormulaValue, outputType: string): FormulaValue {
  if (value === null) return null;
  switch (outputType) {
    case "integer": {
      const number = Number(value);
      return Number.isFinite(number) ? Math.trunc(number) : null;
    }
    case "decimal": {
      const number = Number(value);
      return Number.isFinite(number) ? number : null;
    }
    case "boolean":
      return isTruthy(value);
    case "datetime": {
      try {
        return isoDateTime(toDate(value));
      } catch {
        return null;
      }
    }
    case "string":
      return toText(value);
    default:
      return value;
  }
}

/**
 * Compute every formula field on a row. Dependencies are resolved in passes so
 * a formula can reference another formula; cycles resolve to null.
 */
export function compute_record_formulas(
  fields: Array<{
    name: string;
    type: string;
    interface: string;
    options?: Record<string, unknown>;
  }>,
  row: Record<string, unknown>
): Record<string, unknown> {
  const computed = fields.filter(
    (field) => field.interface === "formula" && field.type === "alias"
  );
  if (computed.length === 0) return row;

  const result: Record<string, unknown> = { ...row };
  const pending = new Map(
    computed.map((field) => [
      field.name,
      {
        field,
        expression: String(field.options?.expression ?? field.options?.formula ?? ""),
        outputType: String(field.options?.outputType ?? field.options?.output_type ?? "decimal"),
      },
    ])
  );

  const resolved = new Set<string>();
  let progress = true;

  while (pending.size > 0 && progress) {
    progress = false;
    for (const [name, entry] of [...pending.entries()]) {
      if (entry.expression.trim() === "") {
        result[name] = null;
        pending.delete(name);
        resolved.add(name);
        progress = true;
        continue;
      }
      let dependencies: string[] = [];
      try {
        dependencies = formula_identifiers(entry.expression).filter((identifier) =>
          pending.has(identifier) && identifier !== name
        );
      } catch {
        result[name] = null;
        pending.delete(name);
        resolved.add(name);
        progress = true;
        continue;
      }
      if (dependencies.some((dependency) => !resolved.has(dependency))) {
        continue;
      }
      try {
        const value = evaluate_formula(entry.expression, result);
        result[name] = convert_output(value, entry.outputType);
      } catch {
        result[name] = null;
      }
      pending.delete(name);
      resolved.add(name);
      progress = true;
    }
  }

  for (const name of pending.keys()) {
    result[name] = null;
  }

  return result;
}
