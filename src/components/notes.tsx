import { useEffect, useMemo, useRef, useState } from "react";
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
  hasEditAccess,
  listEditors,
  type SharedEditor,
} from "../game/edit-share";
import { getUserDocument } from "../user-document";
import GadtacMarkdown from "./gadtac-markdown";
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
  PageButton,
  PORTFOLIO_COLORS,
  SpreadsheetEditor,
  asPortfolioKind,
  emptyGrid,
  newListItem,
  parseFlashcards,
  type Flashcard,
  type ListItem,
  type PortfolioItemKind,
  type PortfolioKind,
} from "./portfolio-body";
import FlashcardEditor from "./flashcard-editor";
import {
  EDITOR_RESTORE_PROMPT,
  clearNotesDraft,
  clearUnsavedProgress,
  isRestorableNotesDraft,
  NOTES_DRAFT_MIN_CONTENT_BYTES,
  NOTES_DRAFT_MIN_EDIT_DURATION_MS,
  notesDraftContentBytes,
  notesDraftHasContent,
  notesDraftSignature,
  readNotesDraft,
  readUnsavedProgress,
  writeNotesDraft,
  writeUnsavedProgress,
  type NotesDraft,
} from "../game/editor-draft";
import { addDeletedWork, type DeletedNotebookPayload } from "../game/deleted-work";
import RestoreDeletedWork from "./restore-deleted-work";
import { DROPDOWN_CLOSE_DELAY_MS } from "../game/dropdown";
import ResourceShareDialog from "./resource-share-dialog";
import {
  loadVisibleSharedProjects,
  rememberSharedProject,
  type PortfolioProject,
} from "../game/shared-projects";
import AttachProjectWidget from "./attach-project-widget";
import { useLanguage } from "../language";
import { useLocalProblemEditor } from "./local-problem-editor";
import {
  EXPORT_FORMATS,
  exportProject,
  projectFile,
  zipFiles,
  type ExportableProjectKind,
  type ProjectExportData,
  type ProjectExportFormat,
} from "../game/project-export";
import { readExportFormats, writeExportFormats } from "../game/export-formats";
import { ExportFormatPopover } from "./export-format-popover";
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
import { useDocumentCollab } from "./use-document-collab";
import CollabPresence from "./collab-presence";
import type { CollabSnapshot } from "../game/document-collab";

type Notebook = {
  id: string;
  title?: string;
  context?: string;
  kind?: PortfolioKind;
  pages?: string[];
  items?: ListItem[];
  cards?: unknown;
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
  itemKind: PortfolioItemKind;
};

function readNotice(data: {
  notice?: unknown;
  noticePasswordHash?: unknown;
  noticeEnabled?: unknown;
}) {
  const notice = typeof data.notice === "string" ? data.notice : "";
  const noticePasswordHash =
    typeof data.noticePasswordHash === "string" ? data.noticePasswordHash : "";
  const noticeEnabled =
    data.noticeEnabled === true || notice.trim().length > 0 || noticePasswordHash.length > 0;
  return { notice, noticeEnabled, noticePasswordHash };
}

function noticeGateKey(notebookId: string, passwordHash: string) {
  return `gadtac-notice-ok:${notebookId}:${passwordHash || "open"}`;
}

