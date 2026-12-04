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
  isRestorableNotesDraft,
  NOTES_DRAFT_MIN_CONTENT_BYTES,
  NOTES_DRAFT_MIN_EDIT_DURATION_MS,
  notesDraftContentBytes,
  notesDraftSignature,
  readNotesDraft,
  writeNotesDraft,
  type NotesDraft,
} from "../game/editor-draft";
import { addDeletedWork, type DeletedNotebookPayload } from "../game/deleted-work";
import RestoreDeletedWork from "./restore-deleted-work";
import { DROPDOWN_CLOSE_DELAY_MS } from "../game/dropdown";
import ResourceShareDialog from "./resource-share-dialog";
import AttachProjectWidget, { type AttachableProject } from "./attach-project-widget";
import { useLanguage } from "../language";
import { useLocalProblemEditor } from "./local-problem-editor";
import { exportProject, type ProjectExportFormat } from "../game/project-export";
import {
  parseSpreadsheetGrid,
  serializeSpreadsheetGrid,
} from "../game/spreadsheet-grid";
import {
  emptyPortfolioOrganization,
  loadPortfolioOrganization,
  portfolioWorkKey,
  savePortfolioOrganization,
  type PortfolioFolder,
  type PortfolioOrganization,
} from "../game/portfolio-folders";

type Notebook = {
  id: string;
  title?: string;
  context?: string;
  kind?: PortfolioKind;
  pages?: string[];
  items?: ListItem[];
  grid?: string | string[][];
  owner?: string;
  authors?: string[];
  readers?: string[];
  linkAccess?: boolean;
};

type LocalProblemPortfolioEntry = {
  id: string;
  title: string;
  linkAccess?: boolean;
};

type PortfolioEntry = {
  id: string;
  title: string;
  kind: "notebook" | "localProblem";
};

const PORTFOLIO_SAVE_MESSAGE_KEYS = {
  notebook: {
    error: "notes.saveErrorNotebook",
    success: "notes.saveSuccessNotebook",
    saveAs: "notes.saveAsNotebook",
  },
  list: {
    error: "notes.saveErrorList",
    success: "notes.saveSuccessList",
    saveAs: "notes.saveAsList",
  },
  spreadsheet: {
    error: "notes.saveErrorSpreadsheet",
    success: "notes.saveSuccessSpreadsheet",
    saveAs: "notes.saveAsSpreadsheet",
  },
  localProblem: {
    error: "notes.saveErrorLocalProblem",
    success: "notes.saveSuccessLocalProblem",
    saveAs: "notes.saveAsLocalProblem",
  },
} as const;

const lastEditorWorkKey = (uid: string) => `gadtac-last-editor-work:${uid}`;

function isEmbeddedWidgetView() {
  return window.self !== window.top;
}

function isEditorWorkPath(path: string) {
  if (path.startsWith("/notes/")) return path.length > "/notes/".length;
  if (!path.startsWith("/notes?")) return false;
  return new URLSearchParams(path.slice("/notes?".length)).has("localProblem");
}

function readLastEditorWork(uid: string) {
  if (isEmbeddedWidgetView()) return null;
  try {
    const path = window.localStorage.getItem(lastEditorWorkKey(uid));
    if (!path) return null;
    if (isEditorWorkPath(path)) return path;
    window.localStorage.removeItem(lastEditorWorkKey(uid));
    return null;
  } catch (error) {
    console.error("Could not read the last open editor:", error);
    return null;
  }
}

function writeLastEditorWork(uid: string, path: string) {
  if (isEmbeddedWidgetView()) return;
  try {
    window.localStorage.setItem(lastEditorWorkKey(uid), path);
  } catch (error) {
    console.error("Could not remember the last open editor:", error);
  }
}

function clearLastEditorWork(uid: string) {
  if (isEmbeddedWidgetView()) return;
  try {
    window.localStorage.removeItem(lastEditorWorkKey(uid));
  } catch (error) {
    console.error("Could not clear the last open editor:", error);
  }
}

function clearLastEditorWorkForPath(uid: string, path: string) {
  const savedPath = readLastEditorWork(uid);
  if (savedPath?.split("?")[0] === path) clearLastEditorWork(uid);
}

function clearLastLocalProblemWork(uid: string, id: string) {
  const savedPath = readLastEditorWork(uid);
  if (!savedPath?.startsWith("/notes?")) return;
  const params = new URLSearchParams(savedPath.slice("/notes?".length));
  if (params.get("localProblem") === id) clearLastEditorWork(uid);
}

