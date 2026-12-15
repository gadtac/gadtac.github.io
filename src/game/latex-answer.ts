export const LATEX_TOLERANCE = 1e-3;

export const DEFAULT_LATEX_CONSTANTS: Record<string, number> = {
  pi: 3.1415926535,
  e: 2.71828182845,
};

const UNARY_FUNCTIONS = [
  "abs",
  "sqrt",
  "cbrt",
  "exp",
  "ln",
  "log",
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
  "floor",
  "ceil",
  "round",
  "sign",
];

export type LatexSpec = {
  expression: string;
  variables: string[];
  constants: Record<string, number>;
  tolerance?: number;
};

export type LatexJudgeResult = {
  correct: boolean;
  reason: string;
};

const IDENT = /^[A-Za-z][A-Za-z0-9]*$/;

export function parseSymbolList(raw: string): string[] {
  return raw
    .split(/[,\s]+/)
    .map((name) => name.trim())
    .filter(Boolean);
}

export function parseConstantMap(raw: string): Record<string, number> {
  const constants: Record<string, number> = { ...DEFAULT_LATEX_CONSTANTS };
  const chunks = raw
    .split(/[,;\n]+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  for (const chunk of chunks) {
    const match = chunk.match(/^([A-Za-z][A-Za-z0-9]*)\s*=\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)$/);
    if (!match) {
      throw new Error(`Constants must look like name=value. Could not read "${chunk}".`);
    }
    constants[match[1]] = Number(match[2]);
  }
  return constants;
}

export function formatConstantMap(constants: Record<string, number>) {
  return Object.entries(constants)
    .map(([name, value]) => `${name}=${value}`)
    .join(", ");
}

export function validateLatexSpec(spec: LatexSpec) {
  if (!spec.expression.trim()) throw new Error("A LaTeX answer is required.");
  if (spec.variables.length === 0) throw new Error("List at least one variable.");
  const seen = new Set<string>();
  for (const name of spec.variables) {
    if (!IDENT.test(name)) throw new Error(`"${name}" is not a valid variable symbol.`);
    if (seen.has(name)) throw new Error(`Variable "${name}" is listed twice.`);
    seen.add(name);
  }
  for (const name of Object.keys(spec.constants)) {
    if (!IDENT.test(name)) throw new Error(`"${name}" is not a valid constant symbol.`);
    if (!Number.isFinite(spec.constants[name])) {
      throw new Error(`Constant "${name}" must be a finite number.`);
    }
    if (seen.has(name)) {
      throw new Error(`Variable symbols and constant symbols cannot collide. "${name}" is used in both.`);
    }
  }
  compileLatex(spec.expression);
}

function readGroup(source: string, start: number): [string, number] {
  let depth = 0;
  for (let i = start; i < source.length; i += 1) {
    if (source[i] === "(") depth += 1;
    if (source[i] === ")") {
      depth -= 1;
      if (depth === 0) return [source.slice(start, i + 1), i + 1];
    }
  }
  throw new Error("Unbalanced parentheses in the LaTeX answer.");
}

function readAtom(source: string, start: number): [string, number] {
  let i = start;
  while (source[i] === " ") i += 1;
  if (i >= source.length) throw new Error("A function is missing its argument.");
  if (source[i] === "(") return readGroup(source, i);
  if (source[i] === "+" || source[i] === "-") {
    const [atom, next] = readAtom(source, i + 1);
    return [source[i] + atom, next];
  }
  if (/[0-9.]/.test(source[i])) {
    const match = source.slice(i).match(/^[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?/);
    if (!match) throw new Error("Invalid number in the LaTeX answer.");
    return [match[0], i + match[0].length];
  }
  if (/[A-Za-z]/.test(source[i])) {
    const match = source.slice(i).match(/^[A-Za-z][A-Za-z0-9]*/);
    if (!match) throw new Error("Invalid symbol in the LaTeX answer.");
    let next = i + match[0].length;
    while (source[next] === " ") next += 1;
    if (source[next] === "(") {
      const [group, end] = readGroup(source, next);
      return [match[0] + group, end];
    }
    return [match[0], i + match[0].length];
  }
  throw new Error(`Unexpected character "${source[i]}" in the LaTeX answer.`);
}

function wrapUnaryFunctions(input: string) {
  let source = input;
  for (const name of [...UNARY_FUNCTIONS].sort((left, right) => right.length - left.length)) {
    let i = 0;
    let out = "";
    while (i < source.length) {
      const match = source.slice(i).match(new RegExp(`^\\b${name}\\b`));
      if (!match) {
        out += source[i];
        i += 1;
        continue;
      }
      let next = i + match[0].length;
      while (source[next] === " ") next += 1;
      if (source[next] === "(") {
        const [group, end] = readGroup(source, next);
        out += `${name}${group}`;
        i = end;
      } else {
        const [atom, end] = readAtom(source, next);
        out += `${name}(${atom})`;
        i = end;
      }
    }
    source = out;
  }
  return source;
}

function replaceAbsBars(source: string) {
  let text = source.replace(/\\left\s*\|/g, "|").replace(/\\right\s*\|/g, "|");
  text = text.replace(/\\lvert/g, "|").replace(/\\rvert/g, "|");
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] !== "|") {
      out += text[i];
      i += 1;
      continue;
    }
    const close = text.indexOf("|", i + 1);
    if (close < 0) throw new Error("Unbalanced |...| in the LaTeX answer.");
    out += ` abs(${text.slice(i + 1, close)}) `;
    i = close + 1;
  }
  return out;
}

