import type { Flashcard, ListItem, PortfolioKind } from "../components/portfolio-body";

export type NotesDraft = {
  projectId: string | null;
  kind: PortfolioKind;
  title: string;
  pages: string[];
  pageIndex: number;
  items: ListItem[];
  grid: string[][];
  cards?: Flashcard[];
  input: string;
  notice?: string;
  noticeEnabled?: boolean;
  noticePasswordHash?: string;
  noticePasswordPending?: boolean;
  savedAt: number;
  editStartedAt: number;
  accumulatedEditMs?: number;
  accumulatedBytes?: number;
};

export const NOTES_DRAFT_MIN_CONTENT_BYTES = 25;
export const NOTES_DRAFT_MIN_EDIT_DURATION_MS = 60_000;

const keyFor = (uid: string) => `gadtac-editor-draft:${uid}:notes`;

export function readNotesDraft(uid: string): NotesDraft | null {
  try {
    const raw = window.localStorage.getItem(keyFor(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as NotesDraft;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.savedAt !== "number") return null;
    if (typeof parsed.editStartedAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeNotesDraft(uid: string, draft: NotesDraft) {
  try {
    window.localStorage.setItem(keyFor(uid), JSON.stringify(draft));
  } catch {
    // quota / private mode
  }
}

export function clearNotesDraft(uid: string) {
  try {
    window.localStorage.removeItem(keyFor(uid));
  } catch {
    // ignore
  }
}

export function notesDraftHasContent(draft: NotesDraft) {
  if (draft.title.trim()) return true;
  if (draft.input.trim()) return true;
  if (draft.pages.some((page) => page.trim())) return true;
  if (draft.items.some((item) => item.text.trim())) return true;
  if (draft.grid.some((row) => row.some((cell) => cell.trim()))) return true;
  if ((draft.cards ?? []).some((card) => card.front.trim() || card.back.trim())) return true;
  if ((draft.notice ?? "").trim()) return true;
  return false;
}

export function notesDraftSignature(draft: NotesDraft) {
  return JSON.stringify([
    draft.kind,
    draft.title,
    draft.pages,
    draft.items,
    draft.grid,
    draft.cards ?? [],
    draft.noticeEnabled === true,
    draft.notice ?? "",
    draft.noticePasswordHash ?? "",
    draft.noticePasswordPending === true,
  ]);
}

export function notesDraftContentBytes(draft: NotesDraft) {
  const cards = draft.cards ?? [];
  const content =
    draft.kind === "notebook"
      ? draft.pages.filter((page) => page.trim()).join("\n")
      : draft.kind === "list"
        ? draft.items
            .filter((item) => item.text.trim())
            .map((item) => `${item.checked ? "[x] " : ""}${item.text}`)
            .join("\n")
        : draft.kind === "flashcard"
          ? cards
              .filter((card) => card.front.trim() || card.back.trim())
              .map((card) => `${card.front}\n${card.back}`)
              .join("\n")
          : draft.grid
              .flat()
              .filter((cell) => cell.trim())
              .join("\n");
  const notice = (draft.notice ?? "").trim() ? draft.notice ?? "" : "";
  return new TextEncoder().encode(notice ? `${content}\n${notice}` : content).length;
}

export type UnsavedProgress = {
  editMs: number;
  bytes: number;
};

const progressKey = (uid: string) => `gadtac-editor-progress:${uid}`;

function progressId(projectId: string | null) {
  return projectId ?? "new";
}

function readProgressBook(uid: string): Record<string, UnsavedProgress> {
  try {
    const raw = window.localStorage.getItem(progressKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, UnsavedProgress>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function readUnsavedProgress(uid: string, projectId: string | null): UnsavedProgress {
  const entry = readProgressBook(uid)[progressId(projectId)];
  return {
    editMs: typeof entry?.editMs === "number" ? entry.editMs : 0,
    bytes: typeof entry?.bytes === "number" ? entry.bytes : 0,
  };
}

export function writeUnsavedProgress(uid: string, projectId: string | null, progress: UnsavedProgress) {
  try {
    const book = readProgressBook(uid);
    book[progressId(projectId)] = {
      editMs: Math.max(0, progress.editMs),
      bytes: Math.max(0, progress.bytes),
    };
    window.localStorage.setItem(progressKey(uid), JSON.stringify(book));
  } catch {
    // quota / private mode
  }
}

export function clearUnsavedProgress(uid: string, projectId: string | null) {
  try {
    const book = readProgressBook(uid);
    delete book[progressId(projectId)];
    window.localStorage.setItem(progressKey(uid), JSON.stringify(book));
  } catch {
    // ignore
  }
}

export function isRestorableNotesDraft(draft: NotesDraft) {
  const bytes = Math.max(notesDraftContentBytes(draft), draft.accumulatedBytes ?? 0);
  const elapsed =
    draft.accumulatedEditMs ?? Math.max(0, draft.savedAt - draft.editStartedAt);
  return (
    notesDraftHasContent(draft) &&
    bytes > NOTES_DRAFT_MIN_CONTENT_BYTES &&
    elapsed > NOTES_DRAFT_MIN_EDIT_DURATION_MS
  );
}

export const EDITOR_RESTORE_PROMPT =
  "GADTAC Editor saved a draft of your work. Would you like to restore it?";
