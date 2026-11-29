export const DIFFICULTY_VOTES = ["N", "Z", "Q", "R", "C", "H", "O", "S"] as const;
export type DifficultyVote = (typeof DIFFICULTY_VOTES)[number];

export const DIFFICULTY_COLORS: Record<string, string> = {
  "0": "#ffffff",
  N: "#999999",
  Z: "#cd7f32",
  Q: "#c0c0c0",
  R: "#ffd700",
  C: "#00ffff",
  H: "#00ff00",
  O: "#888888",
  S: "#800080",
};

export const DIFFICULTY_RANK: Record<DifficultyVote, number> = {
  N: 0,
  Z: 1,
  Q: 2,
  R: 3,
  C: 4,
  H: 5,
  O: 6,
  S: 7,
};

export function isDifficultyVote(value: string): value is DifficultyVote {
  return (DIFFICULTY_VOTES as readonly string[]).includes(value);
}

export function trimmedMean(values: number[], trimRatio = 0.15) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const drop = Math.floor(sorted.length * trimRatio);
  const kept = drop > 0 ? sorted.slice(drop, sorted.length - drop) : sorted;
  const used = kept.length > 0 ? kept : sorted;
  return used.reduce((sum, value) => sum + value, 0) / used.length;
}

export function communityDifficultyFromVotes(votes: string[]): DifficultyVote | null {
  const ranks = votes.filter(isDifficultyVote).map((vote) => DIFFICULTY_RANK[vote]);
  const mean = trimmedMean(ranks, 0.15);
  if (mean === null) return null;
  const index = Math.min(DIFFICULTY_VOTES.length - 1, Math.max(0, Math.round(mean)));
  return DIFFICULTY_VOTES[index];
}

export function displayDifficulty(problem: {
  difficulty?: string;
  communityDifficulty?: string;
}) {
  if (problem.communityDifficulty && isDifficultyVote(problem.communityDifficulty)) {
    return problem.communityDifficulty;
  }
  return problem.difficulty || "0";
}