function replaceFrac(source: string): string {
  const pattern = /\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/;
  let text = source;
  while (pattern.test(text)) {
    text = text.replace(pattern, "(($1)/($2))");
  }
  if (text.includes("\\frac")) throw new Error("Could not read a nested \\frac in the LaTeX answer.");
  return text;
}

export function latexToExpression(source: string) {
  let text = source.trim();
  if (!text) throw new Error("A LaTeX answer is required.");
  text = text.replace(/\$/g, "");
  text = text.replace(/\\left/g, "").replace(/\\right/g, "");
  text = text.replace(/\\,|\\;|\\!|\\quad|\\qquad/g, " ");
  text = text.replace(/\\cdot|\\times|\\ast/g, "*");
  text = text.replace(/\\div/g, "/");
  text = text.replace(/\\pm/g, "+");
  text = replaceFrac(text);
  text = text.replace(/\\sqrt\s*\{([^{}]*)\}/g, "sqrt($1)");
  text = text.replace(/\\sqrt\s*\(([^)]*)\)/g, "sqrt($1)");
  text = text.replace(/\\pi\b/gi, "pi");
  text = text.replace(/\\mathrm\{e\}|\\operatorname\{e\}/g, "e");
  text = text.replace(/\\ln\b/g, "ln");
  text = text.replace(/\\log\b/g, "log");
  text = text.replace(/\\sin\b/g, "sin");
  text = text.replace(/\\cos\b/g, "cos");
  text = text.replace(/\\tan\b/g, "tan");
  text = text.replace(/\\arcsin\b|\\asin\b/g, "asin");
  text = text.replace(/\\arccos\b|\\acos\b/g, "acos");
  text = text.replace(/\\arctan\b|\\atan\b/g, "atan");
  text = text.replace(/\\sinh\b/g, "sinh");
  text = text.replace(/\\cosh\b/g, "cosh");
  text = text.replace(/\\tanh\b/g, "tanh");
  text = text.replace(/\\exp\b/g, "exp");
  text = text.replace(/\\abs\b/g, "abs");
  text = replaceAbsBars(text);
  text = text.replace(/\^\{([^{}]*)\}/g, "^($1)");
  text = text.replace(/\{/g, "(").replace(/\}/g, ")");
  text = text.replace(/\s+/g, " ").trim();
  text = wrapUnaryFunctions(text);
  text = text.replace(/\bln\s*\(/g, "log(");
  text = text.replace(/(\d(?:\.\d+)?)([A-Za-z(])/g, (match, num: string, next: string, offset: number, whole: string) => {
    if (/^[eE]$/.test(next) && /^[+-]?\d/.test(whole.slice(offset + num.length + 1))) {
      return match;
    }
    return `${num}*${next}`;
  });
  text = text.replace(/([A-Za-z0-9)])\s+([A-Za-z])/g, "$1*$2");
  text = text.replace(/([A-Za-z0-9)])\s*\(/g, (match, left: string, offset: number, whole: string) => {
    const before = whole.slice(0, offset + left.length);
    if (new RegExp(`(?:^|[^A-Za-z])(?:${UNARY_FUNCTIONS.join("|")})$`).test(before)) {
      return match;
    }
    return `${left}*(`;
  });
  text = text.replace(/\)\s*([A-Za-z0-9])/g, ")*$1");
  text = text.replace(/\)\s*\(/g, ")*(");
  text = text.replace(/\^(\d+(?:\.\d+)?)/g, "^($1)");
  text = text.replace(/\^/g, "**");
  return text;
}

function compileLatex(expression: string) {
  const converted = latexToExpression(expression);
  try {
    return new Function("scope", `with (scope) { return (${converted}); }`);
  } catch {
    throw new Error("Could not parse that LaTeX answer.");
  }
}

const mathFns = {
  abs: Math.abs,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  exp: Math.exp,
  log: Math.log,
  ln: Math.log,
  log10: Math.log10,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  min: Math.min,
  max: Math.max,
};

