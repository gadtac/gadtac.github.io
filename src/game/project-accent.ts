const PROJECT_PALETTE = [
  "#1d9bf0",
  "#2ecc71",
  "#e67e22",
  "#a855f7",
  "#f43f5e",
  "#14b8a6",
  "#6366f1",
  "#ec4899",
  "#22d3ee",
  "#84cc16",
  "#fb7185",
  "#38bdf8",
];

export function projectAccent(id: string) {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return PROJECT_PALETTE[(hash >>> 0) % PROJECT_PALETTE.length];
}
