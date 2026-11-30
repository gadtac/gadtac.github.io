import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import styled from "styled-components";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  updateDoc,
  query,
  where,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { getAuth, User } from "firebase/auth";
import { db } from "../firebase";
import SideMenu from "./sidemenu";
import { usePageTitle } from "../page-title";
import {
  claimEditAccess,
  copyText,
  getOrCreateEditToken,
  grantEditorAccess,
  hasEditAccess,
  listEditors,
  revokeEditorAccess,
  type SharedEditor,
} from "../game/edit-share";
import { findUserDocByIdentifier, userUidFromDoc } from "../game/find-user";
import { getUserDocument } from "../user-document";
import GadtacTextEditor, {
  Button,
  DeleteIconButton,
  EditorPage,
  ErrorMessage,
  ProjectList,
  ProjectListItem,
  ProjectTitleClickable,
  type GadtacTextEditorHandle,
} from "./gadtac-text-editor";
import { useCtrlPressed } from "./use-ctrl-pressed";
import {
  ListEditor,
  NotebookPageBar,
  PORTFOLIO_COLORS,
  PORTFOLIO_LABELS,
  SpreadsheetEditor,
  asPortfolioKind,
  emptyGrid,
  newListItem,
  type ListItem,
  type PortfolioKind,
} from "./portfolio-body";
import {
  EDITOR_RESTORE_PROMPT,
  clearNotesDraft,
  notesDraftHasContent,
  readNotesDraft,
  writeNotesDraft,
  type NotesDraft,
} from "../game/editor-draft";
import { addDeletedWork, type DeletedNotebookPayload } from "../game/deleted-work";
import RestoreDeletedWork from "./restore-deleted-work";
import { DROPDOWN_CLOSE_DELAY_MS } from "../game/dropdown";
import ResourceShareDialog from "./resource-share-dialog";
import { useLanguage } from "../language";

type Notebook = {
  id: string;
  title?: string;
  context?: string;
  kind?: PortfolioKind;
  pages?: string[];
  items?: ListItem[];
  grid?: string[][];
  owner?: string;
  authors?: string[];
  readers?: string[];
  linkAccess?: boolean;
};

const AccessCard = styled.div`
  max-width: 640px;
  margin: 24px auto;
  padding: 28px 24px;
  background: #1e1e1e;
  border: 1px solid #394a59;
  border-radius: 12px;
  color: #e8edf2;
  line-height: 1.6;
`;

const AccessTitle = styled.h2`
  margin: 0 0 12px;
  color: #fff;
  font-size: 22px;
`;

const AccessRow = styled.div`
  display: flex;
  gap: 8px;
  margin: 12px 0 16px;
`;

const AccessInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid #3a3a3a;
  border-radius: 8px;
  background: #141414;
  color: #fff;
  font: inherit;
`;

const AccessList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
`;

const AccessItem = styled.li`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid #333;
  color: #fff;
`;

const MoreWrap = styled.div`
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  z-index: 20;
`;

const MoreOptionsButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 32px;
  padding: 0;
  border: 1px solid #394a59;
  border-radius: 8px;
  background: #1e1e1e;
  color: #b8c5d0;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;

  &:hover {
    background: #2a2a2a;
    color: #fff;
    border-color: #60758a;
  }

  &:focus-visible {
    outline: 2px solid #1d9bf0;
    outline-offset: 2px;
  }
`;

const MoreMenu = styled.div`
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  left: auto;
  z-index: 30;
  min-width: 240px;
  max-width: min(280px, calc(100vw - 120px));
  padding: 6px;
  background: #1e1e1e;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  box-sizing: border-box;
`;

const MoreItem = styled.button<{ $color: string }>`
  display: block;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: ${({ $color }) => $color};
  font-weight: 700;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: #2a2a2a;
  }
`;

const KindBadge = styled.span<{ $color: string }>`
  display: inline-block;
  margin-right: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: ${({ $color }) => $color}22;
  color: ${({ $color }) => $color};
  font-size: 12px;
  font-weight: 700;
