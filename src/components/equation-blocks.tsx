import { useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import styled from "styled-components";
import katex from "katex";
import type { MarkdownPatcher } from "./markdown-toolbar";
import { useLanguage } from "../language";

type BinOp = "+" | "-" | "\\times" | "\\div" | "\\cdot" | "\\pm";
type RelOp = "=" | "\\neq" | "\\le" | "\\ge" | "<" | ">" | "\\approx" | "\\in" | "\\to";
type Fence = "()" | "[]" | "\\{\\}";
type Accent = "hat" | "bar" | "vec";
type BigOp = "sum" | "prod" | "int";

type Expr =
  | { id: string; kind: "num"; value: string }
  | { id: string; kind: "sym"; name: string; editable?: boolean }
  | { id: string; kind: "text"; value: string }
  | { id: string; kind: "bb"; letter: string }
  | { id: string; kind: "let"; name: string; body: Expr | null }
  | { id: string; kind: "use"; refId: string; name: string }
  | { id: string; kind: "bin"; op: BinOp; left: Expr | null; right: Expr | null }
  | { id: string; kind: "rel"; op: RelOp; left: Expr | null; right: Expr | null }
  | { id: string; kind: "frac"; num: Expr | null; den: Expr | null }
  | { id: string; kind: "pow"; base: Expr | null; exp: Expr | null }
  | { id: string; kind: "sub"; base: Expr | null; sub: Expr | null }
  | { id: string; kind: "sqrt"; body: Expr | null }
  | { id: string; kind: "group"; fence: Fence; body: Expr | null }
  | { id: string; kind: "call"; name: string; arg: Expr | null }
  | { id: string; kind: "juxt"; left: Expr | null; right: Expr | null }
  | { id: string; kind: "abs"; body: Expr | null }
  | { id: string; kind: "fact"; body: Expr | null }
  | { id: string; kind: "accent"; accent: Accent; body: Expr | null }
  | { id: string; kind: "big"; op: BigOp; sub: Expr | null; sup: Expr | null; body: Expr | null }
  | { id: string; kind: "lim"; approach: Expr | null; body: Expr | null };

type PaletteItem = {
  id: string;
  label: string;
  group: string;
  color: string;
  create: () => Expr;
};

const VALUE = "#2e7d4f";
const COMBINE = "#2f6fad";
const CALL = "#c47a2c";
const LET = "#c45c26";
const STYLE = "#6d4c9a";
const BIG = "#8a3d6b";

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function sym(name: string, editable = false): Expr {
  return { id: uid(), kind: "sym", name, editable };
}

const PALETTE: PaletteItem[] = [
  { id: "let", label: "Let … be", group: "Define", color: LET, create: () => ({ id: uid(), kind: "let", name: "equation", body: null }) },
  { id: "use", label: "equation", group: "Define", color: LET, create: () => ({ id: uid(), kind: "use", refId: "", name: "" }) },
  { id: "num", label: "123", group: "Values", color: VALUE, create: () => ({ id: uid(), kind: "num", value: "1" }) },
  { id: "var", label: "letter", group: "Values", color: VALUE, create: () => sym("x", true) },
  { id: "text", label: "text", group: "Values", color: STYLE, create: () => ({ id: uid(), kind: "text", value: "label" }) },
  { id: "bb", label: "𝔹", group: "Values", color: STYLE, create: () => ({ id: uid(), kind: "bb", letter: "R" }) },
  { id: "bbR", label: "ℝ", group: "Values", color: STYLE, create: () => ({ id: uid(), kind: "bb", letter: "R" }) },
  { id: "bbN", label: "ℕ", group: "Values", color: STYLE, create: () => ({ id: uid(), kind: "bb", letter: "N" }) },
  { id: "bbZ", label: "ℤ", group: "Values", color: STYLE, create: () => ({ id: uid(), kind: "bb", letter: "Z" }) },
  { id: "bbQ", label: "ℚ", group: "Values", color: STYLE, create: () => ({ id: uid(), kind: "bb", letter: "Q" }) },
  { id: "bbC", label: "ℂ", group: "Values", color: STYLE, create: () => ({ id: uid(), kind: "bb", letter: "C" }) },
  { id: "pi", label: "π", group: "Values", color: VALUE, create: () => sym("\\pi") },
  { id: "e", label: "e", group: "Values", color: VALUE, create: () => sym("e") },
  { id: "inf", label: "∞", group: "Values", color: VALUE, create: () => sym("\\infty") },
  ...["x", "y", "z", "n", "a", "b", "i", "k", "t", "u"].map((name) => ({
    id: name,
    label: name,
    group: "Letters",
    color: VALUE,
    create: () => sym(name, true),
  })),
  ...[
    ["alpha", "α", "\\alpha"],
    ["beta", "β", "\\beta"],
    ["gamma", "γ", "\\gamma"],
    ["theta", "θ", "\\theta"],
    ["lambda", "λ", "\\lambda"],
    ["mu", "μ", "\\mu"],
    ["sigma", "σ", "\\sigma"],
    ["phi", "φ", "\\phi"],
  ].map(([id, label, name]) => ({
    id,
    label,
    group: "Letters",
    color: VALUE,
    create: () => sym(name),
  })),
  { id: "add", label: "+", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "bin", op: "+", left: null, right: null }) },
  { id: "minus", label: "−", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "bin", op: "-", left: null, right: null }) },
  { id: "mul", label: "×", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "bin", op: "\\times", left: null, right: null }) },
  { id: "cdot", label: "·", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "bin", op: "\\cdot", left: null, right: null }) },
  { id: "div", label: "÷", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "bin", op: "\\div", left: null, right: null }) },
  { id: "pm", label: "±", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "bin", op: "\\pm", left: null, right: null }) },
  { id: "juxt", label: "xy", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "juxt", left: null, right: null }) },
  { id: "pow", label: "xⁿ", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "pow", base: null, exp: null }) },
  { id: "sub", label: "xₙ", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "sub", base: null, sub: null }) },
  { id: "frac", label: "a/b", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "frac", num: null, den: null }) },
  { id: "sqrt", label: "√", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "sqrt", body: null }) },
  { id: "paren", label: "( )", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "group", fence: "()", body: null }) },
  { id: "bracket", label: "[ ]", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "group", fence: "[]", body: null }) },
  { id: "brace", label: "{ }", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "group", fence: "\\{\\}", body: null }) },
  { id: "eq", label: "=", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "rel", op: "=", left: null, right: null }) },
  { id: "neq", label: "≠", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "rel", op: "\\neq", left: null, right: null }) },
  { id: "le", label: "≤", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "rel", op: "\\le", left: null, right: null }) },
  { id: "ge", label: "≥", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "rel", op: "\\ge", left: null, right: null }) },
  { id: "approx", label: "≈", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "rel", op: "\\approx", left: null, right: null }) },
  { id: "in", label: "∈", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "rel", op: "\\in", left: null, right: null }) },
  { id: "to", label: "→", group: "Combine", color: COMBINE, create: () => ({ id: uid(), kind: "rel", op: "\\to", left: null, right: null }) },
  { id: "sin", label: "sin", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "call", name: "sin", arg: null }) },
  { id: "cos", label: "cos", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "call", name: "cos", arg: null }) },
  { id: "tan", label: "tan", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "call", name: "tan", arg: null }) },
  { id: "log", label: "log", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "call", name: "log", arg: null }) },
  { id: "ln", label: "ln", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "call", name: "ln", arg: null }) },
  { id: "exp", label: "exp", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "call", name: "exp", arg: null }) },
  { id: "abs", label: "|x|", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "abs", body: null }) },
  { id: "fact", label: "n!", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "fact", body: null }) },
  { id: "hat", label: "x̂", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "accent", accent: "hat", body: null }) },
  { id: "bar", label: "x̄", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "accent", accent: "bar", body: null }) },
  { id: "vec", label: "x⃗", group: "Functions", color: CALL, create: () => ({ id: uid(), kind: "accent", accent: "vec", body: null }) },
  { id: "sum", label: "Σ", group: "Big", color: BIG, create: () => ({ id: uid(), kind: "big", op: "sum", sub: null, sup: null, body: null }) },
  { id: "prod", label: "Π", group: "Big", color: BIG, create: () => ({ id: uid(), kind: "big", op: "prod", sub: null, sup: null, body: null }) },
  { id: "int", label: "∫", group: "Big", color: BIG, create: () => ({ id: uid(), kind: "big", op: "int", sub: null, sup: null, body: null }) },
  { id: "lim", label: "lim", group: "Big", color: BIG, create: () => ({ id: uid(), kind: "lim", approach: null, body: null }) },
];

