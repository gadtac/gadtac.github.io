import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "../firebase";
import {
  asPortfolioKind,
  parseFlashcards,
  type Flashcard,
  type ListItem,
  type PortfolioKind,
} from "../components/portfolio-body";
import {
  parseSpreadsheetGrid,
  serializeSpreadsheetGrid,
} from "./spreadsheet-grid";

export const DELETED_WORK_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type DeletedWorkKind = PortfolioKind | "notebook-page";

export type DeletedNotebookPayload = {
  title: string;
  kind: PortfolioKind;
  pages: string[];
  items: ListItem[];
  grid: string;
  cards?: Flashcard[];
  context: string;
  authors: string[];
  owner: string;
};

export type DeletedWork = {
  id: string;
  kind: DeletedWorkKind;
  title: string;
  pageNumber?: number;
  pageContent?: string;
  notebookId?: string;
  payload?: DeletedNotebookPayload;
  deletedAt: number;
};

function col(uid: string) {
  return collection(db, "users", uid, "deletedWork");
}

function parseItem(id: string, data: Record<string, unknown>): DeletedWork | null {
  const kind = data.kind;
  if (
    kind !== "notebook" &&
    kind !== "list" &&
    kind !== "spreadsheet" &&
    kind !== "flashcard" &&
    kind !== "notebook-page"
  ) {
    return null;
  }
  const deletedAt = typeof data.deletedAt === "number" ? data.deletedAt : 0;
  const rawPayload =
    data.payload && typeof data.payload === "object"
      ? (data.payload as Record<string, unknown>)
      : null;
  const payload: DeletedNotebookPayload | undefined = rawPayload
    ? {
        title: typeof rawPayload.title === "string" ? rawPayload.title : "",
        kind: asPortfolioKind(rawPayload.kind),
        pages: Array.isArray(rawPayload.pages)
          ? rawPayload.pages.filter((page): page is string => typeof page === "string")
          : [],
        items: Array.isArray(rawPayload.items) ? (rawPayload.items as ListItem[]) : [],
        grid:
          typeof rawPayload.grid === "string"
            ? rawPayload.grid
            : serializeSpreadsheetGrid(parseSpreadsheetGrid(rawPayload.grid)),
        cards: parseFlashcards(rawPayload.cards),
        context: typeof rawPayload.context === "string" ? rawPayload.context : "",
        authors: Array.isArray(rawPayload.authors)
          ? rawPayload.authors.filter((author): author is string => typeof author === "string")
          : [],
        owner: typeof rawPayload.owner === "string" ? rawPayload.owner : "",
      }
    : undefined;

  return {
    id,
    kind,
    title: typeof data.title === "string" ? data.title : "",
    pageNumber: typeof data.pageNumber === "number" ? data.pageNumber : undefined,
    pageContent: typeof data.pageContent === "string" ? data.pageContent : undefined,
    notebookId: typeof data.notebookId === "string" ? data.notebookId : undefined,
    payload,
    deletedAt,
  };
}

export async function purgeExpiredDeletedWork(uid: string) {
  const cutoff = Date.now() - DELETED_WORK_MAX_AGE_MS;
  const snapshot = await getDocs(col(uid));
  await Promise.all(
    snapshot.docs
      .filter((entry) => {
        const deletedAt = entry.data().deletedAt;
        return typeof deletedAt !== "number" || deletedAt < cutoff;
      })
      .map((entry) => deleteDoc(entry.ref))
  );
}

export async function listDeletedWork(uid: string): Promise<DeletedWork[]> {
  await purgeExpiredDeletedWork(uid);
  const snapshot = await getDocs(col(uid));
  return snapshot.docs
    .map((entry) => parseItem(entry.id, entry.data()))
    .filter((item): item is DeletedWork => Boolean(item))
    .sort((a, b) => b.deletedAt - a.deletedAt);
}

export async function addDeletedWork(
  uid: string,
  item: Omit<DeletedWork, "id" | "deletedAt"> & { deletedAt?: number }
) {
  const ref = doc(col(uid));
  const deletedAt = item.deletedAt ?? Date.now();
  await setDoc(ref, { ...item, deletedAt });
  return ref.id;
}

export async function permanentlyDeleteWork(uid: string, id: string) {
  await deleteDoc(doc(db, "users", uid, "deletedWork", id));
}

export async function emptyDeletedWork(uid: string) {
  const snapshot = await getDocs(col(uid));
  await Promise.all(snapshot.docs.map((entry) => deleteDoc(entry.ref)));
}

export async function restoreDeletedWork(
  uid: string,
  item: DeletedWork
): Promise<{ notebookId: string; data: DeletedNotebookPayload }> {
  if (item.kind === "notebook-page") {
    const notebookId = item.notebookId;
    const pageContent = item.pageContent ?? "";
    const pageNumber = item.pageNumber ?? 1;
    if (notebookId) {
      const snap = await getDoc(doc(db, "notebooks", notebookId));
      if (snap.exists()) {
        const current = snap.data();
        const pages = Array.isArray(current.pages)
          ? current.pages.map((page) => (typeof page === "string" ? page : ""))
          : typeof current.context === "string" && current.context
            ? [current.context]
            : [""];
        const index = Math.min(Math.max(0, pageNumber - 1), pages.length);
        pages.splice(index, 0, pageContent);
        const payload: DeletedNotebookPayload = {
          title: typeof current.title === "string" ? current.title : item.title,
          kind: "notebook",
          pages,
          items: [],
          grid: "",
          context: pages[0] || "",
          authors: Array.isArray(current.authors) ? current.authors.filter((a) => typeof a === "string") : [uid],
          owner: typeof current.owner === "string" ? current.owner : uid,
        };
        await updateDoc(doc(db, "notebooks", notebookId), {
          pages,
          context: pages[0] || "",
          updatedAt: new Date().toISOString(),
        });
        await permanentlyDeleteWork(uid, item.id);
        return { notebookId, data: payload };
      }
    }
    const payload: DeletedNotebookPayload = {
      title: item.title || "Untitled",
      kind: "notebook",
      pages: [pageContent],
      items: [],
      grid: "",
      context: pageContent,
      authors: [uid],
      owner: uid,
    };
    const created = await writeNotebook(uid, payload);
    await permanentlyDeleteWork(uid, item.id);
    return created;
  }

  const payload = item.payload ?? {
    title: item.title || "Untitled",
    kind: asPortfolioKind(item.kind),
    pages: [""],
    items: [],
    grid: "",
    context: "",
    authors: [uid],
    owner: uid,
  };
  const created = await writeNotebook(uid, payload, item.notebookId);
  await permanentlyDeleteWork(uid, item.id);
  return created;
}

async function writeNotebook(
  uid: string,
  payload: DeletedNotebookPayload,
  preferredId?: string
) {
  let notebookId = preferredId || "";
  if (notebookId) {
    const existing = await getDoc(doc(db, "notebooks", notebookId));
    if (existing.exists()) notebookId = "";
  }
  if (!notebookId) {
    notebookId = doc(collection(db, "notebooks")).id;
  }
  await setDoc(doc(db, "notebooks", notebookId), {
    ...payload,
    authors: payload.authors?.length ? payload.authors : [uid],
    owner: payload.owner || uid,
    timestamp: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  return { notebookId, data: payload };
}