async function digestPassword(password: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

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
  flashcard: {
    error: "notes.saveErrorFlashcard",
    success: "notes.saveSuccessFlashcard",
    saveAs: "notes.saveAsFlashcard",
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

const CopyLinkBackdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.55);
`;

const CopyLinkDialog = styled.div`
  display: grid;
  gap: 10px;
  width: min(420px, 100%);
  padding: 18px;
  background: #1e1e1e;
  border: 1px solid #394a59;
  border-radius: 12px;
  color: #e8edf2;
`;

const CopyLinkTitle = styled.h2`
  margin: 0 0 4px;
  color: #fff;
  font-size: 18px;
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

const FormatLabel = styled.span`
  color: #fff;
  font-size: 14px;
`;

const OutlineButton = styled.button`
  padding: 2px 8px;
  background: transparent;
  color: #fff;
  font-weight: 700;
  font-size: 12px;
  line-height: 1.4;
  border: 1px solid #fff;
  border-radius: 8px;
  cursor: pointer;
  white-space: nowrap;
`;

const MarkButton = styled.button`
  width: 28px;
  height: 28px;
  padding: 0;
  background: transparent;
  color: #fff;
  border: 0;
  border-radius: 8px;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
`;

const EXPORT_FORMAT_LABEL: Record<ProjectExportFormat, "notes.exportMd" | "notes.exportTxt" | "notes.exportCsv" | "notes.exportXlsx" | "notes.exportPdf" | "notes.exportPptx"> = {
  md: "notes.exportMd",
  txt: "notes.exportTxt",
  csv: "notes.exportCsv",
  xlsx: "notes.exportXlsx",
  pdf: "notes.exportPdf",
  pptx: "notes.exportPptx",
};

const PortfolioFolderHeading = styled.li<{ $accent?: string }>`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  border-bottom: 1px solid #394a59;
  border-left: 4px solid ${({ $accent }) => $accent || "transparent"};
  color: #a9c5df;
  font-size: 15px;
  font-weight: 700;
`;

const FolderColorInput = styled.input`
  width: 28px;
  height: 22px;
  margin-left: auto;
  padding: 0;
  border: 1px solid #3a4a59;
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
`;

const PortfolioWorkRow = styled(ProjectListItem)<{ $accent?: string }>`
  gap: 10px;
  border-left: 4px solid ${({ $accent }) => $accent || "transparent"};
`;

const SharedBadge = styled.span`
  margin-left: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #f5c518;
  color: #1a1400;
  font-size: 12px;
  font-weight: 800;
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

function kindLabelKey(kind: PortfolioKind) {
  if (kind === "list") return "notes.kindList" as const;
  if (kind === "spreadsheet") return "notes.kindSpreadsheet" as const;
  if (kind === "flashcard") return "notes.kindFlashcard" as const;
  return "notes.kindNotebook" as const;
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
  const [collabName, setCollabName] = useState("");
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
  const [cards, setCards] = useState<Flashcard[]>([]);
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
  const [formatMenu, setFormatMenu] = useState(false);
  const [exportFormats, setExportFormats] = useState(readExportFormats);
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const createMenuTimer = useRef<number | null>(null);
  const restoreChecked = useRef(false);
  const lastWorkRestoreAttemptedForUser = useRef<string | null>(null);
  const suppressNextLastWorkRestore = useRef(false);
  const pendingDraftRef = useRef<NotesDraft | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [editors, setEditors] = useState<SharedEditor[]>([]);
  const [editLinkAccess, setEditLinkAccess] = useState(false);
  const [editorsCanManageNoticePassword, setEditorsCanManageNoticePassword] = useState(false);
  const [canManageNoticePassword, setCanManageNoticePassword] = useState(true);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [revealedPassword, setRevealedPassword] = useState("");
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [copyLinkOpen, setCopyLinkOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveSaving, setLeaveSaving] = useState(false);
  const leaveResolver = useRef<((proceed: boolean) => void) | null>(null);
  useEffect(() => {
    if (!copyLinkOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCopyLinkOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [copyLinkOpen]);
  useEffect(() => {
    if (!leaveOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !leaveSaving) chooseLeave("cancel");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leaveOpen, leaveSaving]);
  const [sharedReaders, setSharedReaders] = useState<string[]>([]);
  const [blockedViewers, setBlockedViewers] = useState<string[]>([]);
  const [blockedEditors, setBlockedEditors] = useState<string[]>([]);
  const [linkAccess, setLinkAccess] = useState(true);
  const [notice, setNotice] = useState("");
  const [noticeEnabled, setNoticeEnabled] = useState(false);
  const [noticePasswordHash, setNoticePasswordHash] = useState("");
  const [noticePasswordDraft, setNoticePasswordDraft] = useState("");
  const [noticeEditing, setNoticeEditing] = useState(false);
  const [noticeGate, setNoticeGate] = useState(false);
  const [noticeGatePassword, setNoticeGatePassword] = useState("");
  const [noticeGateError, setNoticeGateError] = useState("");
  const noticeWasOnServerRef = useRef(false);
  const sharingLinkAccessRef = useRef(true);
  const noticeTextRef = useRef("");
  noticeTextRef.current = notice;
  const localExtraRef = useRef<() => Promise<Record<string, unknown>>>(async () => ({}));
  const localSavedRef = useRef<(id: string) => Promise<string | void>>(async () => "");
  const loadEditorsRef = useRef<
    (collectionName: "notebooks" | "localProblems", resourceId: string) => Promise<void>
  >(async () => {});
  sharingLinkAccessRef.current = linkAccess;
  const [sharedProjects, setSharedProjects] = useState<PortfolioProject[]>([]);
  const draftBaselineRef = useRef<string | null>(null);
  const editStartedAtRef = useRef<number | null>(null);
  const accumulatedEditMsRef = useRef(0);
  const accumulatedBytesRef = useRef(0);
  const progressTickRef = useRef<number | null>(null);
  const savedBytesRef = useRef(0);
  const lastByteSampleRef = useRef<number | null>(null);

  const openLocalProblem = async (
    id: string,
    editToken?: string | null,
    skipConfirmation = false
  ) => {
    if (!skipConfirmation && !(await requestLeave())) return;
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

  const hydrateLocalProblem = (
    data: {
      readers?: unknown;
      linkAccess?: unknown;
      editLinkAccess?: unknown;
      blockedViewers?: unknown;
      blockedEditors?: unknown;
      editorsCanManageNoticePassword?: unknown;
      notice?: unknown;
      noticeEnabled?: unknown;
      noticePasswordHash?: unknown;
    },
    meta: { id: string; canWrite: boolean; isOwner: boolean },
  ) => {
    const asUids = (value: unknown) =>
      Array.isArray(value) ? value.filter((uid): uid is string => typeof uid === "string") : [];
    setSharedReaders(asUids(data.readers));
    setBlockedViewers(asUids(data.blockedViewers));
    setBlockedEditors(asUids(data.blockedEditors));
    setLinkAccess(data.linkAccess === true);
    setEditLinkAccess(data.editLinkAccess === true);
    const editorsMayManagePassword = data.editorsCanManageNoticePassword === true;
    setEditorsCanManageNoticePassword(editorsMayManagePassword);
    setCanManageNoticePassword(meta.isOwner || editorsMayManagePassword);
    setPasswordVisible(false);
    setRevealedPassword("");
    const loadedNotice = readNotice(data);
    noticeWasOnServerRef.current = loadedNotice.noticeEnabled;
    setNotice(loadedNotice.notice);
    setNoticeEnabled(loadedNotice.noticeEnabled);
    setNoticePasswordHash(loadedNotice.noticePasswordHash);
    setNoticePasswordDraft("");
    setNoticeEditing(false);
    setNoticeGatePassword("");
    setNoticeGateError("");
    setNoticeGate(
      Boolean(meta.id) &&
        loadedNotice.noticeEnabled &&
        !meta.canWrite &&
        window.localStorage.getItem(noticeGateKey(meta.id, loadedNotice.noticePasswordHash)) !== "1",
    );
    if (meta.isOwner && meta.id) void loadEditorsRef.current("localProblems", meta.id);
    else setEditors([]);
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
    onHydrate: hydrateLocalProblem,
    collectExtra: () => localExtraRef.current(),
    onSavedDocument: (id) => localSavedRef.current(id),
    sharingLinkAccess: () => sharingLinkAccessRef.current,
    noticeText: () => noticeTextRef.current,
    noticeRevision: () =>
      `${notice}\0${noticeEnabled}\0${noticePasswordHash}\0${noticePasswordDraft}`,
  });
  usePageTitle(isLocalProblemMode ? localProblemEditor.title : title);

  const editorHasUnsavedChanges = () =>
    isLocalProblemMode
      ? localProblemEditor.isDirty
      : draftBaselineRef.current !== null &&
        notesDraftSignature(snapshotDraft()) !== draftBaselineRef.current;

  const requestLeave = () => {
    if (!editorHasUnsavedChanges()) return Promise.resolve(true);
    setLeaveOpen(true);
    return new Promise<boolean>((resolve) => {
      leaveResolver.current = resolve;
    });
  };

  const resolveLeave = (proceed: boolean) => {
    setLeaveOpen(false);
    setLeaveSaving(false);
    const resolve = leaveResolver.current;
    leaveResolver.current = null;
    resolve?.(proceed);
  };

  const chooseLeave = async (choice: "save" | "discard" | "cancel") => {
    if (choice === "cancel") {
      resolveLeave(false);
      return;
    }
    if (choice === "discard") {
      resolveLeave(true);
      return;
    }
    setLeaveSaving(true);
    const ok = isLocalProblemMode ? await localProblemEditor.onSave() : await handleSave();
    setLeaveSaving(false);
    if (!ok) return;
    resolveLeave(true);
  };

  const requestNewNote = async (nextKind: PortfolioKind = "notebook") => {
    if (await requestLeave()) resetToNewNote(nextKind);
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

  useEffect(() => {
    if (!user) {
      setCollabName("");
      return;
    }
    let cancelled = false;
    void editorLabel(user.uid, user.displayName || "").then((label) => {
      if (!cancelled) setCollabName(label);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const loadEditors = async (
    collectionName: "notebooks" | "localProblems",
    notebookId: string,
  ) => {
    try {
      const listed = await listEditors(collectionName, notebookId);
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
  loadEditorsRef.current = loadEditors;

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
        setBlockedViewers([]);
        setBlockedEditors([]);
        setLinkAccess(true);
        setEditLinkAccess(false);
        setNotice("");
        setNoticeEnabled(false);
        setNoticePasswordHash("");
        setNoticePasswordDraft("");
        setNoticeEditing(false);
        setNoticeGate(false);
        noticeWasOnServerRef.current = false;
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
        const asUids = (value: unknown) =>
          Array.isArray(value) ? value.filter((uid): uid is string => typeof uid === "string") : [];
        const nextBlockedViewers = asUids(notebook.blockedViewers);
        const nextBlockedEditors = asUids(notebook.blockedEditors);
        const viewBlocked = !owned && !isAuthor && nextBlockedViewers.includes(user.uid);
        const editBlocked = !owned && !isAuthor && nextBlockedEditors.includes(user.uid);
        const canWrite =
          owned ||
          isAuthor ||
          (!viewBlocked && !editBlocked && (invited || notebook.editLinkAccess === true));
        const readers = asUids(notebook.readers);
        const hasReadAccess =
          owned ||
          isAuthor ||
          (!viewBlocked &&
            (notebook.linkAccess !== false ||
              notebook.editLinkAccess === true ||
              readers.includes(user.uid)));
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
        setBlockedViewers(nextBlockedViewers);
        setBlockedEditors(nextBlockedEditors);
        setLinkAccess(notebook.linkAccess !== false);
        setEditLinkAccess(notebook.editLinkAccess === true);
        const editorsMayManagePassword = notebook.editorsCanManageNoticePassword === true;
        setEditorsCanManageNoticePassword(editorsMayManagePassword);
        setCanManageNoticePassword(owned || isAuthor || editorsMayManagePassword);
        setPasswordVisible(false);
        setRevealedPassword("");
        const loadedNotice = readNotice(notebook);
        noticeWasOnServerRef.current = loadedNotice.noticeEnabled;
        setNoticeGatePassword("");
        setNoticeGateError("");
        setNoticeGate(
          loadedNotice.noticeEnabled &&
            !canWrite &&
            window.localStorage.getItem(
              noticeGateKey(projectId, loadedNotice.noticePasswordHash)
            ) !== "1"
        );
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
        if (owned) void loadEditors("notebooks", projectId);
        else {
          setEditors([]);
          const ownerId = notebookOwnerId(notebook);
          void rememberSharedProject(user.uid, {
            id: projectId,
            collection: "notebooks",
            kind: notebookKind,
            title:
              typeof notebook.title === "string" && notebook.title.trim()
                ? notebook.title.trim()
                : "(Untitled)",
            ownerId,
            linkAccess: notebook.linkAccess !== false,
            access: canWrite ? "edit" : "view",
            shared: true,
          });
        }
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

  useEffect(() => {
    if (!user || !showList) return;
    let active = true;
    loadVisibleSharedProjects(user.uid)
      .then((projects) => {
        if (active) setSharedProjects(projects);
      })
      .catch((loadError) => {
        console.error("Could not load shared projects:", loadError);
      });
    return () => {
      active = false;
    };
  }, [user, showList]);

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

  const setPortfolioFolderColor = async (folderId: string, color: string) => {
    const current = portfolioOrganizationRef.current;
    const folders = current.folders.map((folder) => {
      if (folder.id !== folderId) return folder;
      if (!color) return { id: folder.id, name: folder.name };
      return { ...folder, color };
    });
    await persistPortfolioOrganization({ ...current, folders });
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
    if (draft && (draft.projectId === projectId || (!draft.projectId && !projectId))) {
      const stored = readUnsavedProgress(user.uid, draft.projectId);
      accumulatedEditMsRef.current = Math.max(stored.editMs, draft.accumulatedEditMs ?? 0);
      accumulatedBytesRef.current = Math.max(stored.bytes, draft.accumulatedBytes ?? 0);
    }
    if (!draft || !notesDraftHasContent(draft)) {
      if (draft) clearNotesDraft(user.uid);
      return;
    }
    if (!isRestorableNotesDraft(draft)) return;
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
      clearUnsavedProgress(user.uid, draft.projectId);
      accumulatedEditMsRef.current = 0;
      accumulatedBytesRef.current = 0;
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
    if (!user) return;
    const stored = readUnsavedProgress(user.uid, currentProjectId);
    const draft = readNotesDraft(user.uid);
    const sameDraft =
      draft !== null &&
      (draft.projectId === currentProjectId || (!draft.projectId && !currentProjectId));
    accumulatedEditMsRef.current = Math.max(
      stored.editMs,
      sameDraft ? draft.accumulatedEditMs ?? 0 : 0,
    );
    accumulatedBytesRef.current = Math.max(
      stored.bytes,
      sameDraft ? draft.accumulatedBytes ?? 0 : 0,
    );
    progressTickRef.current = null;
    lastByteSampleRef.current = null;
  }, [user, currentProjectId]);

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
      if (progressTickRef.current !== null && document.visibilityState !== "hidden") {
        accumulatedEditMsRef.current += Date.now() - progressTickRef.current;
        writeUnsavedProgress(user.uid, currentProjectId, {
          editMs: accumulatedEditMsRef.current,
          bytes: accumulatedBytesRef.current,
        });
      }
      progressTickRef.current = null;
      return;
    }
    const now = Date.now();
    if (progressTickRef.current !== null) {
      accumulatedEditMsRef.current += now - progressTickRef.current;
    }
    progressTickRef.current = now;
    editStartedAtRef.current = editStartedAtRef.current ?? now;
    const bytes = notesDraftContentBytes(draft);
    const previous = lastByteSampleRef.current ?? savedBytesRef.current;
    if (bytes > previous) accumulatedBytesRef.current += bytes - previous;
    lastByteSampleRef.current = bytes;
    writeUnsavedProgress(user.uid, currentProjectId, {
      editMs: accumulatedEditMsRef.current,
      bytes: accumulatedBytesRef.current,
    });
    const delay =
      accumulatedEditMsRef.current <= NOTES_DRAFT_MIN_EDIT_DURATION_MS
        ? NOTES_DRAFT_MIN_EDIT_DURATION_MS - accumulatedEditMsRef.current + 1
        : 400;
    const timer = window.setTimeout(() => {
      if (progressTickRef.current !== null && document.visibilityState !== "hidden") {
        accumulatedEditMsRef.current += Date.now() - progressTickRef.current;
        progressTickRef.current = Date.now();
      }
      persistEligibleDraft();
    }, delay);
    const onVisibility = () => {
      if (document.visibilityState !== "hidden" || progressTickRef.current === null) return;
      accumulatedEditMsRef.current += Date.now() - progressTickRef.current;
      progressTickRef.current = null;
      writeUnsavedProgress(user.uid, currentProjectId, {
        editMs: accumulatedEditMsRef.current,
        bytes: accumulatedBytesRef.current,
      });
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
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
    notice,
    noticeEnabled,
    noticePasswordHash,
    noticePasswordDraft,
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
    cards,
    grid,
    notice,
    noticeEnabled,
    noticePasswordHash,
    noticePasswordDraft,
  ]);

  const resetDraft = (nextKind: PortfolioKind) => {
    const nextGrid = emptyGrid();
    setKind(nextKind);
    setTitle("");
    setInput("");
    setPages([""]);
    setPageIndex(0);
    setItems([]);
    setCards([]);
    setGrid(nextGrid);
    setNotice("");
    setNoticeEnabled(false);
    setNoticePasswordHash("");
    setNoticePasswordDraft("");
    setNoticeEditing(false);
    setNoticeGate(false);
    noticeWasOnServerRef.current = false;
    setLinkAccess(true);
    setEditLinkAccess(false);
    setBlockedViewers([]);
    setBlockedEditors([]);
    setEditorsCanManageNoticePassword(false);
    setCanManageNoticePassword(true);
    setPasswordVisible(false);
    setRevealedPassword("");
    establishDraftBaseline({
      projectId: null,
      kind: nextKind,
      title: "",
      pages: [""],
      pageIndex: 0,
      items: [],
      cards: [],
      grid: nextGrid,
      input: "",
      notice: "",
      noticeEnabled: false,
      noticePasswordHash: "",
      savedAt: Date.now(),
      editStartedAt: Date.now(),
    }, true);
  };

  const applyDocument = (notebook: {
    title?: unknown;
    kind?: unknown;
    context?: unknown;
    pages?: unknown;
    items?: unknown;
    cards?: unknown;
    grid?: unknown;
    notice?: unknown;
    noticeEnabled?: unknown;
    noticePasswordHash?: unknown;
  }, notebookId: string | null = null) => {
    const nextKind = asPortfolioKind(notebook.kind);
    const nextTitle = typeof notebook.title === "string" ? notebook.title : "";
    const loadedNotice = readNotice(notebook);
    setKind(nextKind);
    setTitle(nextTitle);
    setNotice(loadedNotice.notice);
    setNoticeEnabled(loadedNotice.noticeEnabled);
    setNoticePasswordHash(loadedNotice.noticePasswordHash);
    setNoticePasswordDraft("");
    setNoticeEditing(false);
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
      setCards([]);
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
        cards: [],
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
      setCards([]);
      establishDraftBaseline({
        projectId: notebookId,
        kind: nextKind,
        title: nextTitle,
        pages: [""],
        pageIndex: 0,
        items: [],
        cards: [],
        grid: nextGrid,
        input: "",
        savedAt: Date.now(),
        editStartedAt: Date.now(),
      });
      return;
    }
    if (nextKind === "flashcard") {
      const nextCards = parseFlashcards(notebook.cards);
      setCards(nextCards);
      setItems([]);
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
        items: [],
        cards: nextCards,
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
    setCards([]);
    const nextGrid = emptyGrid();
    setGrid(nextGrid);
    establishDraftBaseline({
      projectId: notebookId,
      kind: nextKind,
      title: nextTitle,
      pages: loadedPages.length > 0 ? loadedPages : [""],
      pageIndex: 0,
      items: [],
      cards: [],
      grid: nextGrid,
      input: loadedPages[0] || "",
      notice: loadedNotice.notice,
      noticeEnabled: loadedNotice.noticeEnabled,
      noticePasswordHash: loadedNotice.noticePasswordHash,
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
      cards: draft.cards,
      grid: draft.grid,
      context: draft.input,
      notice: draft.notice,
      noticeEnabled: draft.noticeEnabled,
      noticePasswordHash: draft.noticePasswordHash,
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
    cards,
    grid,
    input,
    notice,
    noticeEnabled,
    noticePasswordHash,
    noticePasswordPending: noticePasswordDraft.length > 0,
    savedAt: Date.now(),
    editStartedAt: editStartedAtRef.current ?? Date.now(),
  });

  const establishDraftBaseline = (draft: NotesDraft, resetProgress = false) => {
    draftBaselineRef.current = notesDraftSignature(draft);
    editStartedAtRef.current = null;
    progressTickRef.current = null;
    savedBytesRef.current = notesDraftContentBytes(draft);
    lastByteSampleRef.current = savedBytesRef.current;
    if (resetProgress) {
      accumulatedEditMsRef.current = 0;
      accumulatedBytesRef.current = 0;
      if (user) clearUnsavedProgress(user.uid, draft.projectId);
    }
  };

  const persistEligibleDraft = () => {
    if (!user || readonly || accessDenied) return;
    const draft = snapshotDraft();
    if (
      draftBaselineRef.current === null ||
      notesDraftSignature(draft) === draftBaselineRef.current
    ) {
      return;
    }
    if (progressTickRef.current !== null && document.visibilityState !== "hidden") {
      accumulatedEditMsRef.current += Date.now() - progressTickRef.current;
      progressTickRef.current = Date.now();
    }
    const editMs = accumulatedEditMsRef.current;
    const bytes = Math.max(notesDraftContentBytes(draft), accumulatedBytesRef.current);
    writeUnsavedProgress(user.uid, draft.projectId, { editMs, bytes: accumulatedBytesRef.current });
    if (bytes <= NOTES_DRAFT_MIN_CONTENT_BYTES || editMs <= NOTES_DRAFT_MIN_EDIT_DURATION_MS) return;
    const savedAt = Date.now();
    writeNotesDraft(user.uid, {
      ...draft,
      editStartedAt: savedAt - editMs,
      savedAt,
      accumulatedEditMs: editMs,
      accumulatedBytes: bytes,
    });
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

  const noticeSaveFields = (passwordHash: string) => {
    const includeNotice =
      noticeEnabled ||
      notice.trim().length > 0 ||
      passwordHash.length > 0 ||
      noticeWasOnServerRef.current;
    if (!includeNotice) return {};
    return canManageNoticePassword
      ? { notice, noticeEnabled, noticePasswordHash: passwordHash }
      : { notice, noticeEnabled };
  };

  const payloadForSave = (passwordHash = noticePasswordHash) => {
    const shared = { linkAccess, ...noticeSaveFields(passwordHash) };
    if (kind === "list") {
      return {
        kind,
        items,
        pages: [],
        cards: [],
        grid: [],
        context: serializeList(items),
        ...shared,
      };
    }
    if (kind === "spreadsheet") {
      return {
        kind,
        grid: serializeSpreadsheetGrid(grid),
        pages: [],
        items: [],
        cards: [],
        context: serializeGrid(grid),
        ...shared,
      };
    }
    if (kind === "flashcard") {
      return {
        kind,
        cards,
        pages: [],
        items: [],
        grid: [],
        context: cards.map((card) => `${card.front}\n---\n${card.back}`).join("\n\n"),
        ...shared,
      };
    }
    const nextPages = flushNotebookPages();
    return {
      kind: "notebook" as const,
      pages: nextPages,
      items: [],
      cards: [],
      grid: [],
      context: nextPages[0] || "",
      ...shared,
    };
  };

  const persistNoticeSecret = async (
    collectionName: "notebooks" | "localProblems",
    notebookId: string,
    plaintext: string,
    hash: string,
    copyFromId?: string | null,
  ) => {
    if (!canManageNoticePassword) return;
    const secretRef = doc(db, collectionName, notebookId, "noticeLock", "password");
    if (plaintext) {
      await setDoc(secretRef, { password: plaintext });
      return;
    }
    if (!hash) {
      await deleteDoc(secretRef);
      return;
    }
    if (!copyFromId || copyFromId === notebookId) return;
    const existing = await getDoc(doc(db, collectionName, copyFromId, "noticeLock", "password"));
    const value = existing.data()?.password;
    if (typeof value === "string" && value) await setDoc(secretRef, { password: value });
  };

  const resolvedNoticeHash = async () => {
    if (!canManageNoticePassword || !noticePasswordDraft) return noticePasswordHash;
    const nextHash = await digestPassword(noticePasswordDraft);
    setNoticePasswordHash(nextHash);
    setNoticePasswordDraft("");
    return nextHash;
  };

  localExtraRef.current = async () => noticeSaveFields(await resolvedNoticeHash());
  localSavedRef.current = async (id) => {
    const passwordHash = await resolvedNoticeHash();
    await persistNoticeSecret("localProblems", id, noticePasswordDraft, passwordHash);
    const enabled = noticeEnabled || notice.trim().length > 0 || passwordHash.length > 0;
    return `${notice}\0${enabled}\0${passwordHash}\0`;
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
    if (
      kind === "notebook" &&
      !flushNotebookPages().some((page) => page.trim()) &&
      !notice.trim() &&
      !noticePasswordHash &&
      !noticePasswordDraft
    ) {
      setError("Note content cannot be empty.");
      return false;
    }

    try {
      setSaving(true);
      const passwordHash = await resolvedNoticeHash();
      const payload = payloadForSave(passwordHash);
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
        await persistNoticeSecret("notebooks", currentProjectId, noticePasswordDraft, passwordHash);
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
        await persistNoticeSecret("notebooks", newNotebookRef.id, noticePasswordDraft, passwordHash);
      }
      establishDraftBaseline(
        { ...snapshotDraft(), noticePasswordHash: passwordHash, noticePasswordPending: false },
        true,
      );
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
    if (
      kind === "notebook" &&
      !flushNotebookPages().some((page) => page.trim()) &&
      !notice.trim() &&
      !noticePasswordHash &&
      !noticePasswordDraft
    ) {
      setError("Note content cannot be empty.");
      return false;
    }

    try {
      setSaving(true);
      const passwordHash = await resolvedNoticeHash();
      const payload = payloadForSave(passwordHash);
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
      setCanManageNoticePassword(true);
      setReadonly(false);
      writeLastEditorWork(user.uid, notebookEditorPath(newNotebookRef.id, null, pageIndex));
      navigate(`/notes/${newNotebookRef.id}`);
      await persistNoticeSecret(
        "notebooks",
        newNotebookRef.id,
        noticePasswordDraft,
        passwordHash,
        currentProjectId,
      );
      establishDraftBaseline(
        { ...snapshotDraft(), noticePasswordHash: passwordHash, noticePasswordPending: false },
        true,
      );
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
    cards: parseFlashcards(notebook.cards),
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
                cards,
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

  const portfolioEntries: PortfolioEntry[] = [
    ...notebooks
      .filter((notebook) => user && notebookOwnerId(notebook) === user.uid)
      .map((notebook) => ({
        id: notebook.id,
        title: notebook.title || "(Untitled)",
        kind: "notebook" as const,
        itemKind: asPortfolioKind(notebook.kind),
      })),
    ...localProblems.map((problem) => ({
      id: problem.id,
      title: problem.title,
      kind: "localProblem" as const,
      itemKind: "localProblem" as const,
    })),
  ];
  const handleExport = async () => {
    const project: ProjectExportData = isLocalProblemMode
      ? {
          title: localProblemEditor.title,
          kind: "localProblem",
          context: localProblemEditor.pages.join("\n\n---\n\n"),
          pages: localProblemEditor.pages,
        }
      : {
          title,
          kind,
          context: kind === "notebook" ? input : "",
          pages: kind === "notebook" ? flushNotebookPages() : [],
          items,
          grid,
          cards,
        };
    try {
      await exportProject(project, exportFormats[project.kind]);
    } catch (exportError) {
      console.error("Could not export project:", exportError);
      alert(
        exportError instanceof Error
          ? exportError.message
          : t("notes.exportError")
      );
    }
  };
  const downloadPortfolio = async () => {
    const formats = exportFormats;
    const files: Array<{ name: string; data: Uint8Array }> = [];
    for (const entry of portfolioEntries) {
      if (entry.kind === "notebook") {
        const notebook = notebooks.find((item) => item.id === entry.id);
        if (!notebook) continue;
        const projectKind = notebook.kind === "list" || notebook.kind === "spreadsheet" || notebook.kind === "flashcard"
          ? notebook.kind
          : "notebook";
        const file = await projectFile({
          title: notebook.title || entry.title,
          kind: projectKind,
          context: notebook.context,
          pages: notebook.pages,
          items: notebook.items,
          grid: parseSpreadsheetGrid(notebook.grid),
          cards: parseFlashcards(notebook.cards),
        }, formats[projectKind]);
        files.push({ name: file.name, data: file.data });
        continue;
      }
      const snapshot = await getDoc(doc(db, "localProblems", entry.id));
      const data = snapshot.data() || {};
      const pages = Array.isArray(data.pages)
        ? data.pages.filter((page): page is string => typeof page === "string")
        : [];
      const file = await projectFile({
        title: typeof data.title === "string" && data.title.trim() ? data.title : entry.title,
        kind: "localProblem",
        context: typeof data.context === "string" ? data.context : pages.join("\n\n---\n\n"),
        pages,
      }, formats.localProblem);
      files.push({ name: file.name, data: file.data });
    }
    if (files.length === 0) return;
    zipFiles(files, "gadtac-portfolio.zip");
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
            color: undefined,
            entries: entriesInFolder(""),
          },
        ]
      : portfolioFolderFilter === "unfiled"
        ? [{ id: "", name: t("portfolio.unfiled"), color: undefined, entries: entriesInFolder("") }]
        : portfolioOrganization.folders
            .filter((folder) => folder.id === portfolioFolderFilter)
            .map((folder) => ({ ...folder, entries: entriesInFolder(folder.id) }));

  const portfolioEntryColor = (entry: PortfolioEntry) => {
    const folderId =
      portfolioOrganization.assignments[portfolioWorkKey(entry.kind, entry.id)] || "";
    const folder = portfolioOrganization.folders.find((item) => item.id === folderId);
    return folder?.color || PORTFOLIO_COLORS[entry.itemKind];
  };

  const renderPortfolioEntry = (entry: PortfolioEntry) => {
    const folderId =
      portfolioOrganization.assignments[portfolioWorkKey(entry.kind, entry.id)] || "";
    const accent = portfolioEntryColor(entry);
    return (
      <PortfolioWorkRow
        key={`${entry.kind}-${entry.id}`}
        $accent={accent}
      >
        <ProjectTitleClickable
          onClick={async () => {
            if (entry.kind === "localProblem") {
              void openLocalProblem(entry.id);
              return;
            }
            if (!(await requestLeave())) return;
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
          <KindBadge $color={accent}>
            {entry.kind === "notebook"
              ? t(kindLabelKey(asPortfolioKind(notebooks.find((item) => item.id === entry.id)?.kind)))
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

  const collabDocumentId = isLocalProblemMode ? localProblemEditor.projectId : currentProjectId;
  const collabReadonly = isLocalProblemMode ? localProblemEditor.readonly : readonly;
  const collabPages = isLocalProblemMode
    ? localProblemEditor.pages
    : kind === "notebook"
      ? flushNotebookPages()
      : pages;
  const collabSnapshot = useMemo<CollabSnapshot>(
    () => ({
      title: isLocalProblemMode ? localProblemEditor.title : title,
      kind: isLocalProblemMode ? "localProblem" : kind,
      pages: collabPages.length > 0 ? collabPages : [""],
      items: isLocalProblemMode ? [] : items,
      cards: isLocalProblemMode ? [] : cards,
      grid: isLocalProblemMode ? emptyGrid() : grid,
      notice,
    }),
    [
      cards,
      collabPages,
      grid,
      isLocalProblemMode,
      items,
      kind,
      localProblemEditor.pages,
      localProblemEditor.title,
      notice,
      title,
    ],
  );
  const collabPeers = useDocumentCollab({
    enabled: Boolean(user && collabDocumentId && !collabReadonly && !showList && !accessDenied),
    collectionName: isLocalProblemMode ? "localProblems" : "notebooks",
    documentId: collabDocumentId,
    uid: user?.uid ?? "",
    name: collabName,
    pageIndex: isLocalProblemMode ? localProblemEditor.pageIndex : pageIndex,
    snapshot: collabSnapshot,
    onRemote: (remote) => {
      if (isLocalProblemMode) {
        localProblemEditor.applyRemote(remote.title, remote.pages);
        setNotice(remote.notice);
        if (remote.notice.trim()) setNoticeEnabled(true);
        return;
      }
      setTitle(remote.title);
      setNotice(remote.notice);
      if (remote.notice.trim()) setNoticeEnabled(true);
      if (kind === "list") {
        setItems(remote.items);
        return;
      }
      if (kind === "spreadsheet") {
        setGrid(remote.grid.length > 0 ? remote.grid : emptyGrid());
        return;
      }
      if (kind === "flashcard") {
        setCards(remote.cards);
        return;
      }
      const nextPages = remote.pages.length > 0 ? remote.pages : [""];
      const nextIndex = Math.min(Math.max(0, pageIndex), nextPages.length - 1);
      setPages(nextPages);
      setPageIndex(nextIndex);
      setInput(nextPages[nextIndex] || "");
    },
  });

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

  const projectReadOnly = isLocalProblemMode ? localProblemEditor.readonly : readonly;
  const projectKindLabel = t(isLocalProblemMode ? "notes.kindLocalProblem" : kindLabelKey(kind));
  const exportKind: ExportableProjectKind = isLocalProblemMode
    ? "localProblem"
    : kind === "list" || kind === "spreadsheet" || kind === "flashcard"
      ? kind
      : "notebook";
  const projectSavedId = isLocalProblemMode ? localProblemEditor.projectId : currentProjectId;
  const projectTitle = isLocalProblemMode ? localProblemEditor.title : title;
  const projectSaving = isLocalProblemMode ? localProblemEditor.loading : saving;
  const toggleNotice = () => {
    setNoticeEditing((current) => {
      const next = !current;
      if (!next && !notice.trim() && !noticePasswordHash && !noticePasswordDraft) {
        setNoticeEnabled(false);
      } else {
        setNoticeEnabled(true);
      }
      return next;
    });
  };
  const noticeHeaderButton = !projectReadOnly ? (
    <PageButton type="button" onClick={toggleNotice}>
      {t(noticeEditing ? "notes.closeNotice" : "notes.addNotice")}
    </PageButton>
  ) : null;
  const editingNotice = noticeEditing && !projectReadOnly;
  const noticeResource = isLocalProblemMode
    ? localProblemEditor.projectId
      ? { collection: "localProblems" as const, id: localProblemEditor.projectId }
      : null
    : currentProjectId
      ? { collection: "notebooks" as const, id: currentProjectId }
      : null;
  const managedProject = isLocalProblemMode
    ? localProblemEditor.canShare && localProblemEditor.projectId
      ? {
          id: localProblemEditor.projectId,
          title: localProblemEditor.title,
          viewPath: `/view-local-problem/${encodeURIComponent(localProblemEditor.projectId)}`,
        }
      : null
    : currentProjectId && isOwner
      ? {
          id: currentProjectId,
          title,
          viewPath: `/notes/${encodeURIComponent(currentProjectId)}`,
        }
      : null;

  return (
    <>
      <SideMenu />
      <GadtacTextEditor
        key={
          isLocalProblemMode
            ? `localProblem:${localProblemId || "new"}:${localProblemEditor.pageIndex}`
            : `notebook:${currentProjectId || "new"}:${kind}:${pageIndex}`
        }
        ref={editorRef}
        user={user}
        accent={isLocalProblemMode ? PORTFOLIO_COLORS.localProblem : PORTFOLIO_COLORS[kind]}
        status={
          projectSavedId
            ? t(projectReadOnly ? "notes.viewing" : "notes.editing", {
                kind: projectKindLabel,
                title: projectTitle.trim() || projectSavedId,
              })
            : isLocalProblemMode && localProblemEditor.loading
              ? t("localProblem.loading")
              : t("notes.newUnsaved", { kind: projectKindLabel })
        }
        statusAction={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", flexShrink: 0, justifyContent: "flex-end" }}>
            <CollabPresence peers={collabPeers} />
            {user && showList ? (
              <MarkButton type="button" aria-label="Hide my portfolio" onClick={() => setShowList(false)}>
                ×
              </MarkButton>
            ) : user ? (
              <Button
                style={{ padding: "4px 10px", fontSize: "13px" }}
                onClick={() => setShowList(true)}
              >
                View my portfolio
              </Button>
            ) : null}
            {managedProject ? (
              <Button
                style={{ padding: "4px 10px", fontSize: "13px" }}
                onClick={() => {
                  setShareDialogOpen(true);
                  if (noticeResource) void loadEditors(noticeResource.collection, noticeResource.id);
                }}
              >
                {t("notes.manageEditors")}
              </Button>
            ) : null}
            {!projectReadOnly ? (
              <>
                <Button
                  style={{
                    padding: "4px 10px",
                    fontSize: "13px",
                    backgroundColor: PORTFOLIO_COLORS.notebook,
                  }}
                  onClick={() => requestNewNote("notebook")}
                >
                  {t("notes.createNotebook")}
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
                    aria-label={t("notes.moreCreate")}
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
                        {t("notes.createList")}
                      </MoreItem>
                      <MoreItem
                        type="button"
                        $color={PORTFOLIO_COLORS.spreadsheet}
                        onClick={() => requestNewNote("spreadsheet")}
                      >
                        {t("notes.createSpreadsheet")}
                      </MoreItem>
                      <MoreItem
                        type="button"
                        $color={PORTFOLIO_COLORS.flashcard}
                        onClick={() => requestNewNote("flashcard")}
                      >
                        {t("notes.createFlashcard")}
                      </MoreItem>
                      <MoreItem
                        type="button"
                        $color={PORTFOLIO_COLORS.localProblem}
                        onClick={() => openLocalProblem("new")}
                      >
                        {t("notes.createLocalProblem")}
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
            : t("notes.titlePlaceholder", { kind: t(kindLabelKey(kind)) })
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
          <>
            {(isLocalProblemMode || kind === "notebook" || noticeHeaderButton) ? (
              <NotebookPageBar
                showPages={isLocalProblemMode || kind === "notebook"}
                pageIndex={isLocalProblemMode ? localProblemEditor.pageIndex : pageIndex}
                pageCount={isLocalProblemMode ? localProblemEditor.pageCount : pages.length}
                readOnly={projectReadOnly}
                onPrev={() =>
                  isLocalProblemMode
                    ? localProblemEditor.goToPage(localProblemEditor.pageIndex - 1)
                    : goToPage(pageIndex - 1)
                }
                onNext={() =>
                  isLocalProblemMode
                    ? localProblemEditor.goToPage(localProblemEditor.pageIndex + 1)
                    : goToPage(pageIndex + 1)
                }
                onGoToPage={isLocalProblemMode ? localProblemEditor.goToPage : goToPage}
                onSetPageCount={(count) =>
                  isLocalProblemMode
                    ? localProblemEditor.setPageCount(count)
                    : void setNotebookPageCount(count)
                }
                pageLabel={
                  editingNotice && (isLocalProblemMode || kind === "notebook")
                    ? t("notes.noticePage")
                    : undefined
                }
                onAdd={() => {
                  if (isLocalProblemMode) {
                    localProblemEditor.addPage();
                    return;
                  }
                  const next = flushNotebookPages();
                  next.splice(pageIndex + 1, 0, "");
                  setPages(next);
                  setPageIndex(pageIndex + 1);
                  setInput("");
                }}
                onDelete={() => {
                  if (isLocalProblemMode) localProblemEditor.deletePage();
                  else void deleteCurrentPage();
                }}
                trailing={noticeHeaderButton}
              />
            ) : null}
            {isLocalProblemMode ? localProblemEditor.header : null}
            {editingNotice && !isLocalProblemMode && kind !== "notebook" ? (
              <div style={{ color: "#dbeafe", fontWeight: 800 }}>{t("notes.noticePage")}</div>
            ) : null}
          </>
        }
        editorBody={
          editingNotice || isLocalProblemMode ? undefined : kind === "flashcard" ? (
            <FlashcardEditor cards={cards} readOnly={readonly} onChange={setCards} />
          ) : kind === "list" ? (
            <ListEditor items={items} readOnly={readonly} onChange={setItems} />
          ) : kind === "spreadsheet" ? (
            <SpreadsheetEditor grid={grid} readOnly={readonly} onChange={setGrid} />
          ) : undefined
        }
        writePane={
          editingNotice ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 10,
                height: "100%",
                minHeight: 0,
                padding: 12,
                boxSizing: "border-box",
                borderRadius: 8,
                border: "1px solid #60a5fa",
                background: "#163a66",
              }}
            >
              <label style={{ color: "#dbeafe", fontWeight: 800 }} htmlFor="notebook-notice">
                {t("notes.notice")}
              </label>
              <p style={{ margin: 0, color: "#dbeafe", fontSize: 13, lineHeight: 1.45 }}>
                {t("notes.noticeLead")}
              </p>
              <textarea
                id="notebook-notice"
                value={notice}
                readOnly={projectReadOnly}
                onChange={(event) => {
                  setNotice(event.target.value);
                  setNoticeEnabled(true);
                  setError(null);
                }}
                placeholder={t("notes.notice")}
                style={{
                  flex: 1,
                  minHeight: 0,
                  width: "100%",
                  resize: "none",
                  border: "1px solid #93c5fd",
                  borderRadius: 8,
                  padding: 12,
                  background: "#0f2744",
                  color: "#f8fafc",
                  font: "inherit",
                  lineHeight: 2.15,
                  boxSizing: "border-box",
                }}
              />
              {canManageNoticePassword ? (
                <>
                  <label style={{ color: "#dbeafe", fontWeight: 800 }} htmlFor="notebook-notice-password">
                    {t("notes.password")}
                  </label>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input
                      id="notebook-notice-password"
                      type={passwordVisible ? "text" : "password"}
                      value={noticePasswordDraft || (passwordVisible ? revealedPassword : "")}
                      readOnly={projectReadOnly}
                      placeholder={noticePasswordHash ? t("notes.passwordKeep") : t("notes.password")}
                      onChange={(event) => {
                        setNoticePasswordDraft(event.target.value);
                        setRevealedPassword("");
                        setNoticeEnabled(true);
                      }}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        border: "1px solid #93c5fd",
                        borderRadius: 8,
                        padding: "10px 12px",
                        background: "#0f2744",
                        color: "#f8fafc",
                        boxSizing: "border-box",
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void (async () => {
                          if (passwordVisible) {
                            setPasswordVisible(false);
                            return;
                          }
                          if (!noticePasswordDraft && noticeResource && noticePasswordHash) {
                            try {
                              const secret = await getDoc(
                                doc(db, noticeResource.collection, noticeResource.id, "noticeLock", "password"),
                              );
                              const value = secret.data()?.password;
                              setRevealedPassword(typeof value === "string" ? value : "");
                            } catch (viewError) {
                              setError(viewError instanceof Error ? viewError.message : String(viewError));
                              return;
                            }
                          }
                          setPasswordVisible(true);
                        })();
                      }}
                      style={{
                        flex: "none",
                        border: "1px solid #93c5fd",
                        borderRadius: 8,
                        padding: "10px 12px",
                        background: "#1d4ed8",
                        color: "#fff",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {t(passwordVisible ? "notes.hidePassword" : "notes.viewPassword")}
                    </button>
                    <button
                      type="button"
                      disabled={!noticePasswordHash && !noticePasswordDraft && !revealedPassword}
                      onClick={() => {
                        setNoticePasswordDraft("");
                        setNoticePasswordHash("");
                        setRevealedPassword("");
                        setPasswordVisible(false);
                        setNoticeEnabled(true);
                      }}
                      style={{
                        flex: "none",
                        border: "1px solid #93c5fd",
                        borderRadius: 8,
                        padding: "10px 12px",
                        background: "#1e3a5f",
                        color: "#fff",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {t("notes.removePassword")}
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          ) : undefined
        }
        previewValue={editingNotice ? notice : undefined}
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
            ? async () => {
                if (!(await requestLeave())) return;
                localProblemEditor.onNew();
                void openLocalProblem("new", null, true);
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
          noticeGate ? (
            <>
              <strong style={{ color: "#fff", fontSize: 18 }}>{t("notes.noticeWelcome")}</strong>
              <div style={{ flex: 1, minHeight: 0, overflow: "auto", color: "#e8edf2" }}>
                {notice.trim() ? <GadtacMarkdown>{notice}</GadtacMarkdown> : null}
              </div>
              <label htmlFor="notice-gate-password" style={{ color: "#dbeafe", fontWeight: 800 }}>
                {t("notes.password")}
              </label>
              <input
                id="notice-gate-password"
                type="password"
                value={noticeGatePassword}
                onChange={(event) => {
                  setNoticeGatePassword(event.target.value);
                  setNoticeGateError("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void (async () => {
                      if (noticePasswordHash) {
                        const digest = await digestPassword(noticeGatePassword);
                        if (digest !== noticePasswordHash) {
                          setNoticeGateError(t("notes.wrongPassword"));
                          return;
                        }
                      }
                      if (noticeResource) {
                        window.localStorage.setItem(
                          noticeGateKey(noticeResource.id, noticePasswordHash),
                          "1"
                        );
                      }
                      setNoticeGate(false);
                    })();
                  }
                }}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  border: "1px solid #60a5fa",
                  borderRadius: 8,
                  padding: "10px 12px",
                  background: "#163a66",
                  color: "#f8fafc",
                }}
              />
              {noticeGateError ? <ErrorMessage role="alert">{noticeGateError}</ErrorMessage> : null}
              <Button
                type="button"
                onClick={() => {
                  void (async () => {
                    if (noticePasswordHash) {
                      const digest = await digestPassword(noticeGatePassword);
                      if (digest !== noticePasswordHash) {
                        setNoticeGateError(t("notes.wrongPassword"));
                        return;
                      }
                    }
                    if (noticeResource) {
                      window.localStorage.setItem(
                        noticeGateKey(noticeResource.id, noticePasswordHash),
                        "1"
                      );
                    }
                    setNoticeGate(false);
                  })();
                }}
              >
                {t("notes.noticeContinue")}
              </Button>
            </>
          ) : showList ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, position: "relative" }}>
                <strong style={{ color: "#fff", fontSize: 18 }}>My portfolio</strong>
                <div style={{ display: "flex", gap: 8, position: "relative" }}>
                  <Button type="button" onClick={() => void downloadPortfolio()}>
                    {t("notes.exportBulk")}
                  </Button>
                  <OutlineButton type="button" onClick={() => setFormatMenu((open) => !open)}>
                    {t("notes.exportFormats")}
                  </OutlineButton>
                  <MarkButton type="button" aria-label="Hide my portfolio" onClick={() => setShowList(false)}>
                    ×
                  </MarkButton>
                  {formatMenu ? <ExportFormatPopover onClose={() => setFormatMenu(false)} /> : null}
                </div>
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
                  <ProjectListItem>{t("portfolio.empty")}</ProjectListItem>
                ) : portfolioOrganizationReady ? (
                  portfolioFolderGroups.flatMap((group) => [
                    <PortfolioFolderHeading
                      key={`folder-${group.id || "unfiled"}`}
                      $accent={group.color}
                    >
                      <span>{`📁 ${group.name} (${group.entries.length})`}</span>
                      {group.id ? (
                        <>
                          <FolderColorInput
                            type="color"
                            value={group.color || "#1d9bf0"}
                            aria-label={t("portfolio.folderColor")}
                            title={t("portfolio.folderColor")}
                            disabled={portfolioOrganizationSaving}
                            onChange={(event) => {
                              void setPortfolioFolderColor(group.id, event.target.value);
                            }}
                          />
                          {group.color ? (
                            <Button
                              type="button"
                              disabled={portfolioOrganizationSaving}
                              onClick={() => void setPortfolioFolderColor(group.id, "")}
                            >
                              {t("portfolio.clearFolderColor")}
                            </Button>
                          ) : null}
                        </>
                      ) : null}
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
                    <ProjectListItem>{t("portfolio.empty")}</ProjectListItem>
                  )}
                {portfolioOrganizationReady && (
                  <PortfolioFolderHeading>
                    {`📁 ${t("portfolio.sharedWithMe")} (${sharedProjects.length})`}
                  </PortfolioFolderHeading>
                )}
                {portfolioOrganizationReady && sharedProjects.length === 0 ? (
                  <ProjectListItem>{t("portfolio.sharedEmpty")}</ProjectListItem>
                ) : (
                  sharedProjects.map((project) => (
                    <PortfolioWorkRow
                      key={`${project.collection}-${project.id}`}
                      $accent={PORTFOLIO_COLORS[project.kind]}
                    >
                      <ProjectTitleClickable
                        onClick={async () => {
                          if (!(await requestLeave())) return;
                          setShowList(false);
                          if (project.collection === "localProblems") {
                            void openLocalProblem(project.id, null, true);
                            return;
                          }
                          navigate(`/notes/${project.id}`);
                        }}
                      >
                        <KindBadge $color={PORTFOLIO_COLORS[project.kind]}>
                          {project.kind === "localProblem"
                            ? t("title.localProblem")
                            : t(kindLabelKey(project.kind))}
                        </KindBadge>
                        {project.title}
                        <SharedBadge>{t("attach.sharedBadge")}</SharedBadge>
                      </ProjectTitleClickable>
                    </PortfolioWorkRow>
                  ))
                )}
              </ProjectList>
            </>
          ) : null
        }
        insertBar={
          user &&
          (isLocalProblemMode || kind === "notebook") &&
          (isLocalProblemMode ? !localProblemEditor.readonly : !readonly) ? (
            <AttachProjectWidget
              user={user}
              currentProjectId={
                isLocalProblemMode ? localProblemEditor.projectId : currentProjectId
              }
              onAttach={(markdown) => editorRef.current?.insertTextAtCursor(markdown)}
            />
          ) : null
        }
        toolbar={
          <>
            <PortfolioControls>
              <FormatLabel>{t("notes.exportFormats")}</FormatLabel>
              <PortfolioSelect
                aria-label={t("notes.exportFormats")}
                value={exportFormats[exportKind]}
                onChange={(event) => {
                  const next = {
                    ...exportFormats,
                    [exportKind]: event.target.value as ProjectExportFormat,
                  };
                  setExportFormats(next);
                  writeExportFormats(next);
                }}
              >
                {EXPORT_FORMATS[exportKind].map((format) => (
                  <option key={format} value={format}>
                    {t(EXPORT_FORMAT_LABEL[format])}
                  </option>
                ))}
              </PortfolioSelect>
              <Button type="button" onClick={() => void handleExport()}>
                {t("notes.export")}
              </Button>
            </PortfolioControls>
            {user && !projectReadOnly ? (
              <Button
                onClick={async () => {
                  const success = isLocalProblemMode
                    ? await localProblemEditor.onSave()
                    : await handleSave();
                  if (success) {
                    alert(
                      t(
                        isLocalProblemMode
                          ? PORTFOLIO_SAVE_MESSAGE_KEYS.localProblem.success
                          : PORTFOLIO_SAVE_MESSAGE_KEYS[kind].success,
                      ),
                    );
                  }
                }}
                disabled={projectSaving}
              >
                {projectSaving
                  ? t("editor.saving")
                  : projectSavedId
                    ? t("notes.updateKind", { kind: projectKindLabel })
                    : t("notes.saveKind", { kind: projectKindLabel })}
              </Button>
            ) : null}
            {managedProject ? (
              <Button type="button" onClick={() => setCopyLinkOpen(true)}>
                {t("notes.copyLink")}
              </Button>
            ) : null}
            {managedProject ? (
              <Button
                danger
                onClick={() => {
                  if (isLocalProblemMode) localProblemEditor.onDelete?.();
                  else void deleteNotebookById(managedProject.id);
                }}
              >
                {t("notes.deleteKind", { kind: projectKindLabel })}
              </Button>
            ) : null}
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
      {leaveOpen && (
        <CopyLinkBackdrop
          onMouseDown={() => {
            if (!leaveSaving) void chooseLeave("cancel");
          }}
        >
          <CopyLinkDialog
            role="dialog"
            aria-labelledby="unsaved-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <CopyLinkTitle id="unsaved-title">{t("editor.unsaved")}</CopyLinkTitle>
            {(isLocalProblemMode ? localProblemEditor.error : error) ? (
              <ErrorMessage>{isLocalProblemMode ? localProblemEditor.error : error}</ErrorMessage>
            ) : null}
            <Button type="button" disabled={leaveSaving} onClick={() => void chooseLeave("save")}>
              {t("editor.save")}
            </Button>
            <Button type="button" disabled={leaveSaving} onClick={() => void chooseLeave("discard")}>
              {t("editor.discard")}
            </Button>
            <Button type="button" disabled={leaveSaving} onClick={() => void chooseLeave("cancel")}>
              {t("editor.cancel")}
            </Button>
          </CopyLinkDialog>
        </CopyLinkBackdrop>
      )}
      {copyLinkOpen && managedProject && noticeResource && (
        <CopyLinkBackdrop onMouseDown={() => setCopyLinkOpen(false)}>
          <CopyLinkDialog
            role="dialog"
            aria-labelledby="copy-link-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <CopyLinkTitle id="copy-link-title">{t("notes.whichLink")}</CopyLinkTitle>
            <Button
              type="button"
              onClick={async () => {
                const link = `${window.location.origin}${managedProject.viewPath}`;
                try {
                  if (!linkAccess) {
                    await updateDoc(doc(db, noticeResource.collection, managedProject.id), {
                      linkAccess: true,
                    });
                    setLinkAccess(true);
                  }
                  await copyText(link);
                  setCopyLinkOpen(false);
                  alert(t("notes.copiedViewLink"));
                } catch {
                  alert(t("notes.copyFailed"));
                }
              }}
            >
              {t("notes.viewLink")}
            </Button>
            <Button
              type="button"
              onClick={async () => {
                try {
                  const token = await getOrCreateEditToken(noticeResource.collection, managedProject.id);
                  const link =
                    noticeResource.collection === "localProblems"
                      ? `${window.location.origin}/notes?localProblem=${encodeURIComponent(managedProject.id)}&edit=${token}`
                      : `${window.location.origin}/notes/${managedProject.id}?edit=${token}`;
                  await copyText(link);
                  setCopyLinkOpen(false);
                  alert(t("notes.copiedEditLink"));
                } catch (copyError) {
                  alert(copyError instanceof Error ? copyError.message : t("notes.copyFailed"));
                }
              }}
            >
              {t("notes.editLink")}
            </Button>
            <Button type="button" onClick={() => setCopyLinkOpen(false)}>
              {t("editor.cancel")}
            </Button>
          </CopyLinkDialog>
        </CopyLinkBackdrop>
      )}
      {shareDialogOpen && managedProject && noticeResource && (
        <ResourceShareDialog
          collectionName={noticeResource.collection}
          resourceId={managedProject.id}
          resourceTitle={managedProject.title}
          resourcePath={managedProject.viewPath}
          sharedWith={sharedReaders}
          linkAccess={linkAccess}
          editors={editors}
          editLinkAccess={editLinkAccess}
          editorsCanManageNoticePassword={editorsCanManageNoticePassword}
          blockedViewers={blockedViewers}
          blockedEditors={blockedEditors}
          onEditorsChange={setEditors}
          onEditLinkAccessChange={setEditLinkAccess}
          onEditorsCanManageNoticePasswordChange={setEditorsCanManageNoticePassword}
          onBlockedViewersChange={setBlockedViewers}
          onBlockedEditorsChange={setBlockedEditors}
          onSharedWithChange={setSharedReaders}
          onLinkAccessChange={setLinkAccess}
          onClose={() => setShareDialogOpen(false)}
        />
      )}
    </>
  );
}