const PALETTE_BY_ID = Object.fromEntries(PALETTE.map((item) => [item.id, item]));

function slotKeys(expr: Expr): string[] {
  switch (expr.kind) {
    case "num":
    case "sym":
    case "text":
    case "bb":
    case "use":
      return [];
    case "let":
    case "sqrt":
    case "group":
    case "abs":
    case "fact":
    case "accent":
      return ["body"];
    case "call":
      return ["arg"];
    case "lim":
      return ["approach", "body"];
    case "bin":
    case "rel":
    case "juxt":
      return ["left", "right"];
    case "frac":
      return ["num", "den"];
    case "pow":
      return ["base", "exp"];
    case "sub":
      return ["base", "sub"];
    case "big":
      return ["sub", "sup", "body"];
  }
}

function childAt(expr: Expr, key: string): Expr | null {
  return ((expr as unknown as Record<string, Expr | null>)[key] ?? null);
}

function withChild(expr: Expr, key: string, next: Expr | null): Expr {
  return { ...expr, [key]: next } as Expr;
}

function cloneExpr(expr: Expr): Expr {
  const next = { ...expr, id: uid() } as Expr;
  for (const key of slotKeys(expr)) {
    const child = childAt(expr, key);
    (next as unknown as Record<string, Expr | null>)[key] = child ? cloneExpr(child) : null;
  }
  return next;
}

function readAt(stacks: Expr[], path: string): Expr | null {
  const parts = path.split(".").filter(Boolean);
  if (parts.length === 0) return null;
  let current: Expr | null = stacks[Number(parts[0])] ?? null;
  for (const key of parts.slice(1)) {
    if (!current) return null;
    current = childAt(current, key);
  }
  return current;
}

function writeAt(stacks: Expr[], path: string, next: Expr | null): Expr[] {
  const parts = path.split(".").filter(Boolean);
  if (parts.length === 0) return stacks;
  const index = Number(parts[0]);
  if (!Number.isInteger(index) || index < 0 || index >= stacks.length) return stacks;
  if (parts.length === 1) {
    if (!next) return stacks.filter((_, item) => item !== index);
    return stacks.map((stack, item) => (item === index ? next : stack));
  }
  const replace = (expr: Expr | null, keys: string[]): Expr | null => {
    if (!expr) return expr;
    const [head, ...rest] = keys;
    if (rest.length === 0) return withChild(expr, head, next);
    return withChild(expr, head, replace(childAt(expr, head), rest));
  };
  const updated = replace(stacks[index], parts.slice(1));
  if (!updated) return stacks.filter((_, item) => item !== index);
  return stacks.map((stack, item) => (item === index ? updated : stack));
}

function containsPath(source: string, target: string) {
  return target === source || target.startsWith(`${source}.`);
}

function adjustPath(target: string, source: string) {
  if (containsPath(source, target)) return null;
  if (source.includes(".")) return target;
  const sourceIndex = Number(source);
  const [targetIndex, ...rest] = target.split(".");
  if (Number(targetIndex) > sourceIndex) {
    return [String(Number(targetIndex) - 1), ...rest].join(".");
  }
  return target;
}

function extract(stacks: Expr[], path: string): { stacks: Expr[]; taken: Expr | null } {
  const taken = readAt(stacks, path);
  if (!taken) return { stacks, taken: null };
  return { stacks: writeAt(stacks, path, null), taken };
}

function needsParens(expr: Expr | null) {
  return expr?.kind === "bin" || expr?.kind === "rel" || expr?.kind === "juxt";
}

function fenceLatex(fence: Fence, body: string) {
  if (fence === "[]") return `\\left[${body}\\right]`;
  if (fence === "\\{\\}") return `\\left\\{${body}\\right\\}`;
  return `\\left(${body}\\right)`;
}

function escapeText(value: string) {
  return value.replace(/\\/g, "\\textbackslash ").replace(/[{}]/g, (char) => `\\${char}`);
}

