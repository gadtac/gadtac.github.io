export type SchoolGlow = "gifted" | "science";

const MARKS: { short: string; kind: SchoolGlow; names: string[] }[] = [
  { short: "KSA", kind: "gifted", names: ["한국과학영재학교", "KSA"] },
  { short: "SSHS", kind: "science", names: ["서울과학고등학교", "서울과고", "SSHS"] },
  { short: "GSHS", kind: "science", names: ["경기과학고등학교", "경기과고", "GSHS"] },
  { short: "DSHS", kind: "science", names: ["대구과학고등학교", "대구과고", "DSHS"] },
  { short: "ΔSHS", kind: "science", names: ["대전과학고등학교", "대전과고", "ΔSHS"] },
  { short: "GSA", kind: "science", names: ["광주과학고등학교", "광주과고", "광주가고", "GSA"] },
  { short: "SASA", kind: "gifted", names: ["세종과학예술영재학교", "SASA"] },
  { short: "IASA", kind: "gifted", names: ["인천과학예술영재학교", "IASA"] },
  { short: "ΓASA", kind: "science", names: ["경기북과학고등학교", "경기북과고", "ΓASA"] },
];

export function schoolMark(name: string): { label: string; kind: SchoolGlow | null; title: string } {
  const trimmed = name.trim();
  const folded = trimmed.toLocaleLowerCase();
  const ranked = [...MARKS].sort(
    (left, right) =>
      Math.max(...right.names.map((item) => item.length)) -
      Math.max(...left.names.map((item) => item.length))
  );
  for (const mark of ranked) {
    if (mark.names.some((alias) => alias.toLocaleLowerCase() === folded)) {
      return { label: mark.short, kind: mark.kind, title: trimmed };
    }
  }
  return { label: trimmed, kind: null, title: trimmed };
}
