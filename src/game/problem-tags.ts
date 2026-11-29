export function normalizeProblemTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  const tags: string[] = [];
  const seen = new Set<string>();

  for (const candidate of value) {
    if (typeof candidate !== "string") continue;
    const tag = candidate.trim().replace(/\s+/g, " ");
    const normalized = tag.toLowerCase();
    if (!tag || seen.has(normalized)) continue;
    seen.add(normalized);
    tags.push(tag);
  }

  return tags;
}

export function splitProblemTagInput(value: string): string[] {
  return normalizeProblemTags(value.split(/[,\n]+/));
}