export function expressionToLatex(expr: Expr | null): string {
  if (!expr) return "\\square";
  switch (expr.kind) {
    case "num":
      return expr.value.trim() || "\\square";
    case "sym":
      return expr.name.trim() || "\\square";
    case "text":
      return `\\text{${escapeText(expr.value.trim() || "label")}}`;
    case "bb":
      return `\\mathbb{${escapeText(expr.letter.trim() || "R")}}`;
    case "let":
      return expressionToLatex(expr.body);
    case "use":
      return expr.name.trim() || "\\square";
    case "bin": {
      const wrap = (child: Expr | null) =>
        needsParens(child) ? `\\left(${expressionToLatex(child)}\\right)` : expressionToLatex(child);
      const left = expr.op === "+" || expr.op === "-" ? expressionToLatex(expr.left) : wrap(expr.left);
      const right = wrap(expr.right);
      return `${left} ${expr.op} ${right}`;
    }
    case "rel":
      return `${expressionToLatex(expr.left)} ${expr.op} ${expressionToLatex(expr.right)}`;
    case "frac":
      return `\\frac{${expressionToLatex(expr.num)}}{${expressionToLatex(expr.den)}}`;
    case "pow":
      return `${needsParens(expr.base) ? `\\left(${expressionToLatex(expr.base)}\\right)` : expressionToLatex(expr.base)}^{${expressionToLatex(expr.exp)}}`;
    case "sub":
      return `${needsParens(expr.base) ? `\\left(${expressionToLatex(expr.base)}\\right)` : expressionToLatex(expr.base)}_{${expressionToLatex(expr.sub)}}`;
    case "sqrt":
      return `\\sqrt{${expressionToLatex(expr.body)}}`;
    case "group":
      return fenceLatex(expr.fence, expressionToLatex(expr.body));
    case "call":
      return `\\${expr.name}\\left(${expressionToLatex(expr.arg)}\\right)`;
    case "abs":
      return `\\left|${expressionToLatex(expr.body)}\\right|`;
    case "fact":
      return `${needsParens(expr.body) ? `\\left(${expressionToLatex(expr.body)}\\right)` : expressionToLatex(expr.body)}!`;
    case "accent":
      return `\\${expr.accent}{${expressionToLatex(expr.body)}}`;
    case "big":
      return `\\${expr.op}_{${expressionToLatex(expr.sub)}}^{${expressionToLatex(expr.sup)}} ${expressionToLatex(expr.body)}`;
    case "lim":
      return `\\lim_{${expressionToLatex(expr.approach)}} ${expressionToLatex(expr.body)}`;
    case "juxt": {
      const part = (child: Expr | null) => {
        const latex = expressionToLatex(child);
        if (!child || child.kind === "num" || child.kind === "sym" || child.kind === "bb" || child.kind === "juxt") {
          return latex;
        }
        return `\\left(${latex}\\right)`;
      };
      return `${part(expr.left)}${part(expr.right)}`;
    }
  }
}

function walk(expr: Expr | null, visit: (expr: Expr) => void) {
  if (!expr) return;
  visit(expr);
  for (const key of slotKeys(expr)) walk(childAt(expr, key), visit);
}

function definitions(stacks: Expr[]) {
  const named = new Map<string, Expr>();
  for (const stack of stacks) {
    walk(stack, (expr) => {
      if (expr.kind === "let" && expr.name.trim() && expr.body) named.set(expr.name.trim(), expr.body);
    });
  }
  return named;
}

function collectLets(stacks: Expr[]) {
  const lets: { id: string; name: string; body: Expr | null }[] = [];
  for (const stack of stacks) {
    walk(stack, (expr) => {
      if (expr.kind === "let") lets.push({ id: expr.id, name: expr.name, body: expr.body });
    });
  }
  return lets;
}

function substitute(
  expr: Expr,
  named: Map<string, Expr>,
  byId: Map<string, { name: string; body: Expr | null }>,
  stack: Set<string>
): Expr {
  if (expr.kind === "use") {
    const linked = expr.refId ? byId.get(expr.refId) : undefined;
    const body = linked?.body ?? (expr.name.trim() ? named.get(expr.name.trim()) ?? null : null);
    const key = linked ? `id:${expr.refId}` : expr.name.trim();
    if (body && key && !stack.has(key)) {
      const next = new Set(stack);
      next.add(key);
      const name = (linked?.name ?? expr.name).trim();
      if (name) next.add(name);
      return substitute(cloneExpr(body), named, byId, next);
    }
  }
  const symbol = expr.kind === "sym" ? expr.name.trim() : "";
  if (symbol && named.has(symbol) && !stack.has(symbol)) {
    const next = new Set(stack);
    next.add(symbol);
    return substitute(cloneExpr(named.get(symbol)!), named, byId, next);
  }
  let current = expr;
  for (const key of slotKeys(expr)) {
    const child = childAt(current, key);
    current = withChild(current, key, child ? substitute(child, named, byId, stack) : null);
  }
  return current;
}

function seenFor(name: string, id: string) {
  const seen = new Set<string>();
  if (name.trim()) seen.add(name.trim());
  if (id) seen.add(`id:${id}`);
  return seen;
}

export function showEquationLatex(stacks: Expr[], showId: string) {
  const named = definitions(stacks);
  const lets = collectLets(stacks);
  const byId = new Map(lets.map((entry) => [entry.id, entry]));
  const target = lets.find((entry) => entry.id === showId);
  if (target) {
    if (!target.body) return "";
    return expressionToLatex(substitute(cloneExpr(target.body), named, byId, seenFor(target.name, target.id)));
  }
  return stacks
    .map((stack) => {
      const expr = stack.kind === "let" ? stack.body : stack;
      if (!expr) return "";
      const seen = stack.kind === "let" ? seenFor(stack.name, stack.id) : new Set<string>();
      return expressionToLatex(substitute(cloneExpr(expr), named, byId, seen));
    })
    .filter((entry) => entry && entry !== "\\square")
    .join(" \\\\ ");
}

const BIN_OPS = ["+", "-", "\\times", "\\div", "\\cdot", "\\pm"] as const;
const REL_OPS = ["=", "\\neq", "\\le", "\\ge", "<", ">", "\\approx", "\\in", "\\to"] as const;
const FENCES = ["()", "[]", "\\{\\}"] as const;
const ACCENTS = ["hat", "bar", "vec"] as const;
const BIG_OPS = ["sum", "prod", "int"] as const;

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function textOf(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function parseSlot(value: unknown): Expr | null | undefined {
  if (value == null) return null;
  return parseExpr(value) ?? undefined;
}

function parseExpr(value: unknown): Expr | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = textOf(row.id) || uid();
  switch (row.kind) {
    case "num":
      return { id, kind: "num", value: textOf(row.value, "1") };
    case "sym":
      return { id, kind: "sym", name: textOf(row.name, "x"), editable: row.editable === true };
    case "text":
      return { id, kind: "text", value: textOf(row.value, "label") };
    case "bb":
      return { id, kind: "bb", letter: textOf(row.letter, "R") };
    case "use":
      return { id, kind: "use", refId: textOf(row.refId), name: textOf(row.name) };
    case "let": {
      const body = parseSlot(row.body);
      if (body === undefined) return null;
      return { id, kind: "let", name: textOf(row.name, "equation"), body };
    }
    case "bin": {
      const left = parseSlot(row.left);
      const right = parseSlot(row.right);
      if (left === undefined || right === undefined) return null;
      return { id, kind: "bin", op: oneOf(row.op, BIN_OPS, "+"), left, right };
    }
    case "rel": {
      const left = parseSlot(row.left);
      const right = parseSlot(row.right);
      if (left === undefined || right === undefined) return null;
      return { id, kind: "rel", op: oneOf(row.op, REL_OPS, "="), left, right };
    }
    case "juxt": {
      const left = parseSlot(row.left);
      const right = parseSlot(row.right);
      if (left === undefined || right === undefined) return null;
      return { id, kind: "juxt", left, right };
    }
    case "frac": {
      const num = parseSlot(row.num);
      const den = parseSlot(row.den);
      if (num === undefined || den === undefined) return null;
      return { id, kind: "frac", num, den };
    }
    case "pow": {
      const base = parseSlot(row.base);
      const exp = parseSlot(row.exp);
      if (base === undefined || exp === undefined) return null;
      return { id, kind: "pow", base, exp };
    }
    case "sub": {
      const base = parseSlot(row.base);
      const sub = parseSlot(row.sub);
      if (base === undefined || sub === undefined) return null;
      return { id, kind: "sub", base, sub };
    }
    case "sqrt":
    case "group":
    case "abs":
    case "fact":
    case "accent": {
      const body = parseSlot(row.body);
      if (body === undefined) return null;
      if (row.kind === "group") return { id, kind: "group", fence: oneOf(row.fence, FENCES, "()"), body };
      if (row.kind === "accent") return { id, kind: "accent", accent: oneOf(row.accent, ACCENTS, "hat"), body };
      if (row.kind === "sqrt") return { id, kind: "sqrt", body };
      if (row.kind === "abs") return { id, kind: "abs", body };
      return { id, kind: "fact", body };
    }
    case "call": {
      const arg = parseSlot(row.arg);
      if (arg === undefined) return null;
      return { id, kind: "call", name: textOf(row.name, "f"), arg };
    }
    case "big": {
      const sub = parseSlot(row.sub);
      const sup = parseSlot(row.sup);
      const body = parseSlot(row.body);
      if (sub === undefined || sup === undefined || body === undefined) return null;
      return { id, kind: "big", op: oneOf(row.op, BIG_OPS, "sum"), sub, sup, body };
    }
    case "lim": {
      const approach = parseSlot(row.approach);
      const body = parseSlot(row.body);
      if (approach === undefined || body === undefined) return null;
      return { id, kind: "lim", approach, body };
    }
    default:
      return null;
  }
}

