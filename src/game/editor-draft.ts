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
};

const keyFor = (uid: string) => `gadtac-editor-draft:${uid}:notes`;

export function readNotesDraft(uid: string): NotesDraft | null {
  try {
    const raw = window.localStorage.getItem(keyFor(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as NotesDraft;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.savedAt !== "number") return null;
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

export const EDITOR_RESTORE_PROMPT =
  "You have been unfucked! GADTAC Editor saved your work! Restore?";