`;

function serializeList(items: ListItem[]) {
  return items.map((item) => `${item.checked ? "[x] " : ""}${item.text}`).join("\n");
}

function serializeGrid(grid: string[][]) {
  return grid.map((row) => row.join("\t")).join("\n");
}

function notebookOwnerId(data: { owner?: unknown; authors?: unknown }) {
  if (typeof data.owner === "string" && data.owner) return data.owner;
  if (Array.isArray(data.authors) && typeof data.authors[0] === "string") return data.authors[0];
  return "";
}

function isPermissionDenied(error: unknown) {
  const code =
    typeof error === "object" && error && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
  const message = error instanceof Error ? error.message : String(error);
  return code === "permission-denied" || /permission/i.test(message);
}

async function editorLabel(uid: string, storedNickname: string) {
  if (storedNickname.trim()) return storedNickname.trim();
  try {
    const snapshot = await getUserDocument(uid);
    const nickname = snapshot?.data()?.nickname;
    if (typeof nickname === "string" && nickname.trim()) return nickname.trim();
  } catch {
    // keep uid fallback
  }
  return uid.slice(0, 8);
}

export default function Notes() {
  const { t } = useLanguage();
  const auth = getAuth();
  const navigate = useNavigate();
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();
  const editorRef = useRef<GadtacTextEditorHandle>(null);

  const [user, setUser] = useState<User | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readonly, setReadonly] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const isCtrlPressed = useCtrlPressed();
  const [title, setTitle] = useState("");
  usePageTitle(title);
  const [input, setInput] = useState("");
  const [kind, setKind] = useState<PortfolioKind>("notebook");
  const [pages, setPages] = useState<string[]>([""]);
  const [pageIndex, setPageIndex] = useState(0);
  const [items, setItems] = useState<ListItem[]>([]);
  const [grid, setGrid] = useState<string[][]>(() => emptyGrid());
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [showList, setShowList] = useState(false);
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const createMenuTimer = useRef<number | null>(null);
  const restoreChecked = useRef(false);
  const pendingDraftRef = useRef<NotesDraft | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [showAccess, setShowAccess] = useState(false);
  const [editors, setEditors] = useState<SharedEditor[]>([]);
  const [inviteNickname, setInviteNickname] = useState("");
  const [accessBusy, setAccessBusy] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [sharedReaders, setSharedReaders] = useState<string[]>([]);
  const [linkAccess, setLinkAccess] = useState(false);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((nextUser) => {
      if (!nextUser) {
        navigate("/login");
        return;
      }
      setUser(nextUser);
    });
    return () => {
      unsubscribe();
    };
  }, [auth, navigate]);

  const loadEditors = async (notebookId: string) => {
    try {
      const listed = await listEditors("notebooks", notebookId);
      const labeled = await Promise.all(
        listed.map(async (entry) => ({
          uid: entry.uid,
          nickname: await editorLabel(entry.uid, entry.nickname),
        }))
      );
      setEditors(labeled);
    } catch {
      setEditors([]);
    }
  };

  useEffect(() => {
    const fetchNotebook = async () => {
      if (!user) return;
      setSessionReady(false);
      restoreChecked.current = false;
      if (!projectId) {
        setReadonly(false);
        setAccessDenied(false);
        setIsOwner(false);
        setError(null);
        setCurrentProjectId(null);
        setEditors([]);
        setShowAccess(false);
        setSharedReaders([]);
        setLinkAccess(false);
        setSessionReady(true);
        return;
      }

      try {
        const editToken = searchParams.get("edit");
        if (editToken) {
          try {
            await claimEditAccess("notebooks", projectId, user.uid, editToken);
          } catch (claimError) {
            console.error(claimError);
          }
        }

        const notebookSnap = await getDoc(doc(db, "notebooks", projectId));
        if (!notebookSnap.exists()) {
          setAccessDenied(false);
          setError("Notebook not found");
          setTitle("");
          setInput("");
          setCurrentProjectId(projectId);
          setReadonly(true);
          setIsOwner(false);
          return;
        }

        const notebook = notebookSnap.data();
        const ownerId = notebookOwnerId(notebook);
        const owned = ownerId === user.uid;
        const isAuthor = Array.isArray(notebook.authors) && notebook.authors.includes(user.uid);
        const invited = await hasEditAccess("notebooks", projectId, user.uid);
        const canWrite = owned || isAuthor || invited;
        const readers = Array.isArray(notebook.readers)
          ? notebook.readers.filter((uid): uid is string => typeof uid === "string")
          : [];
        const hasReadAccess =
          notebook.linkAccess === true || readers.includes(user.uid);
        if (!canWrite && !hasReadAccess) {
          setAccessDenied(true);
          setError(null);
          setTitle("");
          setInput("");
          setCurrentProjectId(projectId);
          setReadonly(true);
          setIsOwner(false);
          setShowAccess(false);
          return;
        }

        setAccessDenied(false);
        setIsOwner(owned);
        setReadonly(!canWrite);
        setSharedReaders(readers);
        setLinkAccess(notebook.linkAccess === true);
        setError(null);
        applyDocument(notebook);
        setCurrentProjectId(projectId);
        const pending = pendingDraftRef.current;
        if (pending && pending.projectId === projectId) {
          applyDraft(pending);
          pendingDraftRef.current = null;
        }
        editorRef.current?.closeFind();
        if (owned) void loadEditors(projectId);
        else setEditors([]);
      } catch (err) {
        if (isPermissionDenied(err)) {
          setAccessDenied(true);
          setError(null);
          setTitle("");
          setInput("");
          setCurrentProjectId(projectId);
          setReadonly(true);
          setIsOwner(false);
          return;
        }
        setError("Error loading notebook: " + (err instanceof Error ? err.message : String(err)));
      } finally {
        setSessionReady(true);
      }
    };

    void fetchNotebook();
  }, [projectId, user, searchParams]);

  useEffect(() => {
    const fetchUserNotebooks = async () => {
      if (!user) return;
      try {
        const notebooksRef = collection(db, "notebooks");
        const [owned, authored, shared] = await Promise.all([
          getDocs(query(notebooksRef, where("owner", "==", user.uid))),
          getDocs(query(notebooksRef, where("authors", "array-contains", user.uid))),
          getDocs(query(notebooksRef, where("readers", "array-contains", user.uid))),
        ]);
        const byId = new Map<string, Notebook>();
        [...owned.docs, ...authored.docs, ...shared.docs].forEach((docSnap) => {
          byId.set(docSnap.id, { id: docSnap.id, ...docSnap.data() });
        });
        setNotebooks([...byId.values()]);
      } catch (err) {
        setError("Error fetching your notebooks: " + (err instanceof Error ? err.message : String(err)));
      }
    };

    void fetchUserNotebooks();
  }, [user]);

  useEffect(() => {
    if (!user || !sessionReady || restoreChecked.current || readonly || accessDenied) return;
    restoreChecked.current = true;
    const draft = readNotesDraft(user.uid);
    if (!draft || !notesDraftHasContent(draft)) return;
    const current = snapshotDraft();
    const same =
      draft.projectId === current.projectId &&
      draft.kind === current.kind &&
      draft.title === current.title &&
      draft.input === current.input &&
      JSON.stringify(draft.pages) === JSON.stringify(current.pages) &&
      JSON.stringify(draft.items) === JSON.stringify(current.items) &&
      JSON.stringify(draft.grid) === JSON.stringify(current.grid);
    if (same) return;
    const offerKey = `gadtac-restore-offered:${user.uid}:${draft.savedAt}`;
    if (sessionStorage.getItem(offerKey)) return;
    sessionStorage.setItem(offerKey, "1");
    if (!window.confirm(EDITOR_RESTORE_PROMPT)) {
      clearNotesDraft(user.uid);
      return;
    }
    if (draft.projectId && draft.projectId !== projectId) {
      pendingDraftRef.current = draft;
      navigate(`/notes/${draft.projectId}`);
      return;
    }
    applyDraft(draft);
    if (!draft.projectId && projectId) {
      navigate("/notes");
    }
  }, [user, sessionReady, readonly, accessDenied, projectId, navigate]);

  useEffect(() => {
    if (!user || !sessionReady || !restoreChecked.current || readonly || accessDenied) return;
    const timer = window.setTimeout(() => {
      const draft = snapshotDraft();
      if (notesDraftHasContent(draft)) writeNotesDraft(user.uid, draft);
      else clearNotesDraft(user.uid);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    user,
    sessionReady,
    readonly,
    accessDenied,
    currentProjectId,
    kind,
    title,
    input,
    pages,
    pageIndex,
    items,
    grid,
  ]);

  useEffect(() => {
    if (!user) return;
    const flush = () => {
      if (readonly || accessDenied) return;
      const draft = snapshotDraft();
      if (notesDraftHasContent(draft)) writeNotesDraft(user.uid, draft);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [user, readonly, accessDenied, currentProjectId, kind, title, input, pages, pageIndex, items, grid]);

  const resetDraft = (nextKind: PortfolioKind) => {
    setKind(nextKind);
    setTitle("");
    setInput("");
    setPages([""]);
    setPageIndex(0);
    setItems([]);
    setGrid(emptyGrid());
  };

  const applyDocument = (notebook: {
    title?: unknown;
    kind?: unknown;
    context?: unknown;
    pages?: unknown;
    items?: unknown;
    grid?: unknown;
  }) => {
    const nextKind = asPortfolioKind(notebook.kind);
    setKind(nextKind);
    setTitle(typeof notebook.title === "string" ? notebook.title : "");
    if (nextKind === "list") {
      const raw = Array.isArray(notebook.items) ? notebook.items : [];
      setItems(
        raw.map((entry) => {
          const data = entry as Partial<ListItem>;
          return {
            id: typeof data.id === "string" ? data.id : newListItem().id,
            text: typeof data.text === "string" ? data.text : "",
            checked: Boolean(data.checked),
          };
        })
      );
      setPages([""]);
      setPageIndex(0);
      setInput("");
      setGrid(emptyGrid());
      return;
    }
    if (nextKind === "spreadsheet") {
      const raw = Array.isArray(notebook.grid) ? notebook.grid : emptyGrid();
      setGrid(
        raw.map((row) =>
          Array.isArray(row) ? row.map((cell) => (typeof cell === "string" ? cell : "")) : []
        )
      );
      setPages([""]);
      setPageIndex(0);
      setInput("");
      setItems([]);
      return;
    }
    const loadedPages = Array.isArray(notebook.pages)
      ? notebook.pages.filter((page): page is string => typeof page === "string")
      : typeof notebook.context === "string" && notebook.context
        ? [notebook.context]
        : [""];
    setPages(loadedPages.length > 0 ? loadedPages : [""]);
    setPageIndex(0);
    setInput(loadedPages[0] || "");
    setItems([]);
    setGrid(emptyGrid());
  };

  const applyDraft = (draft: NotesDraft) => {
    applyDocument({
      title: draft.title,
      kind: draft.kind,
      pages: draft.pages,
      items: draft.items,
      grid: draft.grid,
      context: draft.input,
    });
    setPageIndex(Math.min(Math.max(0, draft.pageIndex), Math.max(0, draft.pages.length - 1)));
    if (draft.kind === "notebook") {
      setInput(draft.pages[draft.pageIndex] ?? draft.input ?? "");
    }
    setCurrentProjectId(draft.projectId);
  };

  const snapshotDraft = (): NotesDraft => ({
    projectId: currentProjectId,
    kind,
    title,
    pages: kind === "notebook" ? flushNotebookPages() : pages,
    pageIndex,
    items,
    grid,
    input,
    savedAt: Date.now(),
  });

  const flushNotebookPages = () => {
    const next = [...pages];
    next[pageIndex] = input;
    return next;
  };

  const resetToNewNote = (nextKind: PortfolioKind = "notebook") => {
    resetDraft(nextKind);
    setCurrentProjectId(null);
    setError(null);
    setShowList(false);
    setShowAccess(false);
    setShowCreateMenu(false);
    setReadonly(false);
    setAccessDenied(false);
    setIsOwner(false);
    setEditors([]);
    editorRef.current?.closeFind();
    navigate("/notes");
  };

  const payloadForSave = () => {
    if (kind === "list") {
      return {
        kind,
        items,
        pages: [],
        grid: [],
        context: serializeList(items),
      };
    }
    if (kind === "spreadsheet") {
      return {
        kind,
        grid,
        pages: [],
        items: [],
        context: serializeGrid(grid),
      };
    }
    const nextPages = flushNotebookPages();
    return {
      kind: "notebook" as const,
      pages: nextPages,
      items: [],
      grid: [],
      context: nextPages[0] || "",
    };
  };

  const handleSave = async (): Promise<boolean> => {
    setError(null);
    if (!user) {
      setError("You must be logged in.");
      return false;
    }
    if (!title.trim()) {
      setError("Title cannot be empty.");
      return false;
    }
    if (kind === "notebook" && !flushNotebookPages().some((page) => page.trim())) {
      setError("Note content cannot be empty.");
      return false;
    }

    try {
      setSaving(true);
      const payload = payloadForSave();
      if (kind === "notebook") setPages(payload.pages);
      if (currentProjectId) {
        await updateDoc(doc(db, "notebooks", currentProjectId), {
          title,
          ...payload,
          updatedAt: new Date().toISOString(),
        });
      } else {
        const newNotebookRef = doc(collection(db, "notebooks"));
        await setDoc(newNotebookRef, {
          title,
          ...payload,
          authors: [user.uid],
          owner: user.uid,
          timestamp: new Date().toISOString(),
        });
        setCurrentProjectId(newNotebookRef.id);
        setIsOwner(true);
        navigate(`/notes/${newNotebookRef.id}`);
      }
      if (user) clearNotesDraft(user.uid);
      return true;
    } catch (err) {
      setError("Error saving notebook: " + (err instanceof Error ? err.message : String(err)));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAs = async (): Promise<boolean> => {
    setError(null);
    if (!user) {
      setError("You must be logged in.");
      return false;
    }
    if (!title.trim()) {
      setError("Title cannot be empty.");
      return false;
    }
    if (kind === "notebook" && !flushNotebookPages().some((page) => page.trim())) {
      setError("Note content cannot be empty.");
      return false;
    }

    try {
      setSaving(true);
      const payload = payloadForSave();
      if (kind === "notebook") setPages(payload.pages);
      const newNotebookRef = doc(collection(db, "notebooks"));
      await setDoc(newNotebookRef, {
        title,
        ...payload,
        authors: [user.uid],
        owner: user.uid,
        timestamp: new Date().toISOString(),
      });
      setCurrentProjectId(newNotebookRef.id);
      setIsOwner(true);
      setReadonly(false);
      navigate(`/notes/${newNotebookRef.id}`);
      clearNotesDraft(user.uid);
      return true;
    } catch (err) {
      setError("Error saving notebook: " + (err instanceof Error ? err.message : String(err)));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const payloadFromNotebook = (notebook: Notebook): DeletedNotebookPayload => ({
    title: notebook.title || "",
    kind: asPortfolioKind(notebook.kind),
    pages: Array.isArray(notebook.pages) ? notebook.pages : [],
    items: Array.isArray(notebook.items) ? notebook.items : [],
    grid: Array.isArray(notebook.grid) ? notebook.grid : emptyGrid(),
    context: notebook.context || "",
    authors: Array.isArray(notebook.authors) ? notebook.authors : user ? [user.uid] : [],
    owner: notebook.owner || user?.uid || "",
  });

  const deleteNotebookById = async (notebookId: string) => {
    if (!user) return;
    if (!window.confirm("Move this item to the trash?")) return;
    try {
      const snap = await getDoc(doc(db, "notebooks", notebookId));
      const data = snap.exists() ? snap.data() : null;
      const fromList = notebooks.find((notebook) => notebook.id === notebookId);
      await addDeletedWork(user.uid, {
        kind: asPortfolioKind(data?.kind ?? fromList?.kind),
        title: String(data?.title ?? fromList?.title ?? title),
        notebookId,
        payload: data
          ? payloadFromNotebook({ id: notebookId, ...data })
          : fromList
            ? payloadFromNotebook(fromList)
            : {
                title,
                kind,
                pages: kind === "notebook" ? flushNotebookPages() : pages,
                items,
                grid,
                context: kind === "notebook" ? input : "",
                authors: [user.uid],
                owner: user.uid,
              },
      });
      await deleteDoc(doc(db, "notebooks", notebookId));
      setNotebooks((current) => current.filter((notebook) => notebook.id !== notebookId));
      if (currentProjectId === notebookId) resetToNewNote();
    } catch (err) {
      setError("Error deleting notebook: " + (err instanceof Error ? err.message : String(err)));
    }
  };

  const trashPagesFromEnd = async (removed: string[], startPageNumber: number) => {
    if (!user || removed.length === 0) return;
    const notebookTitle = title.trim() || "Untitled";
    await Promise.all(
      removed.map((pageContent, offset) =>
        addDeletedWork(user.uid, {
          kind: "notebook-page",
          title: notebookTitle,
          pageNumber: startPageNumber + offset,
          pageContent,
          notebookId: currentProjectId || undefined,
        })
      )
    );
  };

  const goToPage = (index: number) => {
    const next = flushNotebookPages();
    const clamped = Math.min(Math.max(0, index), next.length - 1);
    setPages(next);
    setPageIndex(clamped);
    setInput(next[clamped] || "");
  };

  const setNotebookPageCount = async (count: number) => {
    const flushed = flushNotebookPages();
    const nextCount = Math.max(1, count);
    if (nextCount === flushed.length) return;
    if (nextCount > flushed.length) {
      const next = [...flushed, ...Array.from({ length: nextCount - flushed.length }, () => "")];
      setPages(next);
      return;
    }
    const removed = flushed.slice(nextCount);
    await trashPagesFromEnd(removed, nextCount + 1);
    const next = flushed.slice(0, nextCount);
    const nextIndex = Math.min(pageIndex, next.length - 1);
    setPages(next);
    setPageIndex(nextIndex);
    setInput(next[nextIndex] || "");
  };

  const deleteCurrentPage = async () => {
    if (pages.length <= 1) return;
    const flushed = flushNotebookPages();
    const removed = flushed[pageIndex] ?? "";
    if (user) {
      await addDeletedWork(user.uid, {
        kind: "notebook-page",
        title: title.trim() || "Untitled",
        pageNumber: pageIndex + 1,
        pageContent: removed,
        notebookId: currentProjectId || undefined,
      });
    }
    const next = flushed.filter((_, index) => index !== pageIndex);
    const nextIndex = Math.min(pageIndex, next.length - 1);
    setPages(next);
    setPageIndex(nextIndex);
    setInput(next[nextIndex] || "");
  };

  const handleSaveAndExitOrExit = async (skipSave = isCtrlPressed) => {
    if (readonly || accessDenied) return;
    if (skipSave) {
      if (
        window.confirm(
          "Are you sure you want to exit without saving? Unsaved changes will be lost."
        )
      ) {
        if (user) writeNotesDraft(user.uid, snapshotDraft());
        resetToNewNote();
      }
      return;
    }
    const success = await handleSave();
    if (success) {
      alert("Notebook saved successfully!");
      resetToNewNote();
    }
  };

  const handleAddEditor = async () => {
    if (!user || !currentProjectId || !isOwner) return;
    const nickname = inviteNickname.trim();
    if (!nickname) {
      setAccessError("Enter a nickname.");
      return;
    }
    setAccessBusy(true);
    setAccessError(null);
    try {
      const found = await findUserDocByIdentifier(nickname);
      if (!found) {
        setAccessError("No user with that nickname.");
        return;
      }
      const uid = userUidFromDoc(found);
      if (uid === user.uid) {
        setAccessError("You already own this note.");
        return;
      }
      if (editors.some((entry) => entry.uid === uid)) {
        setAccessError("That person already has access.");
        return;
      }
      const label =
        typeof found.data()?.nickname === "string" && found.data()?.nickname
          ? String(found.data()?.nickname)
          : nickname;
      await grantEditorAccess("notebooks", currentProjectId, uid, label);
      setInviteNickname("");
      await loadEditors(currentProjectId);
    } catch (addError) {
      setAccessError(addError instanceof Error ? addError.message : "Could not add access.");
    } finally {
      setAccessBusy(false);
    }
  };

  const handleRemoveEditor = async (uid: string) => {
    if (!currentProjectId || !isOwner) return;
    setAccessBusy(true);
    setAccessError(null);
    try {
      await revokeEditorAccess("notebooks", currentProjectId, uid);
      await loadEditors(currentProjectId);
    } catch (removeError) {
      setAccessError(removeError instanceof Error ? removeError.message : "Could not remove access.");
    } finally {
      setAccessBusy(false);
    }
  };

  if (accessDenied) {
    return (
      <>
        <SideMenu />
        <EditorPage>
          <AccessCard>
            <AccessTitle>No access</AccessTitle>
            <p>
              You do not have access to this note. Open the edit link from the owner, or ask
              them to add your nickname.
            </p>
            <Button type="button" onClick={() => resetToNewNote()}>
              My notes
            </Button>
          </AccessCard>
        </EditorPage>
        {user ? (
          <RestoreDeletedWork
            uid={user.uid}
            onRestored={(notebookId, data) => {
              applyDocument(data);
              setCurrentProjectId(notebookId);
              setIsOwner(true);
              setReadonly(false);
              setAccessDenied(false);
              setError(null);
              navigate(`/notes/${notebookId}`);
            }}
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      <SideMenu />
      <GadtacTextEditor
        ref={editorRef}
        user={user}
        accent={PORTFOLIO_COLORS[kind]}
        status={
          currentProjectId
            ? `${readonly ? "Viewing" : "Editing"} ${PORTFOLIO_LABELS[kind].toLowerCase()} "${title.trim() || currentProjectId}"`
            : `New unsaved ${PORTFOLIO_LABELS[kind].toLowerCase()}`
        }
        statusAction={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", flexShrink: 0, justifyContent: "flex-end" }}>
            {user && (
              <Button
                style={{ padding: "4px 10px", fontSize: "13px" }}
                onClick={() => setShowList((open) => !open)}
              >
                {showList ? "Hide my portfolio" : "View my portfolio"}
              </Button>
            )}
            {currentProjectId && isOwner ? (
              <Button
                style={{ padding: "4px 10px", fontSize: "13px" }}
                onClick={() => {
                  setShowAccess((open) => !open);
                  if (currentProjectId) void loadEditors(currentProjectId);
                }}
              >
                {showAccess ? "Hide access" : "Manage access"}
              </Button>
            ) : null}
            {currentProjectId && isOwner ? (
              <Button
                style={{ padding: "4px 10px", fontSize: "13px" }}
                onClick={() => setShareDialogOpen(true)}
              >
                {t("resourceShare.sharePrivately")}
              </Button>
            ) : null}
            {!readonly ? (
              <>
                <Button
                  style={{
                    padding: "4px 10px",
                    fontSize: "13px",
                    backgroundColor: PORTFOLIO_COLORS.notebook,
                  }}
                  onClick={() => resetToNewNote("notebook")}
                >
                  Create a new notebook
                </Button>
                <MoreWrap
                  onMouseEnter={() => {
                    if (createMenuTimer.current != null) {
                      window.clearTimeout(createMenuTimer.current);
                      createMenuTimer.current = null;
                    }
                    setShowCreateMenu(true);
                  }}
                  onMouseLeave={() => {
                    if (createMenuTimer.current != null) {
                      window.clearTimeout(createMenuTimer.current);
                    }
                    createMenuTimer.current = window.setTimeout(() => {
                      setShowCreateMenu(false);
                      createMenuTimer.current = null;
                    }, DROPDOWN_CLOSE_DELAY_MS);
                  }}
                >
                  <MoreOptionsButton
                    type="button"
                    onClick={() => setShowCreateMenu((open) => !open)}
                    aria-label="More create options"
                    aria-expanded={showCreateMenu}
                  >
                    ⋯
                  </MoreOptionsButton>
                  {showCreateMenu ? (
                    <MoreMenu>
                      <MoreItem
                        type="button"
                        $color={PORTFOLIO_COLORS.list}
                        onClick={() => resetToNewNote("list")}
                      >
                        Create a new list
                      </MoreItem>
                      <MoreItem
                        type="button"
                        $color={PORTFOLIO_COLORS.spreadsheet}
                        onClick={() => resetToNewNote("spreadsheet")}
                      >
                        Create a new spreadsheet
                      </MoreItem>
                    </MoreMenu>
                  ) : null}
                </MoreWrap>
              </>
            ) : null}
          </div>
        }
        error={error ? <ErrorMessage>{error}</ErrorMessage> : null}
        title={title}
        onTitleChange={(next) => {
          setTitle(next);
          setError(null);
        }}
        titlePlaceholder={`Enter ${PORTFOLIO_LABELS[kind].toLowerCase()} title...`}
        titleDisabled={readonly}
        value={input}
        onChange={(next) => {
          setInput(next);
          setError(null);
        }}
        placeholder="Write your notes here..."
        readOnly={readonly}
        header={
          kind === "notebook" ? (
            <NotebookPageBar
              pageIndex={pageIndex}
              pageCount={pages.length}
              readOnly={readonly}
              onPrev={() => goToPage(pageIndex - 1)}
              onNext={() => goToPage(pageIndex + 1)}
              onGoToPage={goToPage}
              onSetPageCount={(count) => void setNotebookPageCount(count)}
              onAdd={() => {
                const next = flushNotebookPages();
                next.splice(pageIndex + 1, 0, "");
                setPages(next);
                setPageIndex(pageIndex + 1);
                setInput("");
              }}
              onDelete={() => void deleteCurrentPage()}
            />
          ) : null
        }
        editorBody={
          kind === "list" ? (
            <ListEditor items={items} readOnly={readonly} onChange={setItems} />
          ) : kind === "spreadsheet" ? (
            <SpreadsheetEditor grid={grid} readOnly={readonly} onChange={setGrid} />
          ) : undefined
        }
        onSave={async () => {
          const success = await handleSave();
          if (success) alert("Notebook saved successfully!");
          return success;
        }}
        onSaveAs={async () => {
          const success = await handleSaveAs();
          if (success) alert("Saved as a new notebook.");
          return success;
        }}
        onExit={handleSaveAndExitOrExit}
        onNew={() => resetToNewNote()}
        onDelete={currentProjectId && isOwner ? () => deleteNotebookById(currentProjectId) : undefined}
        overlay={
          showList ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <strong style={{ color: "#fff", fontSize: 18 }}>My portfolio</strong>
                <Button type="button" onClick={() => setShowList(false)}>
                  Hide my portfolio
                </Button>
              </div>
              <ProjectList>
                {notebooks.length === 0 ? (
                  <ProjectListItem>No saved items found.</ProjectListItem>
                ) : (
                  notebooks.map((notebook) => (
                    <ProjectListItem key={notebook.id}>
                      <ProjectTitleClickable
                        onClick={() => {
                          applyDocument(notebook);
                          setCurrentProjectId(notebook.id);
                          setReadonly(false);
                          setAccessDenied(false);
                          setIsOwner(true);
                          setShowList(false);
                          setError(null);
                          editorRef.current?.closeFind();
                          navigate(`/notes/${notebook.id}`);
                        }}
                      >
                        <KindBadge $color={PORTFOLIO_COLORS[asPortfolioKind(notebook.kind)]}>
                          {PORTFOLIO_LABELS[asPortfolioKind(notebook.kind)]}
                        </KindBadge>
                        {notebook.title || "(Untitled)"}
                      </ProjectTitleClickable>
                      <DeleteIconButton
                        onClick={(event) => {
                          event.stopPropagation();
                          void deleteNotebookById(notebook.id);
                        }}
                      >
                        Delete
                      </DeleteIconButton>
                    </ProjectListItem>
                  ))
                )}
              </ProjectList>
            </>
          ) : showAccess && isOwner ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <strong style={{ color: "#fff", fontSize: 18 }}>People with access</strong>
                <Button type="button" onClick={() => setShowAccess(false)}>
                  Hide access
                </Button>
              </div>
              <p style={{ color: "#c5d4e3", margin: 0 }}>
                Add someone by nickname, or send them an edit link. They can open this note later
                without the link.
              </p>
              <AccessRow>
                <AccessInput
                  value={inviteNickname}
                  placeholder="Nickname"
                  onChange={(event) => setInviteNickname(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void handleAddEditor();
                    }
                  }}
                />
                <Button type="button" disabled={accessBusy} onClick={() => void handleAddEditor()}>
                  Add
                </Button>
              </AccessRow>
              {accessError ? <ErrorMessage>{accessError}</ErrorMessage> : null}
              <AccessList>
                {editors.length === 0 ? (
                  <AccessItem>No one else has access yet.</AccessItem>
                ) : (
                  editors.map((entry) => (
                    <AccessItem key={entry.uid}>
                      <span>{entry.nickname}</span>
                      <DeleteIconButton
                        type="button"
                        disabled={accessBusy}
                        onClick={() => void handleRemoveEditor(entry.uid)}
                      >
                        Remove
                      </DeleteIconButton>
                    </AccessItem>
                  ))
                )}
              </AccessList>
            </>
          ) : null
        }
        toolbar={
          <>
            {user && !readonly && (
              <Button
                onClick={async () => {
                  const success = await handleSave();
                  if (success) alert("Notebook saved successfully!");
                }}
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : currentProjectId
                    ? `Update ${PORTFOLIO_LABELS[kind].toLowerCase()}`
                    : `Save ${PORTFOLIO_LABELS[kind].toLowerCase()}`}
              </Button>
            )}
            {user && !readonly && (
              <Button
                warning={isCtrlPressed}
                onClick={(event) => void handleSaveAndExitOrExit(event.ctrlKey)}
                disabled={saving || (!isCtrlPressed && !user)}
              >
                {isCtrlPressed ? "Exit without saving" : "Save and exit"}
              </Button>
            )}
            {currentProjectId && isOwner && (
              <Button
                onClick={async () => {
                  const link = `${window.location.origin}/notes/${currentProjectId}`;
                  try {
                    if (!linkAccess) {
                      await updateDoc(doc(db, "notebooks", currentProjectId), {
                        linkAccess: true,
                      });
                      setLinkAccess(true);
                    }
                    await copyText(link);
                    alert("Copied note link.");
                  } catch {
                    alert("Failed to copy link.");
                  }
                }}
              >
                Copy note link
              </Button>
            )}
            {currentProjectId && isOwner && (
              <Button
                onClick={async () => {
                  try {
                    const token = await getOrCreateEditToken("notebooks", currentProjectId);
                    const link = `${window.location.origin}/notes/${currentProjectId}?edit=${token}`;
                    await copyText(link);
                    alert("Copied edit link.");
                  } catch (copyError) {
                    alert(copyError instanceof Error ? copyError.message : "Failed to copy link.");
                  }
                }}
              >
                Copy edit link
              </Button>
            )}
            {currentProjectId && isOwner && (
              <Button danger onClick={() => void deleteNotebookById(currentProjectId)}>
                {`Delete ${PORTFOLIO_LABELS[kind].toLowerCase()}`}
              </Button>
            )}
          </>
        }
      />
      {user ? (
        <RestoreDeletedWork
          uid={user.uid}
          onRestored={(notebookId, data) => {
            applyDocument(data);
            setCurrentProjectId(notebookId);
            setIsOwner(true);
            setReadonly(false);
            setAccessDenied(false);
            setError(null);
            setNotebooks((current) => [
              { id: notebookId, ...data },
              ...current.filter((notebook) => notebook.id !== notebookId),
            ]);
            navigate(`/notes/${notebookId}`);
          }}
        />
      ) : null}
      {shareDialogOpen && currentProjectId && isOwner && (
        <ResourceShareDialog
          collectionName="notebooks"
          resourceId={currentProjectId}
          resourceTitle={title}
          resourcePath={`/notes/${encodeURIComponent(currentProjectId)}`}
          sharedWith={sharedReaders}
          linkAccess={linkAccess}
          onSharedWithChange={setSharedReaders}
          onLinkAccessChange={setLinkAccess}
          onClose={() => setShareDialogOpen(false)}
        />
      )}
    </>
  );
}