export function parseBlockProject(value: unknown): { stacks: Expr[]; showId: string } | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (!Array.isArray(row.stacks)) return null;
  const stacks: Expr[] = [];
  for (const entry of row.stacks) {
    const parsed = parseExpr(entry);
    if (!parsed) return null;
    stacks.push(parsed);
  }
  return { stacks, showId: textOf(row.showId) };
}

function downloadProject(stacks: Expr[], showId: string) {
  const blob = new Blob([JSON.stringify({ version: 1, showId, stacks }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "gadtac-block-project.json";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function countDollars(value: string, cursor: number) {
  let count = 0;
  for (let i = 0; i < cursor; i += 1) {
    if (value[i] === "\\") {
      i += 1;
      continue;
    }
    if (value[i] === "$") count += 1;
  }
  return count;
}

export function insertEquation(latex: string): MarkdownPatcher {
  return (value, from, to) => {
    const inside = countDollars(value, from) % 2 === 1;
    const body = inside ? latex : `$${latex}$`;
    return {
      text: value.slice(0, from) + body + value.slice(to),
      start: from + body.length,
      end: from + body.length,
    };
  };
}

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.55);
`;

const Dialog = styled.div`
  position: relative;
  display: grid;
  grid-template-columns: 250px minmax(0, 1fr);
  width: min(1080px, 100%);
  height: min(720px, calc(100vh - 48px));
  background: #141414;
  border: 1px solid #394a59;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
    grid-template-rows: 180px minmax(0, 1fr);
  }
`;

const Palette = styled.aside`
  overflow: auto;
  padding: 14px;
  background: #1b1b1b;
  border-right: 1px solid #2e2e2e;
`;

const GroupTitle = styled.h3`
  margin: 12px 0 8px;
  color: #9ab;
  font-size: 12px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const PaletteGrid = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const Workspace = styled.section`
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
`;

const WorkspaceBar = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid #2e2e2e;
`;

const Title = styled.div`
  color: #fff;
  font-weight: 800;
`;

const Hint = styled.p`
  margin: 0;
  padding: 10px 14px 0;
  color: #9ab;
  font-size: 13px;
`;

const Canvas = styled.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 18px 14px;
  background:
    linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px),
    #10161c;
  background-size: 22px 22px;
`;

const StackRow = styled.div`
  margin: 0 0 16px;
`;

const DropHint = styled.div`
  min-height: 54px;
  padding: 14px;
  border: 2px dashed #3a4a59;
  border-radius: 12px;
  color: #8ea0b3;
  font-size: 13px;
`;

const OutputBar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid #2e2e2e;
  color: #d7e4ef;
  font-size: 13px;
  font-weight: 700;
`;

const OutputSelect = styled.select`
  width: auto;
  min-width: 7em;
  max-width: 16em;
  padding: 7px 8px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #0e141b;
  color: #fff;
  font: inherit;
  font-weight: 700;
`;

const Menu = styled.div`
  position: fixed;
  z-index: 140;
  min-width: 148px;
  padding: 4px;
  background: #1c242c;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
`;

const MenuItem = styled.button`
  display: block;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #fff;
  font: inherit;
  font-weight: 700;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: #2a3a48;
  }
`;

const Preview = styled.div`
  min-height: 72px;
  padding: 12px 14px;
  color: #fff;
  overflow: auto;
`;

const EquationPick = styled.select`
  flex: 0 0 auto;
  max-width: 10em;
  padding: 2px 6px;
  color: #fff;
  background: rgba(0, 0, 0, 0.25);
  border: 0;
  border-radius: 6px;
  font: inherit;
  font-weight: 800;
`;

const SaveNote = styled.p`
  flex: 1 0 100%;
  margin: 0;
  color: #e7c27a;
  font-size: 13px;
  font-weight: 700;
`;

const Leave = styled.div`
  position: absolute;
  inset: 0;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.62);
`;

const LeaveCard = styled.div`
  width: min(440px, 100%);
  padding: 16px;
  background: #1b1b1b;
  border: 1px solid #394a59;
  border-radius: 12px;
  color: #fff;
`;

const LeaveText = styled.p`
  margin: 0 0 14px;
  font-weight: 700;
  line-height: 1.45;
`;

const FileInput = styled.input`
  display: none;
`;

const Source = styled.div`
  padding: 0 14px 8px;
  color: #8ea0b3;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 14px 14px;
`;

const ActionButton = styled.button<{ $primary?: boolean }>`
  min-height: 34px;
  padding: 0 12px;
  color: #fff;
  background: ${({ $primary }) => ($primary ? "#1d4f7a" : "#2a2a2a")};
  border: 1px solid ${({ $primary }) => ($primary ? "#1d9bf0" : "#444")};
  border-radius: 8px;
  font: inherit;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const Trigger = styled.button<{ $active?: boolean }>`
  flex-shrink: 0;
  height: 30px;
  padding: 0 8px;
  border: 1px solid ${({ $active }) => ($active ? "#1d9bf0" : "#3a3a3a")};
  border-radius: 6px;
  background: ${({ $active }) => ($active ? "#1d3a52" : "#252525")};
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const BlockButton = styled.button<{ $color: string }>`
  min-height: 32px;
  padding: 0 10px;
  color: #fff;
  background: ${({ $color }) => $color};
  border: 0;
  border-radius: 4px;
  box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.28);
  font: inherit;
  font-weight: 800;
  cursor: grab;
