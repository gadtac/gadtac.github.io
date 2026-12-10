import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { getUserDocument } from "../user-document";
import { displayDifficulty } from "./difficulty";
import { normalizeProblemTags } from "./problem-tags";
import { parseCourseItems } from "./courses";

export type AttachableProblem = {
  kind: "gadtac" | "local" | "course" | "set" | "project" | "quote";
  id: string;
  number?: number;
  title: string;
  difficulty: string;
  tags: string[];
  meta?: string;
  ownerUID?: string;
  href?: string;
  quote?: string;
  accent?: string;
  shared?: boolean;
  solved?: boolean;
  linkAccess?: boolean;
  owned?: boolean;
  canEdit?: boolean;
  projectCollection?: "notebooks" | "localProblems";
};

export type AttachTab = "solved" | "search" | "solvedLocal" | "myLocal" | "courses" | "sets";

let officialCache: AttachableProblem[] | null = null;
let officialPromise: Promise<AttachableProblem[]> | null = null;

function toOfficial(id: string, data: Record<string, unknown>): AttachableProblem | null {
  const number = typeof data.number === "number" ? data.number : Number(data.number);
  if (!Number.isFinite(number)) return null;
  return {
    kind: "gadtac",
    id,
    number,
    title: String(data.name ?? "Untitled"),
    difficulty: displayDifficulty({
      difficulty: typeof data.difficulty === "string" ? data.difficulty : undefined,
      communityDifficulty: typeof data.communityDifficulty === "string" ? data.communityDifficulty : undefined,
    }),
    tags: normalizeProblemTags(data.tags),
  };
}

function toLocal(id: string, data: Record<string, unknown>): AttachableProblem {
  return {
    kind: "local",
    id,
    title: String(data.title ?? "Untitled"),
    difficulty: typeof data.difficulty === "string" ? data.difficulty : "0",
    tags: normalizeProblemTags(data.tags),
  };
}

