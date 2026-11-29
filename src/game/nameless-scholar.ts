export const NAMELESS_SCHOLAR = "Nameless Scholar";

export function isNamelessScholarName(name?: string | null): boolean {
  const trimmed = (name ?? "").trim();
  return trimmed === "" || trimmed === NAMELESS_SCHOLAR;
}
