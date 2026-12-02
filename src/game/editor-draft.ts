import type { ListItem, PortfolioKind } from "../components/portfolio-body";

export type NotesDraft = {
  projectId: string | null;
  kind: PortfolioKind;
  title: string;
  pages: string[];
  pageIndex: number;
  items: ListItem[];
  grid: string[][];
  input: string;
  savedAt: number;
  editStartedAt: number;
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
  return false;
}

export function notesDraftSignature(draft: NotesDraft) {
  return JSON.stringify([draft.kind, draft.title, draft.pages, draft.items, draft.grid]);
}

export function notesDraftContentBytes(draft: NotesDraft) {
  const content =
    draft.kind === "notebook"
      ? draft.pages.filter((page) => page.trim()).join("\n")
      : draft.kind === "list"
        ? draft.items
            .filter((item) => item.text.trim())
            .map((item) => `${item.checked ? "[x] " : ""}${item.text}`)
            .join("\n")
        : draft.grid
            .flat()
            .filter((cell) => cell.trim())
            .join("\n");
  return new TextEncoder().encode(content).length;
}

export function isRestorableNotesDraft(draft: NotesDraft) {
  return (
    notesDraftHasContent(draft) &&
    notesDraftContentBytes(draft) > NOTES_DRAFT_MIN_CONTENT_BYTES &&
    draft.savedAt - draft.editStartedAt > NOTES_DRAFT_MIN_EDIT_DURATION_MS
  );
}

export const EDITOR_RESTORE_PROMPT =
  "GADTAC Editor saved a draft of your work. Would you like to restore it?";