function notebookEditorPath(id: string, editToken: string | null, pageIndex = 0) {
  const path = `/notes/${encodeURIComponent(id)}`;
  const params = new URLSearchParams();
  if (editToken) params.set("edit", editToken);
  if (pageIndex > 0) params.set("page", String(pageIndex + 1));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

function localProblemEditorPath(id: string, editToken: string | null) {
  const params = new URLSearchParams({ localProblem: id });
  if (editToken) params.set("edit", editToken);
  return `/notes?${params.toString()}`;
}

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

const PortfolioControls = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
`;

const PortfolioInput = styled.input`
  min-width: 180px;
  padding: 8px 10px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #141414;
  color: #fff;
  font: inherit;
`;

const PortfolioSelect = styled.select`
  max-width: 220px;
  padding: 7px 9px;
  border: 1px solid #3a4a59;
  border-radius: 8px;
  background: #141414;
  color: #fff;
  font: inherit;
  font-size: 13px;
`;

const PortfolioFolderHeading = styled.li`
  padding: 9px 14px;
  border-bottom: 1px solid #394a59;
  color: #a9c5df;
  font-size: 15px;
  font-weight: 700;
`;

const PortfolioWorkRow = styled(ProjectListItem)`
  gap: 10px;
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
  const [searchParams, setSearchParams] = useSearchParams();
  const localProblemId = searchParams.get("localProblem");
  const isLocalProblemMode = localProblemId !== null;
  const editToken = searchParams.get("edit");
  const pageParam = searchParams.get("page");
  const editorRef = useRef<GadtacTextEditorHandle>(null);

  const [user, setUser] = useState<User | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readonly, setReadonly] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const isCtrlPressed = useCtrlPressed();
  const [title, setTitle] = useState("");
  const [input, setInput] = useState("");
  const [kind, setKind] = useState<PortfolioKind>("notebook");
  const [pages, setPages] = useState<string[]>([""]);
  const [pageIndex, setPageIndex] = useState(0);
  const [items, setItems] = useState<ListItem[]>([]);
  const [grid, setGrid] = useState<string[][]>(() => emptyGrid());
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [localProblems, setLocalProblems] = useState<LocalProblemPortfolioEntry[]>([]);
  const [portfolioOrganization, setPortfolioOrganization] = useState<PortfolioOrganization>(
    () => emptyPortfolioOrganization()
  );
  const portfolioOrganizationRef = useRef(portfolioOrganization);
  const [portfolioOrganizationReady, setPortfolioOrganizationReady] = useState(false);
  const [portfolioOrganizationSaving, setPortfolioOrganizationSaving] = useState(false);
  const [portfolioOrganizationError, setPortfolioOrganizationError] = useState<string | null>(
    null
  );
  const [newPortfolioFolderName, setNewPortfolioFolderName] = useState("");
  const [portfolioFolderFilter, setPortfolioFolderFilter] = useState("all");
  const [showList, setShowList] = useState(false);
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const createMenuTimer = useRef<number | null>(null);
  const restoreChecked = useRef(false);
  const lastWorkRestoreAttemptedForUser = useRef<string | null>(null);
  const suppressNextLastWorkRestore = useRef(false);
  const pendingDraftRef = useRef<NotesDraft | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [editors, setEditors] = useState<SharedEditor[]>([]);
  const [inviteNickname, setInviteNickname] = useState("");
  const [accessBusy, setAccessBusy] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [sharedReaders, setSharedReaders] = useState<string[]>([]);
  const [linkAccess, setLinkAccess] = useState(false);
  const draftBaselineRef = useRef<string | null>(null);
  const editStartedAtRef = useRef<number | null>(null);

  const openLocalProblem = (
    id: string,
    editToken?: string | null,
    skipConfirmation = false
  ) => {
    if (!skipConfirmation && !confirmDiscardCurrentEditor()) return;
    if (!isLocalProblemMode) {
      resetDraft("notebook");
      setCurrentProjectId(null);
      setReadonly(false);
      setAccessDenied(false);
      setIsOwner(false);
      setError(null);
    }
    const next = new URLSearchParams(searchParams);
    next.set("localProblem", id);
    next.delete("page");
    if (editToken) next.set("edit", editToken);
    else next.delete("edit");
    setSearchParams(next);
    setShowList(false);
    setShowCreateMenu(false);
  };

  const closeLocalProblem = () => {
    suppressNextLastWorkRestore.current = true;
    const next = new URLSearchParams(searchParams);
    next.delete("localProblem");
    next.delete("edit");
    setSearchParams(next, { replace: true });
  };

  const updateLocalProblem = (entry: LocalProblemPortfolioEntry) => {
    setLocalProblems((current) => [
      entry,
      ...current.filter((problem) => problem.id !== entry.id),
    ]);
  };

  const localProblemEditor = useLocalProblemEditor({
    active: isLocalProblemMode,
    projectId: localProblemId && localProblemId !== "new" ? localProblemId : undefined,
    editToken,
    user,
    onOpen: (id) => openLocalProblem(id, null, true),
    onClose: closeLocalProblem,
    onSaved: updateLocalProblem,
    onDeleted: (id) => {
      setLocalProblems((current) => current.filter((problem) => problem.id !== id));
      if (user) clearLastLocalProblemWork(user.uid, id);
    },
  });
  usePageTitle(isLocalProblemMode ? localProblemEditor.title : title);

  const confirmDiscardCurrentEditor = () => {
    const hasChanges = isLocalProblemMode
      ? localProblemEditor.isDirty
      : draftBaselineRef.current !== null &&
        notesDraftSignature(snapshotDraft()) !== draftBaselineRef.current;
    return (
      !hasChanges ||
      window.confirm("This document has unsaved changes. Continue without saving?")
    );
  };

  const requestNewNote = (nextKind: PortfolioKind = "notebook") => {
    if (confirmDiscardCurrentEditor()) resetToNewNote(nextKind);
  };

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
        setSharedReaders([]);
        setLinkAccess(false);
        setSessionReady(true);
        return;
      }

      try {
        if (editToken) {
          try {
            await claimEditAccess("notebooks", projectId, user.uid, editToken);
          } catch (claimError) {
            console.error(claimError);
          }
        }

        const notebookSnap = await getDoc(doc(db, "notebooks", projectId));
        if (!notebookSnap.exists()) {
          clearLastEditorWorkForPath(user.uid, notebookEditorPath(projectId, null));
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
        const notebookKind = asPortfolioKind(notebook.kind);
        const notebookPages = Array.isArray(notebook.pages)
          ? notebook.pages.filter((page): page is string => typeof page === "string")
          : typeof notebook.context === "string" && notebook.context
            ? [notebook.context]
            : [""];
        const requestedPageNumber = Number(pageParam);
        const selectedPageIndex =
          notebookKind === "notebook" &&
          Number.isInteger(requestedPageNumber) &&
          requestedPageNumber > 0
            ? Math.min(requestedPageNumber - 1, Math.max(0, notebookPages.length - 1))
            : 0;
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
          clearLastEditorWorkForPath(user.uid, notebookEditorPath(projectId, null));
          setAccessDenied(true);
          setError(null);
          setTitle("");
          setInput("");
          setCurrentProjectId(projectId);
          setReadonly(true);
          setIsOwner(false);
          return;
        }

        setAccessDenied(false);
        setIsOwner(owned);
        setReadonly(!canWrite);
        setSharedReaders(readers);
        setLinkAccess(notebook.linkAccess === true);
        setError(null);
        applyDocument(notebook, projectId);
        if (notebookKind === "notebook") {
          setPageIndex(selectedPageIndex);
          setInput(notebookPages[selectedPageIndex] || "");
        }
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
          clearLastEditorWorkForPath(user.uid, notebookEditorPath(projectId, null));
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
  }, [projectId, user, editToken, pageParam]);

  useEffect(() => {
    let active = true;
    const emptyOrganization = emptyPortfolioOrganization();
    portfolioOrganizationRef.current = emptyOrganization;
    setPortfolioOrganization(emptyOrganization);
    setPortfolioOrganizationReady(false);
    setPortfolioOrganizationError(null);
    if (!user) {
      setNotebooks([]);
      setLocalProblems([]);
      return () => {
        active = false;
      };
    }

    const fetchUserNotebooks = async () => {
      try {
        const notebooksRef = collection(db, "notebooks");
        const [owned, authored, shared, ownedLocalProblems] = await Promise.all([
          getDocs(query(notebooksRef, where("owner", "==", user.uid))),
          getDocs(query(notebooksRef, where("authors", "array-contains", user.uid))),
          getDocs(query(notebooksRef, where("readers", "array-contains", user.uid))),
          getDocs(
            query(
              collection(db, "localProblems"),
              where("ownerId", "==", user.uid)
            )
          ),
        ]);
        if (!active) return;
        const byId = new Map<string, Notebook>();
        [...owned.docs, ...authored.docs, ...shared.docs].forEach((docSnap) => {
          byId.set(docSnap.id, { id: docSnap.id, ...docSnap.data() });
        });
        setNotebooks([...byId.values()]);
        setLocalProblems(
          ownedLocalProblems.docs.map((problem) => ({
            id: problem.id,
            title:
              typeof problem.data().title === "string" && problem.data().title.trim()
                ? problem.data().title
                : problem.id,
            linkAccess: problem.data().linkAccess === true,
          }))
        );
      } catch (err) {
        if (active) {
          setError("Error fetching your portfolio: " + (err instanceof Error ? err.message : String(err)));
        }
      }

      try {
        const organization = await loadPortfolioOrganization(user.uid);
        if (!active) return;
        portfolioOrganizationRef.current = organization;
        setPortfolioOrganization(organization);
        setPortfolioOrganizationReady(true);
      } catch (organizationError) {
        console.error("Could not load portfolio folders:", organizationError);
        if (active) setPortfolioOrganizationError(t("portfolio.loadError"));
      }
    };

    void fetchUserNotebooks();
    return () => {
      active = false;
    };
  }, [user, t]);

  const persistPortfolioOrganization = async (next: PortfolioOrganization) => {
    if (!user || !portfolioOrganizationReady || portfolioOrganizationSaving) return false;
    const uid = user.uid;
    const previous = portfolioOrganizationRef.current;
    portfolioOrganizationRef.current = next;
    setPortfolioOrganization(next);
    setPortfolioOrganizationSaving(true);
    setPortfolioOrganizationError(null);
    try {
      await savePortfolioOrganization(uid, next);
      return true;
    } catch (saveError) {
      console.error("Could not save portfolio folders:", saveError);
      if (user.uid === uid && portfolioOrganizationRef.current === next) {
        portfolioOrganizationRef.current = previous;
        setPortfolioOrganization(previous);
      }
      setPortfolioOrganizationError(t("portfolio.saveError"));
      return false;
    } finally {
      setPortfolioOrganizationSaving(false);
    }
  };

  const createPortfolioFolder = async () => {
    const name = newPortfolioFolderName.trim().slice(0, 40);
    if (!name) {
      setPortfolioOrganizationError(t("portfolio.folderNameRequired"));
      return;
    }
    if (
      portfolioOrganization.folders.some(
        (folder) => folder.name.toLocaleLowerCase() === name.toLocaleLowerCase()
      )
    ) {
      setPortfolioOrganizationError(t("portfolio.folderExists"));
      return;
    }

    const folder: PortfolioFolder = {
      id: doc(collection(db, "portfolioSettings")).id,
      name,
    };
    const current = portfolioOrganizationRef.current;
    const saved = await persistPortfolioOrganization({
      ...current,
      folders: [...current.folders, folder],
    });
    if (saved) {
      setNewPortfolioFolderName("");
    }
  };

  const deletePortfolioFolder = async (folderId: string) => {
    if (!window.confirm(t("portfolio.deleteFolderConfirm"))) return;
    const current = portfolioOrganizationRef.current;
    const assignments = Object.fromEntries(
      Object.entries(current.assignments).filter(([, assignedFolderId]) => (
        assignedFolderId !== folderId
      ))
    );
    const saved = await persistPortfolioOrganization({
      folders: current.folders.filter((folder) => folder.id !== folderId),
      assignments,
    });
    if (saved) setPortfolioFolderFilter("all");
  };

  const assignPortfolioWork = async (
    entry: PortfolioEntry,
    folderId: string
  ) => {
    const current = portfolioOrganizationRef.current;
    const key = portfolioWorkKey(entry.kind, entry.id);
    const assignments = { ...current.assignments };
    if (folderId) assignments[key] = folderId;
    else delete assignments[key];
    await persistPortfolioOrganization({ ...current, assignments });
  };

  useEffect(() => {
    if (!user) return;
    if (
      isLocalProblemMode &&
      localProblemId &&
      localProblemId !== "new" &&
      localProblemEditor.projectId === localProblemId &&
      !localProblemEditor.error
    ) {
      writeLastEditorWork(
        user.uid,
        localProblemEditorPath(localProblemId, editToken)
      );
      return;
    }
    if (
      !isLocalProblemMode &&
      projectId &&
      sessionReady &&
      currentProjectId === projectId &&
      !accessDenied &&
      !error
    ) {
      writeLastEditorWork(user.uid, notebookEditorPath(projectId, editToken, pageIndex));
    }
  }, [
    user,
    isLocalProblemMode,
    localProblemId,
    localProblemEditor.projectId,
    localProblemEditor.error,
    editToken,
    projectId,
    sessionReady,
    currentProjectId,
    accessDenied,
    error,
    pageIndex,
  ]);

  useEffect(() => {
    if (
      isEmbeddedWidgetView() ||
      !user ||
      !sessionReady ||
      restoreChecked.current ||
      readonly ||
      accessDenied ||
      isLocalProblemMode
    ) return;
    restoreChecked.current = true;
    const draft = readNotesDraft(user.uid);
    if (!draft || !isRestorableNotesDraft(draft)) {
      clearNotesDraft(user.uid);
      return;
    }
    if (draftBaselineRef.current === null) {
      establishDraftBaseline(snapshotDraft());
    }
    const current = snapshotDraft();
    const same =
      draft.projectId === current.projectId &&
      notesDraftSignature(draft) === notesDraftSignature(current);
    if (same) {
      clearNotesDraft(user.uid);
      return;
    }
    const lastActivePath = readLastEditorWork(user.uid);
    if (
      draft.projectId &&
      draft.projectId !== projectId &&
      lastActivePath &&
      lastActivePath.split("?")[0] !== notebookEditorPath(draft.projectId, null)
    ) {
      return;
    }
    if (
      !draft.projectId &&
      projectId &&
      lastActivePath?.split("?")[0] === notebookEditorPath(projectId, null)
    ) {
      return;
    }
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
    if (!draft.projectId) clearLastEditorWork(user.uid);
    applyDraft(draft);
    if (!draft.projectId && projectId) {
      navigate("/notes");
    }
  }, [user, sessionReady, readonly, accessDenied, isLocalProblemMode, projectId, navigate]);

  useEffect(() => {
    if (!user) {
      lastWorkRestoreAttemptedForUser.current = null;
      suppressNextLastWorkRestore.current = false;
      return;
    }
    if (isEmbeddedWidgetView()) return;
    if (projectId || isLocalProblemMode) {
      lastWorkRestoreAttemptedForUser.current = null;
      return;
    }
    if (lastWorkRestoreAttemptedForUser.current === user.uid) return;
    lastWorkRestoreAttemptedForUser.current = user.uid;
    if (suppressNextLastWorkRestore.current) {
      suppressNextLastWorkRestore.current = false;
      return;
    }
    const lastWork = readLastEditorWork(user.uid);
    if (lastWork) navigate(lastWork, { replace: true });
  }, [user, projectId, isLocalProblemMode, navigate]);

  useEffect(() => {
    if (
      !user ||
      !sessionReady ||
      !restoreChecked.current ||
      readonly ||
      accessDenied ||
      isLocalProblemMode
    ) return;
    const draft = snapshotDraft();
    const signature = notesDraftSignature(draft);
    if (draftBaselineRef.current === null) {
      establishDraftBaseline(draft);
      return;
    }
    if (signature === draftBaselineRef.current) {
      editStartedAtRef.current = null;
      return;
    }
    const editStartedAt = editStartedAtRef.current ?? Date.now();
    editStartedAtRef.current = editStartedAt;
    if (notesDraftContentBytes(draft) <= NOTES_DRAFT_MIN_CONTENT_BYTES) return;

    const elapsed = Date.now() - editStartedAt;
    const delay =
      elapsed <= NOTES_DRAFT_MIN_EDIT_DURATION_MS
        ? NOTES_DRAFT_MIN_EDIT_DURATION_MS - elapsed + 1
        : 400;
    const timer = window.setTimeout(persistEligibleDraft, delay);
    return () => window.clearTimeout(timer);
  }, [
    user,
    sessionReady,
    readonly,
    accessDenied,
    isLocalProblemMode,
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
      if (readonly || accessDenied || isLocalProblemMode) return;
      persistEligibleDraft();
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
  }, [
    user,
    readonly,
    accessDenied,
    isLocalProblemMode,
    currentProjectId,
    kind,
    title,
    input,
    pages,
    pageIndex,
    items,
    grid,
  ]);

  const resetDraft = (nextKind: PortfolioKind) => {
    const nextGrid = emptyGrid();
    setKind(nextKind);
    setTitle("");
    setInput("");
    setPages([""]);
    setPageIndex(0);
    setItems([]);
    setGrid(nextGrid);
    establishDraftBaseline({
      projectId: null,
      kind: nextKind,
      title: "",
      pages: [""],
      pageIndex: 0,
      items: [],
      grid: nextGrid,
      input: "",
      savedAt: Date.now(),
      editStartedAt: Date.now(),
    });
  };

  const applyDocument = (notebook: {
    title?: unknown;
    kind?: unknown;
    context?: unknown;
    pages?: unknown;
    items?: unknown;
    grid?: unknown;
  }, notebookId: string | null = null) => {
    const nextKind = asPortfolioKind(notebook.kind);
    const nextTitle = typeof notebook.title === "string" ? notebook.title : "";
    setKind(nextKind);
    setTitle(nextTitle);
    if (nextKind === "list") {
      const raw = Array.isArray(notebook.items) ? notebook.items : [];
      const nextItems =
        raw.map((entry) => {
          const data = entry as Partial<ListItem>;
          return {
            id: typeof data.id === "string" ? data.id : newListItem().id,
            text: typeof data.text === "string" ? data.text : "",
            checked: Boolean(data.checked),
          };
        });
      setItems(nextItems);
      setPages([""]);
      setPageIndex(0);
      setInput("");
      const nextGrid = emptyGrid();
      setGrid(nextGrid);
      establishDraftBaseline({
        projectId: notebookId,
        kind: nextKind,
        title: nextTitle,
        pages: [""],
        pageIndex: 0,
        items: nextItems,
        grid: nextGrid,
        input: "",
        savedAt: Date.now(),
        editStartedAt: Date.now(),
      });
      return;
    }
    if (nextKind === "spreadsheet") {
      const parsedGrid = parseSpreadsheetGrid(notebook.grid);
      const nextGrid = parsedGrid.length > 0 ? parsedGrid : emptyGrid();
      setGrid(nextGrid);
      setPages([""]);
      setPageIndex(0);
      setInput("");
      setItems([]);
      establishDraftBaseline({
        projectId: notebookId,
        kind: nextKind,
        title: nextTitle,
        pages: [""],
        pageIndex: 0,
        items: [],
        grid: nextGrid,
        input: "",
        savedAt: Date.now(),
        editStartedAt: Date.now(),
      });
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
    const nextGrid = emptyGrid();
    setGrid(nextGrid);
    establishDraftBaseline({
      projectId: notebookId,
      kind: nextKind,
      title: nextTitle,
      pages: loadedPages.length > 0 ? loadedPages : [""],
      pageIndex: 0,
      items: [],
      grid: nextGrid,
      input: loadedPages[0] || "",
      savedAt: Date.now(),
      editStartedAt: Date.now(),
    });
  };

  const applyDraft = (draft: NotesDraft) => {
    applyDocument({
      title: draft.title,
      kind: draft.kind,
      pages: draft.pages,
      items: draft.items,
      grid: draft.grid,
      context: draft.input,
    }, draft.projectId);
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
    editStartedAt: editStartedAtRef.current ?? Date.now(),
  });

  const establishDraftBaseline = (draft: NotesDraft) => {
    draftBaselineRef.current = notesDraftSignature(draft);
    editStartedAtRef.current = null;
  };

  const persistEligibleDraft = () => {
    if (!user || readonly || accessDenied) return;
    const draft = snapshotDraft();
    const editStartedAt = editStartedAtRef.current;
    if (
      editStartedAt === null ||
      draftBaselineRef.current === null ||
      notesDraftSignature(draft) === draftBaselineRef.current ||
      notesDraftContentBytes(draft) <= NOTES_DRAFT_MIN_CONTENT_BYTES ||
      Date.now() - editStartedAt <= NOTES_DRAFT_MIN_EDIT_DURATION_MS
    ) {
      return;
    }
    writeNotesDraft(user.uid, { ...draft, editStartedAt, savedAt: Date.now() });
  };

  const flushNotebookPages = () => {
    const next = [...pages];
    next[pageIndex] = input;
    return next;
  };

  const resetToNewNote = (
    nextKind: PortfolioKind = "notebook",
    preserveLastWork = false
  ) => {
    if (user) {
      suppressNextLastWorkRestore.current = true;
      if (!preserveLastWork) clearLastEditorWork(user.uid);
    }
    resetDraft(nextKind);
    setCurrentProjectId(null);
    setError(null);
    setShowList(false);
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
        grid: serializeSpreadsheetGrid(grid),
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
        setNotebooks((current) =>
          current.map((notebook) =>
            notebook.id === currentProjectId
              ? { ...notebook, title, ...payload }
              : notebook
          )
        );
        writeLastEditorWork(user.uid, notebookEditorPath(currentProjectId, editToken, pageIndex));
      } else {
        const newNotebookRef = doc(collection(db, "notebooks"));
        const savedNotebook: Notebook = {
          id: newNotebookRef.id,
          title,
          ...payload,
          authors: [user.uid],
          owner: user.uid,
        };
        await setDoc(newNotebookRef, {
          ...savedNotebook,
          timestamp: new Date().toISOString(),
        });
        setNotebooks((current) => [
          savedNotebook,
          ...current.filter((notebook) => notebook.id !== savedNotebook.id),
        ]);
        setCurrentProjectId(newNotebookRef.id);
        setIsOwner(true);
        writeLastEditorWork(user.uid, notebookEditorPath(newNotebookRef.id, null, pageIndex));
        navigate(`/notes/${newNotebookRef.id}`);
      }
      establishDraftBaseline(snapshotDraft());
      if (user) clearNotesDraft(user.uid);
      return true;
    } catch (err) {
      setError(
        t(PORTFOLIO_SAVE_MESSAGE_KEYS[kind].error, {
          message: err instanceof Error ? err.message : String(err),
        })
      );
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
      const savedNotebook: Notebook = {
        id: newNotebookRef.id,
        title,
        ...payload,
        authors: [user.uid],
        owner: user.uid,
      };
      await setDoc(newNotebookRef, {
        ...savedNotebook,
        timestamp: new Date().toISOString(),
      });
      setNotebooks((current) => [
        savedNotebook,
        ...current.filter((notebook) => notebook.id !== savedNotebook.id),
      ]);
      setCurrentProjectId(newNotebookRef.id);
      setIsOwner(true);
      setReadonly(false);
      writeLastEditorWork(user.uid, notebookEditorPath(newNotebookRef.id, null, pageIndex));
      navigate(`/notes/${newNotebookRef.id}`);
      establishDraftBaseline(snapshotDraft());
      clearNotesDraft(user.uid);
      return true;
    } catch (err) {
      setError(
        t(PORTFOLIO_SAVE_MESSAGE_KEYS[kind].error, {
          message: err instanceof Error ? err.message : String(err),
        })
      );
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
    grid:
      asPortfolioKind(notebook.kind) === "spreadsheet"
        ? serializeSpreadsheetGrid(parseSpreadsheetGrid(notebook.grid))
        : "",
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
                grid: kind === "spreadsheet" ? serializeSpreadsheetGrid(grid) : "",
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
        persistEligibleDraft();
        resetToNewNote("notebook", true);
      }
      return;
    }
    const success = await handleSave();
    if (success) {
      alert(t(PORTFOLIO_SAVE_MESSAGE_KEYS[kind].success));
      resetToNewNote("notebook", true);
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

  const portfolioEntries: PortfolioEntry[] = [
    ...notebooks.map((notebook) => ({
      id: notebook.id,
      title: notebook.title || "(Untitled)",
      kind: "notebook" as const,
    })),
    ...localProblems.map((problem) => ({
      id: problem.id,
      title: problem.title,
      kind: "localProblem" as const,
    })),
  ];
  const attachableProjects: AttachableProject[] = [
    ...notebooks
      .filter((notebook) => user && notebookOwnerId(notebook) === user.uid)
      .map((notebook) => ({
        id: notebook.id,
        title: notebook.title || "(Untitled)",
        kind: asPortfolioKind(notebook.kind),
        linkAccess: notebook.linkAccess === true,
      })),
    ...localProblems.map((problem) => ({
      id: problem.id,
      title: problem.title,
      kind: "localProblem" as const,
      linkAccess: problem.linkAccess === true,
    })),
  ];
  const exportFormats: ProjectExportFormat[] =
    !isLocalProblemMode && kind === "spreadsheet"
      ? ["xlsx", "csv", "txt", "pdf"]
      : ["md", "txt", "pdf"];
  const [exportFormat, setExportFormat] = useState<ProjectExportFormat>("md");
  const selectedExportFormat = exportFormats.includes(exportFormat)
    ? exportFormat
    : exportFormats[0];
  const handleExport = async () => {
    const project = isLocalProblemMode
      ? {
          title: localProblemEditor.title,
          kind: "localProblem" as const,
          context: localProblemEditor.input,
        }
      : {
          title,
          kind,
          context: kind === "notebook" ? input : "",
          pages: kind === "notebook" ? flushNotebookPages() : [],
          items,
          grid,
        };
    try {
      await exportProject(project, selectedExportFormat);
    } catch (exportError) {
      console.error("Could not export project:", exportError);
      alert(
        exportError instanceof Error
          ? exportError.message
          : t("notes.exportError")
      );
    }
  };
  const entriesInFolder = (folderId: string) =>
    portfolioEntries.filter((entry) => (
      (portfolioOrganization.assignments[portfolioWorkKey(entry.kind, entry.id)] || "") ===
      folderId
    ));
  const portfolioFolderGroups =
    portfolioFolderFilter === "all"
      ? [
          ...portfolioOrganization.folders.map((folder) => ({
            ...folder,
            entries: entriesInFolder(folder.id),
          })),
          {
            id: "",
            name: t("portfolio.unfiled"),
            entries: entriesInFolder(""),
          },
        ]
      : portfolioFolderFilter === "unfiled"
        ? [{ id: "", name: t("portfolio.unfiled"), entries: entriesInFolder("") }]
        : portfolioOrganization.folders
            .filter((folder) => folder.id === portfolioFolderFilter)
            .map((folder) => ({ ...folder, entries: entriesInFolder(folder.id) }));

  const renderPortfolioEntry = (entry: PortfolioEntry) => {
    const folderId =
      portfolioOrganization.assignments[portfolioWorkKey(entry.kind, entry.id)] || "";
    return (
      <PortfolioWorkRow key={`${entry.kind}-${entry.id}`}>
        <ProjectTitleClickable
          onClick={() => {
            if (entry.kind === "localProblem") {
              openLocalProblem(entry.id);
              return;
            }
            if (!confirmDiscardCurrentEditor()) return;
            const notebook = notebooks.find((item) => item.id === entry.id);
            if (!notebook) return;
            applyDocument(notebook, notebook.id);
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
          <KindBadge
            $color={
              entry.kind === "notebook"
                ? PORTFOLIO_COLORS[
                    asPortfolioKind(notebooks.find((item) => item.id === entry.id)?.kind)
                  ]
                : PORTFOLIO_COLORS.localProblem
            }
          >
            {entry.kind === "notebook"
              ? PORTFOLIO_LABELS[
                  asPortfolioKind(notebooks.find((item) => item.id === entry.id)?.kind)
                ]
              : t("title.localProblem")}
          </KindBadge>
          {entry.title}
        </ProjectTitleClickable>
        <PortfolioSelect
          value={folderId}
          aria-label={t("portfolio.moveToFolder")}
          disabled={!portfolioOrganizationReady || portfolioOrganizationSaving}
          onChange={(event) => {
            void assignPortfolioWork(entry, event.target.value);
          }}
        >
          <option value="">{t("portfolio.unfiled")}</option>
          {portfolioOrganization.folders.map((folder) => (
            <option key={folder.id} value={folder.id}>
              {folder.name}
            </option>
          ))}
        </PortfolioSelect>
        {entry.kind === "notebook" ? (
          <DeleteIconButton
            onClick={(event) => {
              event.stopPropagation();
              void deleteNotebookById(entry.id);
            }}
          >
            Delete
          </DeleteIconButton>
        ) : (
          <DeleteIconButton
            type="button"
            disabled={localProblemEditor.loading}
            onClick={(event) => {
              event.stopPropagation();
              void localProblemEditor.onDeleteById(entry.id, entry.title);
            }}
          >
            Delete
          </DeleteIconButton>
        )}
      </PortfolioWorkRow>
    );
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
              applyDocument(data, notebookId);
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
        key={
          isLocalProblemMode
            ? `localProblem:${localProblemId || "new"}`
            : `notebook:${currentProjectId || "new"}:${kind}:${pageIndex}`
        }
        ref={editorRef}
        user={user}
        accent={isLocalProblemMode ? PORTFOLIO_COLORS.localProblem : PORTFOLIO_COLORS[kind]}
        status={
          isLocalProblemMode
            ? localProblemEditor.status
            : currentProjectId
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
            {isLocalProblemMode &&
            localProblemEditor.projectId &&
            localProblemEditor.canShare ? (
              <Button
                style={{ padding: "4px 10px", fontSize: "13px" }}
                onClick={localProblemEditor.onOpenShare}
              >
                {t("resourceShare.manageSharing")}
              </Button>
            ) : null}
            {!isLocalProblemMode && currentProjectId && isOwner ? (
              <Button
                style={{ padding: "4px 10px", fontSize: "13px" }}
                onClick={() => {
                  setShareDialogOpen(true);
                  if (currentProjectId) void loadEditors(currentProjectId);
                }}
              >
                {t("notes.manageEditors")}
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
                  onClick={() => requestNewNote("notebook")}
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
                        onClick={() => requestNewNote("list")}
                      >
                        Create a new list
                      </MoreItem>
                      <MoreItem
                        type="button"
                        $color={PORTFOLIO_COLORS.spreadsheet}
                        onClick={() => requestNewNote("spreadsheet")}
                      >
                        Create a new spreadsheet
                      </MoreItem>
                      <MoreItem
                        type="button"
                        $color={PORTFOLIO_COLORS.localProblem}
                        onClick={() => openLocalProblem("new")}
                      >
                        Create a local problem
                      </MoreItem>
                    </MoreMenu>
                  ) : null}
                </MoreWrap>
              </>
            ) : null}
          </div>
        }
        error={
          isLocalProblemMode
            ? localProblemEditor.error
              ? <ErrorMessage>{localProblemEditor.error}</ErrorMessage>
              : null
            : error
              ? <ErrorMessage>{error}</ErrorMessage>
              : null
        }
        title={isLocalProblemMode ? localProblemEditor.title : title}
        onTitleChange={(next) => {
          if (isLocalProblemMode) {
            localProblemEditor.onTitleChange(next);
          } else {
            setTitle(next);
            setError(null);
          }
        }}
        titlePlaceholder={
          isLocalProblemMode
            ? localProblemEditor.titlePlaceholder
            : `Enter ${PORTFOLIO_LABELS[kind].toLowerCase()} title...`
        }
        titleDisabled={isLocalProblemMode ? localProblemEditor.readonly : readonly}
        value={isLocalProblemMode ? localProblemEditor.input : input}
        onChange={(next) => {
          if (isLocalProblemMode) {
            localProblemEditor.onInputChange(next);
          } else {
            setInput(next);
            setError(null);
          }
        }}
        placeholder={
          isLocalProblemMode ? localProblemEditor.placeholder : "Write your notes here..."
        }
        readOnly={isLocalProblemMode ? localProblemEditor.readonly : readonly}
        header={
          isLocalProblemMode ? (
            localProblemEditor.header
          ) : kind === "notebook" ? (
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
          isLocalProblemMode ? undefined : kind === "list" ? (
            <ListEditor items={items} readOnly={readonly} onChange={setItems} />
          ) : kind === "spreadsheet" ? (
            <SpreadsheetEditor grid={grid} readOnly={readonly} onChange={setGrid} />
          ) : undefined
        }
        onSave={async () => {
          if (isLocalProblemMode) {
            const success = await localProblemEditor.onSave();
            if (success) {
              alert(t(PORTFOLIO_SAVE_MESSAGE_KEYS.localProblem.success));
            }
            return success;
          }
          const success = await handleSave();
          if (success) {
            alert(t(PORTFOLIO_SAVE_MESSAGE_KEYS[kind].success));
          }
          return success;
        }}
        onSaveAs={async () => {
          if (isLocalProblemMode) {
            const success = await localProblemEditor.onSaveAs();
            if (success) {
              alert(t(PORTFOLIO_SAVE_MESSAGE_KEYS.localProblem.saveAs));
            }
            return success;
          }
          const success = await handleSaveAs();
          if (success) {
            alert(t(PORTFOLIO_SAVE_MESSAGE_KEYS[kind].saveAs));
          }
          return success;
        }}
        onExit={
          isLocalProblemMode
            ? () => localProblemEditor.onExit(isCtrlPressed)
            : handleSaveAndExitOrExit
        }
        onNew={
          isLocalProblemMode
            ? () => {
                if (!confirmDiscardCurrentEditor()) return;
                localProblemEditor.onNew();
                openLocalProblem("new", null, true);
              }
            : () => requestNewNote()
        }
        onDelete={
          isLocalProblemMode
            ? localProblemEditor.onDelete
            : currentProjectId && isOwner
              ? () => deleteNotebookById(currentProjectId)
              : undefined
        }
        overlay={
          showList ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <strong style={{ color: "#fff", fontSize: 18 }}>My portfolio</strong>
                <Button type="button" onClick={() => setShowList(false)}>
                  Hide my portfolio
                </Button>
              </div>
              <PortfolioControls
                as="form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void createPortfolioFolder();
                }}
              >
                <PortfolioInput
                  value={newPortfolioFolderName}
                  maxLength={40}
                  placeholder={t("portfolio.folderName")}
                  aria-label={t("portfolio.folderName")}
                  disabled={!portfolioOrganizationReady || portfolioOrganizationSaving}
                  onChange={(event) => setNewPortfolioFolderName(event.target.value)}
                />
                <Button
                  type="submit"
                  disabled={!portfolioOrganizationReady || portfolioOrganizationSaving}
                >
                  {t("portfolio.createFolder")}
                </Button>
              </PortfolioControls>
              <PortfolioControls>
                <label htmlFor="portfolio-folder-filter">
                  {t("portfolio.folderFilter")}
                </label>
                <PortfolioSelect
                  id="portfolio-folder-filter"
                  value={portfolioFolderFilter}
                  disabled={!portfolioOrganizationReady}
                  onChange={(event) => setPortfolioFolderFilter(event.target.value)}
                >
                  <option value="all">{t("portfolio.allItems")}</option>
                  <option value="unfiled">{t("portfolio.unfiled")}</option>
                  {portfolioOrganization.folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </PortfolioSelect>
                {portfolioOrganization.folders.some(
                  (folder) => folder.id === portfolioFolderFilter
                ) && (
                  <Button
                    type="button"
                    disabled={portfolioOrganizationSaving}
                    onClick={() => void deletePortfolioFolder(portfolioFolderFilter)}
                  >
                    {t("portfolio.deleteFolder")}
                  </Button>
                )}
              </PortfolioControls>
              {portfolioOrganizationError && (
                <div role="alert" style={{ color: "#ff8080" }}>
                  {portfolioOrganizationError}
                </div>
              )}
              {!portfolioOrganizationReady && !portfolioOrganizationError && (
                <div style={{ color: "#aaa" }}>{t("widgets.loading")}</div>
              )}
              <ProjectList>
                {portfolioOrganizationReady &&
                portfolioEntries.length === 0 &&
                portfolioOrganization.folders.length === 0 ? (
                  <ProjectListItem>No saved items found.</ProjectListItem>
                ) : portfolioOrganizationReady ? (
                  portfolioFolderGroups.flatMap((group) => [
                    <PortfolioFolderHeading key={`folder-${group.id || "unfiled"}`}>
                      {`📁 ${group.name} (${group.entries.length})`}
                    </PortfolioFolderHeading>,
                    ...(group.entries.length > 0
                      ? group.entries.map(renderPortfolioEntry)
                      : [
                          <ProjectListItem key={`empty-${group.id || "unfiled"}`}>
                            {t("portfolio.emptyFolder")}
                          </ProjectListItem>,
                        ]),
                  ])
                ) : null}
                {portfolioOrganizationReady &&
                  portfolioEntries.length === 0 &&
                  portfolioFolderGroups.length === 0 && (
                    <ProjectListItem>No saved items found.</ProjectListItem>
                  )}
              </ProjectList>
            </>
          ) : null
        }
        toolbar={
          <>
            <PortfolioControls>
              <label htmlFor="project-export-format">{t("notes.exportFormat")}</label>
              <PortfolioSelect
                id="project-export-format"
                value={selectedExportFormat}
                onChange={(event) =>
                  setExportFormat(event.target.value as ProjectExportFormat)
                }
              >
                {exportFormats.map((format) => (
                  <option key={format} value={format}>
                    {t(
                      format === "md"
                        ? "notes.exportMd"
                        : format === "txt"
                          ? "notes.exportTxt"
                          : format === "csv"
                            ? "notes.exportCsv"
                            : format === "xlsx"
                              ? "notes.exportXlsx"
                              : "notes.exportPdf"
                    )}
                  </option>
                ))}
              </PortfolioSelect>
              <Button type="button" onClick={() => void handleExport()}>
                {t("notes.export")}
              </Button>
            </PortfolioControls>
            {user &&
            (isLocalProblemMode || kind === "notebook") &&
            (isLocalProblemMode ? !localProblemEditor.readonly : !readonly) ? (
              <AttachProjectWidget
                user={user}
                projects={attachableProjects}
                currentProjectId={
                  isLocalProblemMode ? localProblemEditor.projectId : currentProjectId
                }
                onAttach={(markdown) => editorRef.current?.insertTextAtCursor(markdown)}
              />
            ) : null}
            {isLocalProblemMode && user && !localProblemEditor.readonly ? (
              <Button
                onClick={async () => {
                  const success = await localProblemEditor.onSave();
                  if (success) {
                    alert(t(PORTFOLIO_SAVE_MESSAGE_KEYS.localProblem.success));
                  }
                }}
                disabled={localProblemEditor.loading}
              >
                {localProblemEditor.loading
                  ? "Saving..."
                  : localProblemEditor.projectId
                    ? "Update local problem"
                    : "Save local problem"}
              </Button>
            ) : null}
            {!isLocalProblemMode && user && !readonly && (
              <Button
                onClick={async () => {
                  const success = await handleSave();
                  if (success) {
                    alert(t(PORTFOLIO_SAVE_MESSAGE_KEYS[kind].success));
                  }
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
            {isLocalProblemMode && user ? (
              <Button
                warning={isCtrlPressed}
                onClick={(event) => void localProblemEditor.onExit(event.ctrlKey)}
                disabled={
                  localProblemEditor.loading ||
                  (!isCtrlPressed && !localProblemEditor.readonly && !user)
                }
              >
                {localProblemEditor.readonly
                  ? "Exit"
                  : isCtrlPressed
                    ? "Exit without saving"
                    : "Save and exit"}
              </Button>
            ) : null}
            {isLocalProblemMode &&
            localProblemEditor.projectId &&
            localProblemEditor.canShare ? (
              <>
                <Button
                  onClick={() => void localProblemEditor.onCopyViewLink()}
                  disabled={localProblemEditor.loading}
                >
                  Copy view link
                </Button>
                <Button
                  onClick={() => void localProblemEditor.onCopyEditLink()}
                  disabled={localProblemEditor.loading}
                >
                  Copy edit link
                </Button>
                <Button
                  danger
                  onClick={() => localProblemEditor.onDelete?.()}
                  disabled={localProblemEditor.loading}
                >
                  Delete local problem
                </Button>
              </>
            ) : null}
            {!isLocalProblemMode && user && !readonly && (
              <Button
                warning={isCtrlPressed}
                onClick={(event) => void handleSaveAndExitOrExit(event.ctrlKey)}
                disabled={saving || (!isCtrlPressed && !user)}
              >
                {isCtrlPressed ? "Exit without saving" : "Save and exit"}
              </Button>
            )}
            {!isLocalProblemMode && currentProjectId && isOwner && (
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
            {!isLocalProblemMode && currentProjectId && isOwner && (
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
            {!isLocalProblemMode && currentProjectId && isOwner && (
              <Button danger onClick={() => void deleteNotebookById(currentProjectId)}>
                {`Delete ${PORTFOLIO_LABELS[kind].toLowerCase()}`}
              </Button>
            )}
          </>
        }
        children={isLocalProblemMode ? localProblemEditor.metadata : undefined}
      />
      {user ? (
        <RestoreDeletedWork
          uid={user.uid}
          onRestored={(notebookId, data) => {
            applyDocument(data, notebookId);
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
          editorManagement={
            <>
              <h3 style={{ margin: "18px 0 8px", color: "#e8edf2", fontSize: 15 }}>
                {t("notes.manageEditors")}
              </h3>
              <p style={{ margin: "0 0 12px", color: "#c4ced7", fontSize: 14, lineHeight: 1.5 }}>
                Add someone by nickname to let them edit this notebook.
              </p>
              <AccessRow>
                <AccessInput
                  value={inviteNickname}
                  placeholder="Nickname"
                  aria-label="Editor nickname"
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
              {accessError ? <ErrorMessage role="alert">{accessError}</ErrorMessage> : null}
              <AccessList>
                {editors.length === 0 ? (
                  <AccessItem>No editors have been added.</AccessItem>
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
          }
          onSharedWithChange={setSharedReaders}
          onLinkAccessChange={setLinkAccess}
          onClose={() => setShareDialogOpen(false)}
        />
      )}
      {isLocalProblemMode ? localProblemEditor.shareDialog : null}
    </>
  );
}