function timestampValue(data: Record<string, unknown>) {
  const raw = data.timestamp;
  if (raw && typeof raw === "object" && "toMillis" in raw && typeof raw.toMillis === "function") {
    return raw.toMillis();
  }
  if (typeof raw === "string") {
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function problemChatLink(problem: AttachableProblem) {
  if (problem.href) return problem.href;
  if (problem.kind === "gadtac") return `/problems/${problem.number}`;
  if (problem.kind === "local") return `/view-local-problem/${encodeURIComponent(problem.id)}`;
  if (problem.kind === "course") return `/courses/${encodeURIComponent(problem.id)}`;
  if (problem.kind === "project") return `/notes/${encodeURIComponent(problem.id)}`;
  if (problem.kind === "quote") return "";
  return `/problem-sets?open=${encodeURIComponent(problem.id)}`;
}

export function appendProblemLink(current: string, problem: AttachableProblem) {
  const piece = problem.quote?.trim() || problemChatLink(problem);
  if (!piece) return current;
  const trimmed = current.replace(/\s+$/, "");
  return trimmed ? `${trimmed}\n${piece}` : piece;
}

export function matchesAttachQuery(problem: AttachableProblem, rawQuery: string) {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = [
    problem.title,
    problem.difficulty,
    problem.kind,
    problem.meta ?? "",
    problem.id,
    problem.number != null ? String(problem.number) : "",
    ...problem.tags,
  ]
    .join(" ")
    .toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export async function loadOfficialProblems(): Promise<AttachableProblem[]> {
  if (officialCache) return officialCache;
  if (!officialPromise) {
    officialPromise = getDocs(collection(db, "problems"))
      .then((snapshot) => {
        officialCache = snapshot.docs
          .map((entry) => toOfficial(entry.id, entry.data() as Record<string, unknown>))
          .filter((problem): problem is AttachableProblem => Boolean(problem))
          .sort((left, right) => (right.number ?? 0) - (left.number ?? 0));
        return officialCache;
      })
      .catch((error) => {
        officialPromise = null;
        throw error;
      });
  }
  return officialPromise;
}

export async function loadSolvedOfficialProblems(uid: string): Promise<AttachableProblem[]> {
  const userDoc = await getUserDocument(uid);
  const solved = (userDoc?.data()?.solvedProblems || []).filter(
    (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
  );
  const official = await loadOfficialProblems();
  const byNumber = new Map(
    official.filter((problem) => problem.number != null).map((problem) => [problem.number!, problem])
  );
  return [...solved]
    .reverse()
    .map((number) => byNumber.get(number))
    .filter((problem): problem is AttachableProblem => Boolean(problem));
}

export async function loadSolvedLocalProblems(uid: string): Promise<AttachableProblem[]> {
  const snapshot = await getDocs(
    query(collection(db, "localProblems"), where("solvers", "array-contains", uid))
  );
  return snapshot.docs
    .map((entry) => {
      const data = entry.data() as Record<string, unknown>;
      return { problem: toLocal(entry.id, data), time: timestampValue(data) };
    })
    .sort((left, right) => right.time - left.time)
    .map((entry) => entry.problem);
}

export async function loadAttachableCourses(uid: string): Promise<AttachableProblem[]> {
  const [publicSnapshot, ownedSnapshot, sharedSnapshot] = await Promise.all([
    getDocs(query(collection(db, "courses"), where("isPublic", "==", true))),
    getDocs(query(collection(db, "courses"), where("ownerUID", "==", uid))),
    getDocs(query(collection(db, "courses"), where("sharedWith", "array-contains", uid))),
  ]);
  const documents = Array.from(
    new Map(
      [...publicSnapshot.docs, ...ownedSnapshot.docs, ...sharedSnapshot.docs]
        .map((entry) => [entry.id, entry] as const)
    ).values()
  );
  return documents
    .flatMap((entry) => {
      const data = entry.data() as Record<string, unknown>;
      const ownerUID = typeof data.ownerUID === "string" ? data.ownerUID : "";
      const isPublic = data.isPublic === true;
      const sharedWith = Array.isArray(data.sharedWith) ? data.sharedWith : [];
      if (!isPublic && ownerUID !== uid && !sharedWith.includes(uid)) return [];
      const items = parseCourseItems(data.items);
      const notes = items.filter((item) => item.type === "note").length;
      const problems = items.filter((item) => item.type === "local").length;
      return [
        {
          kind: "course" as const,
          id: entry.id,
          title: String(data.name ?? "Untitled course"),
          difficulty: "",
          tags: [],
          meta: `${notes} notes · ${problems} problems`,
          ownerUID,
        },
      ];
    })
    .sort((left, right) => left.title.localeCompare(right.title));
}

export async function loadAttachableSets(uid: string): Promise<AttachableProblem[]> {
  const [publicSnapshot, ownedSnapshot, sharedSnapshot] = await Promise.all([
    getDocs(query(collection(db, "problemSets"), where("isPublic", "==", true))),
    getDocs(query(collection(db, "problemSets"), where("ownerUID", "==", uid))),
    getDocs(query(collection(db, "problemSets"), where("sharedWith", "array-contains", uid))),
  ]);
  const documents = Array.from(
    new Map(
      [...publicSnapshot.docs, ...ownedSnapshot.docs, ...sharedSnapshot.docs]
        .map((entry) => [entry.id, entry] as const)
    ).values()
  );
  return documents
    .flatMap((entry) => {
      const data = entry.data() as Record<string, unknown>;
      const ownerUID = typeof data.ownerUID === "string" ? data.ownerUID : "";
      const isPublic =
        data.isPublic === true ||
        (ownerUID === uid && !Object.prototype.hasOwnProperty.call(data, "isPublic"));
      const sharedWith = Array.isArray(data.sharedWith) ? data.sharedWith : [];
      if (!isPublic && ownerUID !== uid && !sharedWith.includes(uid)) return [];
      const count = Array.isArray(data.problems) ? data.problems.length : 0;
      return [
        {
          kind: "set" as const,
          id: entry.id,
          title: String(data.name ?? "Untitled problem set"),
          difficulty: "",
          tags: [],
          meta: `${count} problems`,
          ownerUID,
        },
      ];
    })
    .sort((left, right) => left.title.localeCompare(right.title));
}

export async function loadCreatedLocalProblems(uid: string): Promise<AttachableProblem[]> {
  const snapshot = await getDocs(
    query(collection(db, "localProblems"), where("ownerId", "==", uid))
  );
  return snapshot.docs
    .map((entry) => {
      const data = entry.data() as Record<string, unknown>;
      return { problem: toLocal(entry.id, data), time: timestampValue(data) };
    })
    .sort((left, right) => right.time - left.time)
    .map((entry) => entry.problem);
}
