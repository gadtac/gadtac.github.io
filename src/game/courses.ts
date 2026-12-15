import { normalizeProblemTags } from "./problem-tags";

export type CourseItemType = "note" | "local";

export type CourseItem = {
  type: CourseItemType;
  id: string;
  title: string;
  difficulty?: string;
  tags?: string[];
};

export type Course = {
  id: string;
  name: string;
  description: string;
  ownerUID: string;
  ownerName: string;
  items: CourseItem[];
  createdAt: number;
  isPublic: boolean;
  sharedWith?: string[];
  linkAccess?: boolean;
  editLinkAccess?: boolean;
  blockedViewers?: string[];
  blockedEditors?: string[];
};

export function courseItemKey(item: Pick<CourseItem, "type" | "id">) {
  return `${item.type}:${item.id}`;
}

export function serializeCourseItem(item: CourseItem): CourseItem {
  const payload: CourseItem = {
    type: item.type,
    id: item.id,
    title: item.title,
  };
  if (item.type === "local") {
    payload.difficulty = item.difficulty || "0";
    payload.tags = normalizeProblemTags(item.tags);
  }
  return payload;
}

export function parseCourseItems(raw: unknown): CourseItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const data = entry as Record<string, unknown>;
    const type = data.type === "note" || data.type === "local" ? data.type : null;
    const id = typeof data.id === "string" ? data.id.trim() : "";
    const title = typeof data.title === "string" ? data.title.trim() : "";
    if (!type || !id) return [];
    return [
      {
        type,
        id,
        title: title || (type === "note" ? "Untitled note" : "Untitled problem"),
        difficulty: typeof data.difficulty === "string" ? data.difficulty : undefined,
        tags: normalizeProblemTags(data.tags),
      },
    ];
  });
}

export function parseCompletedKeys(raw: unknown) {
  if (!Array.isArray(raw)) return [] as string[];
  return raw.filter((value): value is string => typeof value === "string" && value.length > 0);
}
