import { DIFFICULTY_RANK, isDifficultyVote, type DifficultyVote } from "./difficulty";

export const DIFFICULTY_POINTS: Record<DifficultyVote, number> = {
  N: 4,
  Z: 8,
  Q: 14,
  R: 18,
  C: 23,
  H: 27,
  O: 30,
  S: 35,
};

export type BadgeDef = {
  id: string;
  name: string;
  description: string;
};

export const BADGE_CATALOG: BadgeDef[] = [
  {
    id: "gadtac",
    name: "GADTAC!",
    description: "Solved more than one problem",
  },
  ...Array.from({ length: 10 }, (_, index) => {
    const power = index + 1;
    const days = 2 ** power;
    return {
      id: `two_power_${power}`,
      name: `Two to the power of ${power}`,
      description: `Continue your streak for ${days} days`,
    };
  }),
  {
    id: "comment_10",
    name: "Footnote",
    description: "Leave 10 comments",
  },
  {
    id: "comment_100",
    name: "Marginalia",
    description: "Leave 100 comments",
  },
  {
    id: "comment_1000",
    name: "Scholiast",
    description: "Leave 1,000 comments",
  },
];

export const BADGE_BY_ID = Object.fromEntries(
  BADGE_CATALOG.map((badge) => [badge.id, badge])
) as Record<string, BadgeDef>;

export type RatingBreakdown = {
  sigma1: number;
  sigma2: number;
  sigma3: number;
  rating: number;
};

export function difficultyPoints(difficulty: string) {
  return isDifficultyVote(difficulty) ? DIFFICULTY_POINTS[difficulty] : 0;
}

export function difficultyRank(difficulty: string) {
  return isDifficultyVote(difficulty) ? DIFFICULTY_RANK[difficulty] : -1;
}

export function computeSigma1(difficulties: string[]) {
  return difficulties
    .map(difficultyPoints)
    .sort((left, right) => right - left)
    .slice(0, 100)
    .reduce((sum, points) => sum + points, 0);
}

export function computeSigma2(solvedCount: number) {
  const n = Math.max(0, solvedCount);
  return Math.floor(220 * (1 - 0.999 ** n));
}

export function computeSigma3(createdCount: number, contributionCount: number) {
  const x = Math.max(0, createdCount + 0.1 * contributionCount);
  return Math.floor(100 * (1 - 0.997 ** x));
}

export function computeRating(input: {
  difficulties: string[];
  solvedCount: number;
  createdCount: number;
  contributionCount: number;
}): RatingBreakdown {
  const sigma1 = computeSigma1(input.difficulties);
  const sigma2 = computeSigma2(input.solvedCount);
  const sigma3 = computeSigma3(input.createdCount, input.contributionCount);
  return {
    sigma1,
    sigma2,
    sigma3,
    rating: sigma1 + sigma2 + sigma3,
  };
}

export function earnedBadgeIds(solvedCount: number, streak: number, commentCount = 0) {
  const ids: string[] = [];
  if (solvedCount >= 1) ids.push("gadtac");
  for (let power = 1; power <= 10; power += 1) {
    if (streak >= 2 ** power) ids.push(`two_power_${power}`);
  }
  if (commentCount >= 10) ids.push("comment_10");
  if (commentCount >= 100) ids.push("comment_100");
  if (commentCount >= 1000) ids.push("comment_1000");
  return ids;
}

export function commentCountFrom(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

export function badgesFromIds(ids: string[]) {
  return ids
    .map((id) => BADGE_BY_ID[id])
    .filter((badge): badge is BadgeDef => Boolean(badge));
}

const RATING_TIERS = [
  { minimum: 3450, status: "Potassium", color: "#14B8A6" },
  { minimum: 3301, status: "Sodium", color: "#EF4444" },
  { minimum: 3001, status: "Platinum", color: "#38BDF8" },
  { minimum: 2601, status: "Palladium", color: "#F472B6" },
  { minimum: 2201, status: "Mercury", color: "#8B5CF6" },
  { minimum: 2001, status: "Gold", color: "#FACC15" },
  { minimum: 1701, status: "Silver", color: "#F1F5F9" },
  { minimum: 1351, status: "Tin", color: "#3B82F6" },
  { minimum: 951, status: "Nickel", color: "#10B981" },
  { minimum: 601, status: "Copper", color: "#F97316" },
  { minimum: 351, status: "Zinc", color: "#84CC16" },
  { minimum: 201, status: "Aluminum", color: "#CBD5E1" },
  { minimum: 141, status: "Lead", color: "#A16207" },
  { minimum: 71, status: "Magnesium", color: "#06B6D4" },
  { minimum: 0, status: "Iron", color: "#9CA3AF" },
] as const;

function ratingTier(rating: number) {
  return (
    RATING_TIERS.find((tier) => rating >= tier.minimum) ??
    RATING_TIERS[RATING_TIERS.length - 1]
  );
}

export function ratingColor(rating: number) {
  return ratingTier(rating).color;
}

export function ratingStatus(rating: number) {
  return ratingTier(rating).status;
}

export function storedRatingStatusField(data: Record<string, unknown> | undefined) {
  if (!data) return undefined;
  const value = data.ratingStatus ?? data.status ?? data.tier;
  return typeof value === "string" ? value : undefined;
}
