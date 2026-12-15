export const ANSWER_KINDS = ["str", "dig3", "dig5", "dig7", "expr", "eqn"] as const;
export type AnswerKind = (typeof ANSWER_KINDS)[number];

export function normalizeAnswerKind(value: unknown): AnswerKind {
  if (value === "latex" || value === "expr") return "expr";
  if (value === "eqn") return "eqn";
  if (value === "dig3" || value === "dig5" || value === "dig7" || value === "str") return value;
  return "str";
}

export function isTextAnswer(kind: string | undefined) {
  return !kind || kind === "str" || kind === "latex" || kind === "expr" || kind === "eqn";
}

export function answerLimitOf(value: unknown): number | null {
  const count = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(count) || count <= 0) return null;
  return Math.min(4000, Math.floor(count));
}

export function exceedsAnswerLimit(text: string, limit: unknown) {
  const max = answerLimitOf(limit);
  return max != null && [...text.trim()].length > max;
}

export function parseSubtaskList(raw: string) {
  return raw
    .split(/[,\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 40);
}

export function subtaskListOf(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item).trim()).filter(Boolean);
}
