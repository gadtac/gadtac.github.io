export const MAX_AFFILIATIONS = 8;
export const MAX_AFFILIATION_LENGTH = 80;

export function normalizeAffiliationList(value: unknown) {
  if (!Array.isArray(value)) return [] as string[];
  const seen = new Set<string>();
  const list: string[] = [];
  value.forEach((item) => {
    if (typeof item !== "string") return;
    const next = item.trim().slice(0, MAX_AFFILIATION_LENGTH);
    const key = next.toLowerCase();
    if (!next || seen.has(key) || list.length >= MAX_AFFILIATIONS) return;
    seen.add(key);
    list.push(next);
  });
  return list;
}

export function addAffiliation(list: string[], value: string) {
  return normalizeAffiliationList([...list, value]);
}

export function removeAffiliation(list: string[], index: number) {
  return list.filter((_, itemIndex) => itemIndex !== index);
}

export function showEmailPublicly(value: unknown) {
  return value === true;
}