`;

const Socket = styled.div<{ $selected: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 36px;
  padding: 3px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.28);
  box-shadow: ${({ $selected }) => ($selected ? "0 0 0 2px #ffd166" : "inset 0 0 0 2px rgba(255,255,255,0.28)")};
`;

const Hole = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  min-height: 26px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.7);
  font-size: 13px;
  line-height: 1;
`;

const Piece = styled.div<{ $color: string; $column?: boolean; $selected?: boolean }>`
  display: inline-flex;
  flex-direction: ${({ $column }) => ($column ? "column" : "row")};
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 5px 8px 7px 10px;
  color: #fff;
  background: ${({ $color }) => $color};
  border-radius: 8px;
  box-shadow:
    inset 0 -3px 0 rgba(0, 0, 0, 0.28),
    ${({ $selected }) => ($selected ? "0 0 0 2px #ffd166" : "0 0 0 0 transparent")};
  font-weight: 800;
`;

const HatStack = styled.div<{ $selected?: boolean }>`
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  padding-top: 18px;
  border-radius: 16px;
  box-shadow: ${({ $selected }) => ($selected ? "0 0 0 2px #ffd166" : "none")};
`;

const Hat = styled.div`
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 38px;
  padding: 7px 16px 8px 14px;
  color: #fff;
  background: ${LET};
  border-radius: 2px 16px 4px 4px;
  white-space: nowrap;
  box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.28);
  font-weight: 800;
  cursor: grab;

  &::before {
    content: "";
    position: absolute;
    left: 0;
    bottom: calc(100% - 1px);
    width: 118px;
    height: 18px;
    background: ${LET};
    border-radius: 16px 16px 0 0;
  }
`;

const Connector = styled.div`
  width: 16px;
  height: 8px;
  margin-left: 20px;
  background: ${LET};
`;

const Tools = styled.span`
  display: inline-flex;
  gap: 2px;
`;

const Tool = styled.button`
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.28);
  color: #fff;
  font-size: 11px;
  line-height: 18px;
  cursor: pointer;
`;

const Bar = styled.span`
  width: 100%;
  height: 2px;
  background: #fff;
`;

const Radical = styled.span`
  font-size: 22px;
  line-height: 1;
`;

const Field = styled.input`
  flex: 0 0 auto;
  width: auto;
  min-width: 1.6em;
  max-width: 18em;
  padding: 2px 6px;
  color: #fff;
  background: rgba(0, 0, 0, 0.25);
  border: 0;
  border-radius: 6px;
  font: inherit;
  font-weight: 800;
`;

const Sup = styled.span`
  align-self: flex-start;
  transform: translateY(-6px);
`;

const Sub = styled.span`
  align-self: flex-end;
  transform: translateY(6px);
