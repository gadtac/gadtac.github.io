export const CATEGORY_TYPES = [
  {
    id: "classification",
    label: "Study classification",
    hint: "The subject this Gamma is about, such as Physics or Mathematics.",
  },
  {
    id: "objective",
    label: "Objective",
    hint: "Why people are here: exams, learning, studying, or study as a way of life.",
  },
  {
    id: "affiliation",
    label: "Organization / Affiliation",
    hint: "A school, university, lab, or other group, such as Seoul National University.",
  },
] as const;

export type CategoryType = (typeof CATEGORY_TYPES)[number]["id"];

export const CLASSIFICATION_SUGGESTIONS = [
  "Mathematics",
  "Physics",
  "Chemistry",
  "Biology",
  "Computer Science",
  "Engineering",
  "Humanities",
  "Social Sciences",
  "Language",
  "Arts",
];

export const OBJECTIVE_SUGGESTIONS = [
  "Exams",
  "Learning",
  "Studying",
  "Study",
  "Research",
  "Competition",
  "Teaching",
];

export const FORUM_RECOMMENDED_MIN_UPVOTES = 128;

export const STUDY_VS_STUDYING_NOTICE = {
  title: "Study and Studying are not the same",
  body: "Use Study when this Gamma exists because the members love studying itself. They are here to keep growing, like a small group of scholars, not to hang out and not just to get through a test. Use Studying when this is an ordinary study group with a practical goal: an exam, a class, homework, a contest, or another outside purpose.",
};

export function categoryTypeLabel(type: string) {
  return CATEGORY_TYPES.find((entry) => entry.id === type)?.label ?? type;
}

export function suggestionsFor(type: CategoryType) {
  if (type === "classification") return CLASSIFICATION_SUGGESTIONS;
  if (type === "objective") return OBJECTIVE_SUGGESTIONS;
  return [];
}

export type GammaRole = "owner" | "manager" | "member";

export type GammaPerson = {
  uid: string;
  nickname: string;
  role: GammaRole;
  banned: boolean;
};

export function normalizeRole(value: unknown): GammaRole {
  if (value === "owner" || value === "manager") return value;
  return "member";
}

export function personRole(people: Record<string, GammaPerson>, uid: string | undefined): GammaRole | null {
  if (!uid) return null;
  return people[uid]?.role ?? null;
}

export function isOwner(people: Record<string, GammaPerson>, uid: string | undefined) {
  return !!uid && people[uid]?.role === "owner" && !people[uid]?.banned;
}

export function isManager(people: Record<string, GammaPerson>, uid: string | undefined) {
  return !!uid && people[uid]?.role === "manager" && !people[uid]?.banned;
}

export function isStaff(people: Record<string, GammaPerson>, uid: string | undefined) {
  return isOwner(people, uid) || isManager(people, uid);
}

export function isBanned(people: Record<string, GammaPerson>, uid: string | undefined) {
  return !!uid && people[uid]?.banned === true;
}