function isDefined(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function randomIn(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function sampleValue() {
  const pick = Math.random();
  if (pick < 0.2) return randomIn(-10, 10);
  if (pick < 0.4) return randomIn(-3, 3);
  if (pick < 0.55) return randomIn(0.15, 6);
  if (pick < 0.7) return randomIn(-6, -0.15);
  if (pick < 0.85) return (Math.floor(randomIn(-8, 9)) || 1);
  return randomIn(-1, 1);
}

function evaluateCompiled(
  compiled: Function,
  variables: string[],
  constants: Record<string, number>,
  values: Record<string, number>
) {
  const scope: Record<string, number | ((...args: number[]) => number)> = {
    ...mathFns,
    ...constants,
    ...values,
  };
  try {
    const result = compiled(scope);
    if (typeof result !== "number") return Number.NaN;
    return result;
  } catch {
    return Number.NaN;
  }
}

export function splitEquation(source: string): { left: string; right: string } | null {
  let depth = 0;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "(" || ch === "{") depth += 1;
    else if (ch === ")" || ch === "}") depth = Math.max(0, depth - 1);
    else if (ch === "=" && depth === 0) {
      const left = source.slice(0, i).trim();
      const right = source.slice(i + 1).trim();
      if (!left || !right || right.includes("=")) return null;
      return { left, right };
    }
  }
  return null;
}

export function symbolicKind(answerType: string | undefined): "expr" | "eqn" | null {
  if (answerType === "latex" || answerType === "expr") return "expr";
  if (answerType === "eqn") return "eqn";
  return null;
}

export function prepareSymbolicAnswer(
  answerType: string,
  expression: string,
  variablesRaw: string,
  constantsRaw: string
) {
  const kind = symbolicKind(answerType);
  if (!kind) return null;
  const variables = parseSymbolList(variablesRaw);
  const constants = parseConstantMap(constantsRaw);
  const stored = expression.trim();
  if (kind === "eqn" && !splitEquation(stored)) {
    throw new Error("Write the equation as A=B, for example x^2+3x=0.");
  }
  const comparable =
    kind === "eqn"
      ? (() => {
          const parts = splitEquation(stored)!;
          return `(${parts.left})-(${parts.right})`;
        })()
      : stored;
  validateLatexSpec({ expression: comparable, variables, constants });
  return {
    latexVariables: variables,
    latexConstants: constants,
    latexTolerance: LATEX_TOLERANCE,
  };
}

export function judgeEquationAnswer(official: LatexSpec, submission: string): LatexJudgeResult {
  const stored = splitEquation(official.expression) || { left: official.expression, right: "0" };
  const given = splitEquation(submission);
  if (!given) {
    return { correct: false, reason: "Write the answer as A=B." };
  }
  return judgeLatexAnswer(
    {
      ...official,
      expression: `(${stored.left})-(${stored.right})`,
    },
    `(${given.left})-(${given.right})`
  );
}

export function judgeSymbolicAnswer(
  answerType: string | undefined,
  official: LatexSpec,
  submission: string
): LatexJudgeResult {
  if (symbolicKind(answerType) === "eqn") return judgeEquationAnswer(official, submission);
  return judgeLatexAnswer(official, submission);
}

export function judgeLatexAnswer(official: LatexSpec, submission: string): LatexJudgeResult {
  let officialFn: Function;
  let userFn: Function;
  try {
    officialFn = compileLatex(official.expression);
  } catch (error) {
    return { correct: false, reason: error instanceof Error ? error.message : "The official answer could not be parsed." };
  }
  try {
    userFn = compileLatex(submission);
  } catch (error) {
    return { correct: false, reason: error instanceof Error ? error.message : "Your answer could not be parsed." };
  }

  const tolerance = official.tolerance ?? LATEX_TOLERANCE;
  const constants = { ...DEFAULT_LATEX_CONSTANTS, ...official.constants };
  let compared = 0;
  for (let attempt = 0; attempt < 80 && compared < 12; attempt += 1) {
    const values: Record<string, number> = {};
    for (const name of official.variables) values[name] = sampleValue();
    const expected = evaluateCompiled(officialFn, official.variables, constants, values);
    const actual = evaluateCompiled(userFn, official.variables, constants, values);
    const officialDefined = isDefined(expected);
    const userDefined = isDefined(actual);
    if (!officialDefined && !userDefined) continue;
    compared += 1;
    if (!officialDefined && userDefined) continue;
    if (officialDefined && !userDefined) {
      return { correct: false, reason: "Your answer was undefined on a test case where the official answer is defined." };
    }
    if (Math.abs(expected - actual) > tolerance) {
      return { correct: false, reason: "Your answer did not match the official value within 10^{-3}." };
    }
  }

  if (compared === 0) {
    return { correct: true, reason: "Both answers were undefined on the sampled points." };
  }
  return { correct: true, reason: "Matched on random test cases." };
}