`;

const Limits = styled.span`
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  font-size: 12px;
`;

function samePath(left: string, right: string) {
  return left === right;
}

type DragInfo = { blockId?: string; movePath?: string };

let dragInfo: DragInfo | null = null;
let dragHover = "";
let dragLanded = false;
let pendingFinish: { info: DragInfo; hover: string } | null = null;
let finishDrag: () => void = () => {};

function rememberDrag(info: DragInfo) {
  dragInfo = info;
  dragHover = "";
  dragLanded = false;
}

function rememberHover(path: string) {
  dragHover = path;
}

function noteLanded() {
  dragLanded = true;
}

function readDrag(event: DragEvent): DragInfo {
  const blockId = event.dataTransfer.getData("application/x-gadtac-block");
  const movePath = event.dataTransfer.getData("application/x-gadtac-move");
  return {
    blockId: blockId || dragInfo?.blockId,
    movePath: movePath || dragInfo?.movePath,
  };
}

function endDrag() {
  const info = dragInfo;
  const hover = dragHover;
  const landed = dragLanded;
  dragInfo = null;
  dragHover = "";
  dragLanded = false;
  if (landed || !info || !hover) return;
  dragLanded = true;
  pendingFinish = { info, hover };
  finishDrag();
  pendingFinish = null;
}

function beginDrag(event: DragEvent, path: string) {
  const target = event.target as HTMLElement | null;
  if (target?.closest("input, textarea, button, select")) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  event.stopPropagation();
  rememberDrag({ movePath: path });
  event.dataTransfer.setData("text/plain", path);
  event.dataTransfer.setData("application/x-gadtac-move", path);
  event.dataTransfer.effectAllowed = "move";
}

function allowDrop(event: DragEvent, path: string) {
  event.preventDefault();
  event.stopPropagation();
  event.dataTransfer.dropEffect = dragInfo?.movePath ? "move" : "copy";
  rememberHover(path);
}

function parentPath(path: string) {
  const index = path.lastIndexOf(".");
  return index === -1 ? "" : path.slice(0, index);
}

function firstEmptyKey(expr: Expr | null) {
  if (!expr) return null;
  return slotKeys(expr).find((key) => childAt(expr, key) == null) ?? null;
}

function nestIntoFirst(host: Expr, child: Expr) {
  const key = firstEmptyKey(host);
  return key ? withChild(host, key, child) : host;
}

function destination(stacks: Expr[], path: string) {
  if (!path) return "";
  const target = readAt(stacks, path);
  if (!target) return path;
  const empty = firstEmptyKey(target);
  if (empty) return `${path}.${empty}`;
  const parent = parentPath(path);
  if (parent) {
    const parentEmpty = firstEmptyKey(readAt(stacks, parent));
    if (parentEmpty && `${parent}.${parentEmpty}` !== path) return `${parent}.${parentEmpty}`;
  }
  return path;
}

function applyDrop(stacks: Expr[], path: string, incoming: Expr | null, source?: string | null) {
  const moving = source ? readAt(stacks, source) : incoming;
  if (!moving) return stacks;
  if (source && (path === source || path.startsWith(`${source}.`))) return stacks;

  const dest = destination(stacks, path);
  if (!dest && !path) {
    if (!source) return incoming ? [...stacks, incoming] : stacks;
  }
  if (source && dest && (dest === source || dest.startsWith(`${source}.`) || source.startsWith(`${dest}.`))) return stacks;

  let working = stacks;
  let block = moving;
  let placeAt = dest;
  if (source) {
    const adjusted = placeAt ? adjustPath(placeAt, source) : null;
    const extracted = extract(working, source);
    if (!extracted.taken) return stacks;
    working = extracted.stacks;
    block = extracted.taken;
    if (!adjusted) return [...working, block];
    placeAt = adjusted;
  }
  if (!placeAt) return [...working, block];

  const occupant = readAt(working, placeAt);
  if (!occupant) return writeAt(working, placeAt, block);
  if (firstEmptyKey(block)) return writeAt(working, placeAt, nestIntoFirst(block, occupant));
  return [...writeAt(working, placeAt, block), occupant];
}

function GrowField({
  value,
  label,
  onValue,
}: {
  value: string;
  label: string;
  onValue: (value: string) => void;
}) {
  return (
    <Field
      value={value}
      aria-label={label}
      size={Math.max(value.length, 1)}
      draggable={false}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDragStart={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onChange={(event) => onValue(event.target.value)}
    />
  );
}

function blockColor(expr: Expr) {
  if (expr.kind === "let" || expr.kind === "use") return LET;
  if (expr.kind === "text" || expr.kind === "bb") return STYLE;
  if (expr.kind === "big" || expr.kind === "lim") return BIG;
  if (expr.kind === "call" || expr.kind === "abs" || expr.kind === "fact" || expr.kind === "accent") return CALL;
  if (expr.kind === "num" || expr.kind === "sym") return VALUE;
  return COMBINE;
}

function symLabel(name: string) {
  if (name === "\\pi") return "π";
  if (name === "\\infty") return "∞";
  if (name === "\\alpha") return "α";
  if (name === "\\beta") return "β";
  if (name === "\\gamma") return "γ";
  if (name === "\\theta") return "θ";
  if (name === "\\lambda") return "λ";
  if (name === "\\mu") return "μ";
  if (name === "\\sigma") return "σ";
  if (name === "\\phi") return "φ";
  return name;
}

function BlockView({
  expr,
  path,
  selected,
  onSelect,
  onDrop,
  onChange,
  onDuplicate,
  onRemove,
  onMenu,
  equations,
}: {
  expr: Expr;
  path: string;
  selected: string;
  onSelect: (path: string) => void;
  onDrop: (path: string, payload: { blockId?: string; movePath?: string }) => void;
  onChange: (path: string, patch: Partial<Expr>) => void;
  onDuplicate: (path: string) => void;
  onRemove: (path: string) => void;
  onMenu: (path: string, x: number, y: number) => void;
  equations: { id: string; name: string }[];
}) {
  const { t } = useLanguage();
  const slot = (key: string) => (
    <SocketView
      key={key}
      expr={childAt(expr, key)}
      path={`${path}.${key}`}
      selected={selected}
      onSelect={onSelect}
      onDrop={onDrop}
      onChange={onChange}
      onDuplicate={onDuplicate}
      onRemove={onRemove}
      onMenu={onMenu}
      equations={equations}
    />
  );
  const openMenu = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onSelect(path);
    onMenu(path, event.clientX, event.clientY);
  };
  const tools = selected === path ? (
    <Tools>
      <Tool
        type="button"
        title={t("blocks.duplicate")}
        draggable={false}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onDuplicate(path);
        }}
      >
        ⧉
      </Tool>
      <Tool
        type="button"
        title={t("blocks.delete")}
        draggable={false}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          onRemove(path);
        }}
      >
        ✕
      </Tool>
    </Tools>
  ) : null;

  let body: React.ReactNode = null;
  if (expr.kind === "let") {
    return (
      <HatStack
        $selected={selected === path}
        onContextMenu={openMenu}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(path);
        }}
      >
        <Hat
          draggable
          data-eq-hat=""
          onDragStart={(event) => beginDrag(event, path)}
          onDragEnd={endDrag}
          onDragOver={(event) => allowDrop(event, `${path}.body`)}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (dragLanded) return;
            noteLanded();
            onDrop(`${path}.body`, readDrag(event));
          }}
        >
          {tools}
          {t("blocks.letWord")}
          <GrowField value={expr.name} label="Name" onValue={(name) => onChange(path, { name })} />
          {t("blocks.be")}
        </Hat>
        <Connector />
        {slot("body")}
      </HatStack>
    );
  }

  if (expr.kind === "use") {
    const chosen = equations.find((entry) => entry.id === expr.refId);
    body = (
      <>
        {t("blocks.equation")}
        <EquationPick
          aria-label={t("blocks.equation")}
          value={chosen ? expr.refId : ""}
          draggable={false}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            const refId = event.target.value;
            const match = equations.find((entry) => entry.id === refId);
            onChange(path, { refId, name: match?.name ?? "" });
          }}
        >
          <option value="">…</option>
          {equations.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name.trim() || t("blocks.untitled")}
            </option>
          ))}
        </EquationPick>
      </>
    );
  } else if (expr.kind === "num") {
    body = <GrowField value={expr.value} label="Number" onValue={(value) => onChange(path, { value })} />;
  } else if (expr.kind === "sym") {
    body = expr.editable ? (
      <GrowField value={expr.name} label="Letter" onValue={(name) => onChange(path, { name })} />
    ) : (
      symLabel(expr.name)
    );
  } else if (expr.kind === "text") {
    body = (
      <>
        text
        <GrowField value={expr.value} label="Text label" onValue={(value) => onChange(path, { value })} />
      </>
    );
  } else if (expr.kind === "bb") {
    body = (
      <>
        𝔹
        <GrowField value={expr.letter} label="Blackboard letter" onValue={(letter) => onChange(path, { letter })} />
      </>
    );
  } else if (expr.kind === "frac") {
    body = (
      <>
        {slot("num")}
        <Bar />
        {slot("den")}
      </>
    );
  } else if (expr.kind === "pow") {
    body = (
      <>
        {slot("base")}
        <Sup>{slot("exp")}</Sup>
      </>
    );
  } else if (expr.kind === "sub") {
    body = (
      <>
        {slot("base")}
        <Sub>{slot("sub")}</Sub>
      </>
    );
  } else if (expr.kind === "sqrt") {
    body = (
      <>
        <Radical>√</Radical>
        {slot("body")}
      </>
    );
  } else if (expr.kind === "group") {
    const open = expr.fence === "[]" ? "[" : expr.fence === "\\{\\}" ? "{" : "(";
    const close = expr.fence === "[]" ? "]" : expr.fence === "\\{\\}" ? "}" : ")";
    body = (
      <>
        {open}
        {slot("body")}
        {close}
      </>
    );
  } else if (expr.kind === "call") {
    body = (
      <>
        {expr.name}({slot("arg")})
      </>
    );
  } else if (expr.kind === "abs") {
    body = (
      <>
        |{slot("body")}|
      </>
    );
  } else if (expr.kind === "fact") {
    body = (
      <>
        {slot("body")}!
      </>
    );
  } else if (expr.kind === "accent") {
    body = (
      <>
        {expr.accent} {slot("body")}
      </>
    );
  } else if (expr.kind === "bin") {
    const label = expr.op === "\\times" ? "×" : expr.op === "\\div" ? "÷" : expr.op === "\\cdot" ? "·" : expr.op === "\\pm" ? "±" : expr.op;
    body = (
      <>
        {slot("left")}
        {label}
        {slot("right")}
      </>
    );
  } else if (expr.kind === "rel") {
    const label =
      expr.op === "\\neq" ? "≠" : expr.op === "\\le" ? "≤" : expr.op === "\\ge" ? "≥" : expr.op === "\\approx" ? "≈" : expr.op === "\\in" ? "∈" : expr.op === "\\to" ? "→" : expr.op;
    body = (
      <>
        {slot("left")}
        {label}
        {slot("right")}
      </>
    );
  } else if (expr.kind === "big") {
    const label = expr.op === "sum" ? "Σ" : expr.op === "prod" ? "Π" : "∫";
    body = (
      <>
        <Limits>
          {slot("sup")}
          {label}
          {slot("sub")}
        </Limits>
        {slot("body")}
      </>
    );
  } else if (expr.kind === "lim") {
    body = (
      <>
        lim
        {slot("approach")}
        {slot("body")}
      </>
    );
  } else {
    body = (
      <>
        {slot("left")}
        {slot("right")}
      </>
    );
  }

  return (
    <Piece
      $color={blockColor(expr)}
      $column={expr.kind === "frac"}
      $selected={selected === path}
      data-eq-piece=""
      draggable
      onDragStart={(event) => beginDrag(event, path)}
      onDragEnd={endDrag}
      onContextMenu={openMenu}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(path);
      }}
      onDragOver={(event) => allowDrop(event, path)}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (dragLanded) return;
        noteLanded();
        onDrop(path, readDrag(event));
      }}
    >
      {tools}
      {body}
    </Piece>
  );
}

function SocketView({
  expr,
  path,
  selected,
  onSelect,
  onDrop,
  onChange,
  onDuplicate,
  onRemove,
  onMenu,
  equations,
}: {
  expr: Expr | null;
  path: string;
  selected: string;
  onSelect: (path: string) => void;
  onDrop: (path: string, payload: { blockId?: string; movePath?: string }) => void;
  onChange: (path: string, patch: Partial<Expr>) => void;
  onDuplicate: (path: string) => void;
  onRemove: (path: string) => void;
  onMenu: (path: string, x: number, y: number) => void;
  equations: { id: string; name: string }[];
}) {
  return (
    <Socket
      data-eq-slot=""
      $selected={samePath(path, selected)}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(path);
      }}
      onDragOver={(event) => allowDrop(event, path)}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (dragLanded) return;
        noteLanded();
        onDrop(path, readDrag(event));
      }}
    >
      {expr ? (
        <BlockView
          expr={expr}
          path={path}
          selected={selected}
          onSelect={onSelect}
          onDrop={onDrop}
          onChange={onChange}
          onDuplicate={onDuplicate}
          onRemove={onRemove}
          onMenu={onMenu}
          equations={equations}
        />
      ) : (
        <Hole>□</Hole>
      )}
    </Socket>
  );
}

export function EquationBlockButton({
  disabled,
  onApply,
}: {
  disabled?: boolean;
  onApply: (patcher: MarkdownPatcher) => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [stacks, setStacksState] = useState<Expr[]>([]);
  const [selected, setSelected] = useState("");
  const [showId, setShowId] = useState("");
  const [menu, setMenu] = useState<{ path: string; x: number; y: number } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [leavePrompt, setLeavePrompt] = useState(false);
  const [importError, setImportError] = useState("");
  const dragged = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const editStacks: typeof setStacksState = (action) => {
    setStacksState(action);
    setDirty(true);
  };
  const unsaved = dirty && stacks.length > 0;
  const requestClose = () => {
    if (unsaved) setLeavePrompt(true);
    else setOpen(false);
  };
  const saveProject = () => {
    downloadProject(stacks, showId);
    setDirty(false);
    setLeavePrompt(false);
    setImportError("");
  };
  const lets = useMemo(() => collectLets(stacks), [stacks]);
  const latex = useMemo(() => showEquationLatex(stacks, showId), [showId, stacks]);
  const preview = useMemo(() => {
    if (!latex) return "";
    try {
      return katex.renderToString(latex, { throwOnError: true, displayMode: true });
    } catch {
      return "";
    }
  }, [latex]);

  useEffect(() => {
    if (showId && !lets.some((entry) => entry.id === showId)) setShowId("");
  }, [lets, showId]);

  useEffect(() => {
    if (!unsaved) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [unsaved]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (menu) setMenu(null);
        else if (leavePrompt) setLeavePrompt(false);
        else if (dirty && stacks.length > 0) setLeavePrompt(true);
        else setOpen(false);
        return;
      }
      if (leavePrompt) return;
      const target = event.target as HTMLElement | null;
      const path = menu?.path || selected;
      if ((event.key === "Delete" || event.key === "Backspace") && path && target?.tagName !== "INPUT" && target?.tagName !== "SELECT" && target?.tagName !== "TEXTAREA") {
        event.preventDefault();
        editStacks((current) => writeAt(current, path, null));
        setSelected("");
        setMenu(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dirty, leavePrompt, menu, open, selected, stacks.length]);

  finishDrag = () => {
    const pending = pendingFinish;
    if (!pending) return;
    const path = pending.hover === "@canvas" ? "" : pending.hover;
    editStacks((current) => {
      if (pending.info.movePath) return applyDrop(current, path, null, pending.info.movePath);
      const item = PALETTE_BY_ID[pending.info.blockId ?? ""];
      if (!item) return current;
      return applyDrop(current, path, item.create(), null);
    });
    setSelected(path);
  };

  const placeNew = (path: string, blockId: string) => {
    const item = PALETTE_BY_ID[blockId];
    if (!item) return;
    editStacks((current) => applyDrop(current, path, item.create(), null));
    setSelected(path);
  };

  const onDrop = (path: string, payload: { blockId?: string; movePath?: string }) => {
    if (payload.movePath) {
      editStacks((current) => applyDrop(current, path, null, payload.movePath));
      setSelected(path);
      return;
    }
    if (payload.blockId) placeNew(path, payload.blockId);
  };

  const groups = ["Define", "Values", "Letters", "Combine", "Functions", "Big"] as const;
  const groupLabel = {
    Define: t("blocks.define"),
    Values: t("blocks.values"),
    Letters: t("blocks.letters"),
    Combine: t("blocks.combine"),
    Functions: t("blocks.functions"),
    Big: t("blocks.big"),
  };

  return (
    <>
      <Trigger
        type="button"
        $active={open}
        disabled={disabled}
        title={t("blocks.title")}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen(true)}
      >
        {t("blocks.button")}
      </Trigger>
      {open
        ? createPortal(
            <Backdrop onMouseDown={requestClose}>
              <Dialog
                role="dialog"
                aria-label={t("blocks.title")}
                onMouseDown={(event) => {
                  event.stopPropagation();
                  setMenu(null);
                }}
              >
                <Palette>
                  {groups.map((group) => (
                    <div key={group}>
                      <GroupTitle>{groupLabel[group]}</GroupTitle>
                      <PaletteGrid>
                        {PALETTE.filter((item) => item.group === group).map((item) => (
                          <BlockButton
                            key={item.id}
                            type="button"
                            $color={item.color}
                            draggable
                            onDragStart={(event) => {
                              dragged.current = true;
                              rememberDrag({ blockId: item.id });
                              event.dataTransfer.setData("text/plain", item.id);
                              event.dataTransfer.setData("application/x-gadtac-block", item.id);
                              event.dataTransfer.effectAllowed = "copy";
                            }}
                            onDragEnd={() => {
                              endDrag();
                              window.setTimeout(() => {
                                dragged.current = false;
                              }, 0);
                            }}
                            onClick={() => {
                              if (dragged.current) return;
                              placeNew(selected, item.id);
                            }}
                          >
                            {item.id === "let" ? t("blocks.let") : item.id === "use" ? t("blocks.equation") : item.label}
                          </BlockButton>
                        ))}
                      </PaletteGrid>
                    </div>
                  ))}
                </Palette>
                <Workspace>
                  <WorkspaceBar>
                    <Title>{t("blocks.title")}</Title>
                    <ActionButton type="button" onClick={requestClose}>
                      {t("blocks.close")}
                    </ActionButton>
                  </WorkspaceBar>
                  <Hint>
                    {t("blocks.hint")}
                  </Hint>
                  <Canvas
                    onClick={() => {
                      setSelected("");
                      setMenu(null);
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      const target = event.target as HTMLElement;
                      if (!target.closest("[data-eq-slot], [data-eq-piece], [data-eq-hat]")) rememberHover("@canvas");
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (dragLanded) return;
                      noteLanded();
                      onDrop("", readDrag(event));
                    }}
                  >
                    {stacks.map((stack, index) => (
                      <StackRow key={stack.id}>
                        <BlockView
                          expr={stack}
                          path={String(index)}
                          selected={selected}
                          onSelect={setSelected}
                          onDrop={onDrop}
                          onChange={(path, patch) =>
                            editStacks((current) => {
                              const expr = readAt(current, path);
                              if (!expr) return current;
                              return writeAt(current, path, { ...expr, ...patch } as Expr);
                            })
                          }
                          onDuplicate={(path) => {
                            editStacks((current) => {
                              const expr = readAt(current, path);
                              return expr ? [...current, cloneExpr(expr)] : current;
                            });
                            setMenu(null);
                          }}
                          onRemove={(path) => {
                            editStacks((current) => writeAt(current, path, null));
                            setSelected("");
                            setMenu(null);
                          }}
                          onMenu={(path, x, y) => setMenu({ path, x, y })}
                          equations={lets}
                        />
                      </StackRow>
                    ))}
                    <DropHint>{t("blocks.dropHint")}</DropHint>
                  </Canvas>
                  <OutputBar>
                    {t("blocks.showOf")}
                    <OutputSelect
                      aria-label={t("blocks.equation")}
                      value={lets.some((entry) => entry.id === showId) ? showId : ""}
                      onChange={(event) => setShowId(event.target.value)}
                    >
                      <option value="">…</option>
                      {lets.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.name.trim() || t("blocks.untitled")}
                        </option>
                      ))}
                    </OutputSelect>
                  </OutputBar>
                  <Preview>
                    {preview ? <span dangerouslySetInnerHTML={{ __html: preview }} /> : t("blocks.previewEmpty")}
                  </Preview>
                  <Source>{latex}</Source>
                  <Actions>
                    <FileInput
                      ref={fileRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file) return;
                        void file.text().then((text) => {
                          try {
                            const parsed = parseBlockProject(JSON.parse(text));
                            if (!parsed) {
                              setImportError(t("blocks.importError"));
                              return;
                            }
                            setStacksState(parsed.stacks);
                            setShowId(parsed.showId);
                            setSelected("");
                            setDirty(false);
                            setImportError("");
                            setLeavePrompt(false);
                          } catch {
                            setImportError(t("blocks.importError"));
                          }
                        });
                      }}
                    />
                    {importError ? (
                      <SaveNote>{importError}</SaveNote>
                    ) : unsaved ? (
                      <SaveNote>{t("blocks.unsaved")}</SaveNote>
                    ) : null}
                    <ActionButton type="button" onClick={saveProject}>
                      {t("blocks.export")}
                    </ActionButton>
                    <ActionButton type="button" onClick={() => fileRef.current?.click()}>
                      {t("blocks.import")}
                    </ActionButton>
                    <ActionButton
                      type="button"
                      disabled={!selected || !readAt(stacks, selected)}
                      onClick={() => {
                        const expr = readAt(stacks, selected);
                        if (!expr) return;
                        editStacks((current) => [...writeAt(current, selected, null), expr]);
                        setSelected("");
                      }}
                    >
                      {t("blocks.pullOut")}
                    </ActionButton>
                    <ActionButton
                      type="button"
                      onClick={() => {
                        setStacksState([]);
                        setDirty(false);
                        setSelected("");
                        setShowId("");
                        setMenu(null);
                        setImportError("");
                      }}
                    >
                      {t("blocks.clear")}
                    </ActionButton>
                    <ActionButton
                      type="button"
                      $primary
                      disabled={!latex}
                      onClick={() => {
                        if (!latex) return;
                        onApply(insertEquation(latex));
                        requestClose();
                      }}
                    >
                      {t("blocks.insert")}
                    </ActionButton>
                  </Actions>
                </Workspace>
                {leavePrompt ? (
                  <Leave onMouseDown={(event) => event.stopPropagation()}>
                    <LeaveCard role="alertdialog" aria-label={t("blocks.export")}>
                      <LeaveText>{t("blocks.exportReminder")}</LeaveText>
                      <Actions>
                        <ActionButton type="button" $primary onClick={saveProject}>
                          {t("blocks.export")}
                        </ActionButton>
                        <ActionButton
                          type="button"
                          onClick={() => {
                            setLeavePrompt(false);
                            setOpen(false);
                          }}
                        >
                          {t("blocks.closeWithoutExport")}
                        </ActionButton>
                        <ActionButton type="button" onClick={() => setLeavePrompt(false)}>
                          {t("blocks.keepEditing")}
                        </ActionButton>
                      </Actions>
                    </LeaveCard>
                  </Leave>
                ) : null}
                {menu
                  ? createPortal(
                      <Menu
                        role="menu"
                        style={{ top: menu.y, left: menu.x }}
                        onMouseDown={(event) => event.stopPropagation()}
                        onContextMenu={(event) => event.preventDefault()}
                      >
                        <MenuItem
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            const path = menu.path;
                            editStacks((current) => {
                              const expr = readAt(current, path);
                              return expr ? [...current, cloneExpr(expr)] : current;
                            });
                            setMenu(null);
                          }}
                        >
                          {t("blocks.duplicate")}
                        </MenuItem>
                        <MenuItem
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            editStacks((current) => writeAt(current, menu.path, null));
                            setSelected("");
                            setMenu(null);
                          }}
                        >
                          {t("blocks.delete")}
                        </MenuItem>
                      </Menu>,
                      document.body
                    )
                  : null}
              </Dialog>
            </Backdrop>,
            document.body
          )
        : null}
    </>
  );
}
