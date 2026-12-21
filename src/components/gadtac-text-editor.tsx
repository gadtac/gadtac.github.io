import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import styled from "styled-components";
import ReactMarkdown from "./gadtac-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import "katex/dist/katex.min.css";
import MarkdownToolbar, {
  preparePreviewMarkdown,
  type MarkdownPatcher,
} from "./markdown-toolbar";
import {
  collection,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { User } from "firebase/auth";
import { db } from "../firebase";
import { ensureUserDocumentAtUid, getUserDocument, userDocumentRef } from "../user-document";
import FindReplaceWidget from "./find-replace-widget.tsx";
import EditorSettingsModal, {
  CHORD_GAP_MS,
  EditorSetting,
  MAX_PAIR_SLOTS,
  MODIFIER_PAIRS,
  PEARL_COLORS,
  getDefaultEditorSetting,
  getKeyToken,
  insertPearlMarker,
  isAllowedKey,
  isModifierOnlyCombo,
  listPearlHits,
  mergeEditorSetting,
  migratePearlMarkers,
  nextPearlId,
  pearlSnippet,
  removePearlRange,
  splitKeybinds,
  stripPearlMarkers,
} from "./editor-settings-modal";
import PearlMenuModal from "./pearl-menu-modal";
import { useStableMathPreview } from "./use-stable-math-preview";
import {
  autoPairEdit,
  readAutoPairEnabled,
  writeAutoPairEnabled,
} from "../game/editor-autopair";
import {
  matchEditorShortcut,
  readEditorShortcuts,
} from "../game/editor-shortcuts";

const previewSanitizeSchema = {
  ...defaultSchema,
  tagNames: Array.from(new Set([...(defaultSchema.tagNames ?? []), "u", "hr", "br", "sub", "sup"])),
  attributes: {
    ...defaultSchema.attributes,
    code: [
      ...(defaultSchema.attributes?.code ?? []),
      ["dataFilename", /^[^\r\n\\/:*?"<>|]{1,80}$/],
    ],
  },
};

export const EditorPage = styled.div`
  display: flex;
  flex-direction: column;
  width: 90vw;
  max-width: 1500px;
  height: calc(100vh - 80px);
  min-height: 760px;
  margin: 68px auto 12px;
  background-color: #121212;
  border-radius: 10px;
  position: relative;
  padding: 10px;
  box-sizing: border-box;
  gap: 10px;
  overflow: hidden;

  html[data-widget-view="true"] & {
    width: 100%;
    max-width: none;
    height: 100dvh;
    min-height: 0;
    margin: 0;
    padding: 8px;
    border-radius: 0;
  }

  @media (max-width: 700px) {
    width: calc(100% - 20px);
    height: calc(100dvh - 84px);
    min-height: 0;
    margin: 72px 10px 12px;

    html[data-widget-view="true"] & {
      width: 100%;
      height: 100dvh;
      margin: 0;
      padding: 8px;
    }
  }
`;

const EditorBody = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: 10px;
  overflow: hidden;
`;

export const ActiveBar = styled.div<{ $accent?: string }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
  min-width: 0;
  overflow: visible;
  background-color: #1e1e1e;
  padding: 8px 16px;
  border-radius: 8px;
  color: ${({ $accent }) => $accent || "#1d9bf0"};
  font-weight: bold;
  font-size: 15px;
  border: 1px solid ${({ $accent }) => $accent || "#1d9bf0"};
  gap: 12px;

  > div:first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

export const ActiveBadge = styled.span`
  color: #ffffff;
  font-weight: normal;
  margin-left: 8px;
`;

export const TitleInput = styled.input`
  width: 100%;
  flex-shrink: 0;
  padding: 12px 16px;
  font-size: 18px;
  border: none;
  border-radius: 8px;
  background-color: #1e1e1e;
  color: white;
  font-family: var(--gadtac-reading-font, "Courier New", Courier, monospace);
  outline: none;
  box-sizing: border-box;
`;

export const ButtonRow = styled.div`
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  flex-shrink: 0;
`;

export const Button = styled.button<{ danger?: boolean; warning?: boolean }>`
  padding: 10px 20px;
  background-color: ${(props) =>
    props.danger ? "#e53935" : props.warning ? "#f57c00" : "var(--gadtac-accent, #1d9bf0)"};
  color: white;
  font-weight: bold;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-size: 16px;
  white-space: nowrap;

  &:hover {
    background-color: ${(props) =>
      props.danger ? "#c62828" : props.warning ? "#e65100" : "var(--gadtac-accent, #1d9bf0)"};
    filter: ${(props) => (props.danger || props.warning ? "none" : "brightness(0.88)")};
  }

  &:disabled {
    background-color: #555;
    cursor: not-allowed;
  }
`;

export const ErrorMessage = styled.div`
  color: #ff6b6b;
  font-size: 14px;
  padding: 4px 0;
  word-break: break-word;
  flex-shrink: 0;
`;

export const ProjectList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
  background-color: #1e1e1e;
  border-radius: 8px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
`;

const EditorOverlay = styled.div`
  position: absolute;
  inset: 10px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: #161616;
  border: 1px solid #394a59;
  border-radius: 10px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);
  overflow: hidden;
`;

export const ProjectListItem = styled.li`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 15px;
  border-bottom: 1px solid #444;
  color: white;
  font-size: 18px;

  &:hover {
    background-color: #2a2a2a;
  }
`;

export const ProjectTitleClickable = styled.span`
  cursor: pointer;
  flex: 1;

  &:hover {
    text-decoration: underline;
  }
`;

export const DeleteIconButton = styled.button`
  background-color: transparent;
  color: #ff6b6b;
  border: 1px solid #ff6b6b;
  border-radius: 6px;
  padding: 4px 10px;
  cursor: pointer;
  font-size: 14px;
  font-weight: bold;

  &:hover {
    background-color: #ff6b6b;
    color: white;
  }
`;

const EDITOR_LINE_HEIGHT = 1.75;

const EditorDetails = styled.div`
  width: 90vw;
  max-width: 1500px;
  margin: 0 auto 24px;
  box-sizing: border-box;

  @media (max-width: 700px) {
    width: calc(100% - 20px);
    margin: 0 10px 24px;
  }
`;

const FormatRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  min-width: 0;

  > :first-child {
    flex: 1;
    min-width: 0;
  }
`;

const ContentWrapper = styled.div`
  display: flex;
  flex: 1;
  align-items: stretch;
  min-height: 0;
  gap: 20px;
  overflow: hidden;
  font-family: var(--gadtac-reading-font, "Courier New", Courier, monospace);

  @media (max-width: 700px) {
    flex-direction: column;
    gap: 10px;
  }
`;

const HighlightOverlay = styled.div<{ $compact?: boolean }>`
  position: absolute;
  inset: 0;
  padding: ${(props) => (props.$compact ? "12px 16px" : "20px")};
  padding-bottom: ${(props) =>
    props.$compact ? "12px" : "calc(20px + var(--gadtac-scroll-pad, 0px))"};
  font-size: ${(props) => (props.$compact ? "18px" : "16px")};
  font-family: var(--gadtac-reading-font, "Courier New", Courier, monospace);
  line-height: ${EDITOR_LINE_HEIGHT};
  letter-spacing: 0;
  white-space: pre-wrap;
  word-wrap: break-word;
  overflow-wrap: break-word;
  color: transparent;
  pointer-events: none;
  overflow: hidden;
  box-sizing: border-box;
  border-radius: ${(props) => (props.$compact ? "8px" : "10px")};
  z-index: 0;

  mark.search-match {
    background-color: #ffe066;
    color: transparent;
    border-radius: 2px;
  }

  mark.search-active {
    background-color: #ff922b;
    color: transparent;
    border-radius: 2px;
  }
`;

const PearlOverlay = styled(HighlightOverlay)`
  z-index: 2;

  .pearl-star {
    position: absolute;
    left: 0;
    top: 0;
    line-height: ${EDITOR_LINE_HEIGHT};
    font-weight: 400;
    animation: pearlGloom 2.4s ease-in-out infinite;
    pointer-events: none;
  }

  @keyframes pearlGloom {
    0%,
    100% {
      opacity: 0.62;
      text-shadow: 0 0 3px currentColor, 0 0 8px currentColor;
    }
    50% {
      opacity: 1;
      text-shadow: 0 0 6px currentColor, 0 0 14px currentColor, 0 0 22px currentColor;
    }
  }
`;

const ShortcutNotice = styled.div`
  flex-shrink: 0;
  padding: 10px 14px;
  border: 1px solid #2c5282;
  border-radius: 8px;
  background: #101820;
  color: #c5d4e3;
  font-size: 13px;
  line-height: 1.45;

  strong {
    color: #fff;
  }

  code {
    font-family: "Courier New", Courier, monospace;
    color: #7ec8ff;
  }
`;

const FieldBox = styled.textarea<{ $compact?: boolean }>`
  flex: 1;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: ${(props) => (props.$compact ? "12px 16px" : "20px")};
  padding-bottom: ${(props) =>
    props.$compact ? "12px" : "calc(20px + var(--gadtac-scroll-pad, 0px))"};
  font-size: ${(props) => (props.$compact ? "18px" : "16px")};
  border: none;
  outline: none;
  resize: none;
  overflow: auto;
  background-color: transparent;
  color: var(--gadtac-text, #ffffff);
  font-family: var(--gadtac-reading-font, "Courier New", Courier, monospace);
  line-height: ${EDITOR_LINE_HEIGHT};
  letter-spacing: 0;
  border-radius: ${(props) => (props.$compact ? "8px" : "10px")};
  box-sizing: border-box;
  position: relative;
  z-index: 1;
`;

const FieldWrapper = styled.div<{ $compact?: boolean }>`
  position: relative;
  ${(props) =>
    props.$compact
      ? `
    width: 100%;
    height: 70px;
    flex: none;
    flex-shrink: 0;
  `
      : `
    flex: 1;
    width: 0;
    min-height: 0;
    height: auto;
    display: flex;
    flex-direction: column;
  `}
  background: var(--editor-ink, #1e1e1e);
  border-radius: ${(props) => (props.$compact ? "8px" : "10px")};

  @media (max-width: 700px) {
    width: 100%;
  }
`;

const PreviewBox = styled.div`
  flex: 1;
  width: 0;
  min-height: 0;
  padding: 20px;
  padding-bottom: calc(20px + var(--gadtac-scroll-pad, 0px));
  overflow-y: auto;
  background: var(--chalkboard-background, rgb(0, 57, 32));
  color: var(--gadtac-text, #ffffff);
  font-size: 16px;
  line-height: 1.85;
  border-radius: 10px;
  box-sizing: border-box;

  @media (max-width: 700px) {
    width: 100%;
  }

  p { margin: 0 0 0.7em; line-height: 1.85; }
  h1, h2, h3, h4, h5, h6 {
    margin: 1em 0 0.45em;
    font-weight: 800;
    line-height: 1.3;
    color: var(--gadtac-text, #fff);
  }
  h1 { font-size: 2em; }
  h2 { font-size: 1.55em; }
  h3 { font-size: 1.28em; }
  h4 { font-size: 1.12em; }
  h5, h6 { font-size: 1em; }
  ul, ol {
    margin: 0.35em 0 0.8em;
    padding-left: 1.75em;
  }
  ul { list-style: disc outside; }
  ol { list-style: decimal outside; }
  ul ul, ol ul { list-style-type: circle; }
  li {
    display: list-item;
    margin: 0.15em 0;
  }
  li::marker { color: var(--gadtac-text, #fff); }
  code {
    background-color: #333;
    color: #ffd700;
    padding: 2px 4px;
    border-radius: 4px;
    font-family: monospace;
  }
  pre {
    background-color: #333;
    color: #ffd700;
    padding: 10px;
    border-radius: 5px;
    overflow-x: auto;
  }
  blockquote {
    margin: 10px 0;
    padding-left: 15px;
    border-left: 4px solid var(--gadtac-accent, #1d9bf0);
    color: var(--gadtac-muted, #aaa);
    font-style: italic;
  }
  em, i { font-style: italic; }
  strong, b { font-weight: bold; }
  u { text-decoration: underline; }
  del, s { text-decoration: line-through; }
  a { color: var(--gadtac-link, #7ec8ff); text-decoration: underline; }
  hr {
    display: block;
    border: none;
    border-top: 1px solid rgba(255, 255, 255, 0.38);
    margin: 1.1em 0;
    height: 0;
  }
  .md-table-wrap {
    max-width: 100%;
    overflow-x: auto;
    margin: 0.8em 0;
  }
  table {
    display: table;
    width: max-content;
    max-width: max-content;
    margin: 0;
    border-collapse: collapse;
  }
  thead { display: table-header-group; }
  tbody { display: table-row-group; }
  tr { display: table-row; }
  th, td {
    display: table-cell;
    border: 1px solid rgba(255, 255, 255, 0.28);
    padding: 6px 10px;
    text-align: left;
    font-size: inherit;
    line-height: 1.45;
  }
  th {
    font-weight: 700;
    background: rgba(0, 0, 0, 0.28);
  }
  tr:nth-child(even) td {
    background: rgba(255, 255, 255, 0.04);
  }
`;

function setScrollPastEndPad(el: HTMLElement | null, height: number) {
  if (!el) return;
  el.style.setProperty(
    "--gadtac-scroll-pad",
    `${Math.max(0, Math.round(height * 0.5))}px`
  );
}

function syncPreviewToEditor(
  textarea: HTMLTextAreaElement,
  preview: HTMLDivElement | null
) {
  if (!preview) return;
  const editorMax = textarea.scrollHeight - textarea.clientHeight;
  const previewMax = preview.scrollHeight - preview.clientHeight;
  if (previewMax <= 0 || editorMax <= 0) {
    preview.scrollTop = 0;
    return;
  }
  preview.scrollTop = (textarea.scrollTop / editorMax) * previewMax;
}

function scrollTextareaToOffset(textarea: HTMLTextAreaElement, offset: number) {
  const style = window.getComputedStyle(textarea);
  const mirror = document.createElement("div");
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.overflowWrap = "break-word";
  mirror.style.width = `${textarea.clientWidth}px`;
  mirror.style.font = style.font;
  mirror.style.lineHeight = style.lineHeight;
  mirror.style.letterSpacing = style.letterSpacing;
  mirror.style.padding = style.padding;
  mirror.style.boxSizing = style.boxSizing;
  const before = document.createElement("span");
  before.textContent = textarea.value.slice(0, offset);
  const caret = document.createElement("span");
  caret.textContent = textarea.value[offset] || ".";
  mirror.append(before, caret);
  document.body.appendChild(mirror);
  const top = caret.offsetTop;
  document.body.removeChild(mirror);
  textarea.scrollTop = Math.max(0, top - textarea.clientHeight / 2);
}

function syncOverlays(textarea: HTMLTextAreaElement, overlays: Array<HTMLDivElement | null>) {
  overlays.forEach((overlay) => {
    if (!overlay) return;
    overlay.scrollTop = textarea.scrollTop;
    overlay.scrollLeft = textarea.scrollLeft;
  });
}

function renderPearlText(text: string) {
  const hits = listPearlHits(text);
  if (hits.length === 0) return text;
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  hits.forEach((hit) => {
    if (hit.index > cursor) nodes.push(text.slice(cursor, hit.index));
    nodes.push(
      <span
        key={`pearl-${hit.id}-${hit.index}`}
        style={{ position: "relative", display: "inline-block", width: 0, overflow: "visible" }}
      >
        <span className="pearl-star" style={{ color: PEARL_COLORS[hit.id % PEARL_COLORS.length] }}>
          *
        </span>
      </span>
    );
    cursor = hit.index + hit.length;
  });
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

export type GadtacTextEditorHandle = {
  closeFind: () => void;
  insertTextAtCursor: (text: string) => void;
};

type TextHistoryEntry = {
  value: string;
  selectionStart: number;
  selectionEnd: number;
};

type TextFieldHistory = {
  value: string;
  undo: TextHistoryEntry[];
  redo: TextHistoryEntry[];
};

const MAX_UNDO_STEPS = 100;

function mapSelectionOffset(previous: string, next: string, offset: number) {
  const clamped = Math.max(0, Math.min(offset, previous.length));
  let start = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) {
    start += 1;
  }
  let endPrev = previous.length;
  let endNext = next.length;
  while (endPrev > start && endNext > start && previous[endPrev - 1] === next[endNext - 1]) {
    endPrev -= 1;
    endNext -= 1;
  }
  if (clamped <= start) return clamped;
  if (clamped >= endPrev) return clamped + (endNext - endPrev);
  return endNext;
}

function firstDifferentIndex(previous: string, next: string) {
  let index = 0;
  while (
    index < previous.length &&
    index < next.length &&
    previous[index] === next[index]
  ) {
    index += 1;
  }
  return index;
}

export type GadtacExtraField = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

type GadtacTextEditorProps = {
  user: User | null;
  status: React.ReactNode;
  statusAction?: React.ReactNode;
  error?: React.ReactNode;
  header?: React.ReactNode;
  title: string;
  onTitleChange: (title: string) => void;
  titlePlaceholder?: string;
  titleDisabled?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  extra?: GadtacExtraField;
  readOnly?: boolean;
  toolbar?: React.ReactNode;
  insertBar?: React.ReactNode;
  overlay?: React.ReactNode;
  editorBody?: React.ReactNode;
  writePane?: React.ReactNode;
  previewValue?: string;
  accent?: string;
  children?: React.ReactNode;
  onSave?: () => Promise<boolean | void> | boolean | void;
  onSaveAs?: () => Promise<boolean | void> | boolean | void;
  onExit?: () => Promise<void> | void;
  onNew?: () => void;
  onDelete?: () => void;
};

const GadtacTextEditor = forwardRef<GadtacTextEditorHandle, GadtacTextEditorProps>(
  function GadtacTextEditor(
    {
      user,
      status,
      statusAction,
      error,
      header,
      title,
      onTitleChange,
      titlePlaceholder = "Enter title...",
      titleDisabled = false,
      value,
      onChange,
      placeholder = "Write here...",
      extra,
      readOnly = false,
      toolbar,
      insertBar,
      overlay,
      editorBody,
      writePane,
      previewValue,
      accent,
      children,
      onSave,
      onSaveAs,
      onExit,
      onNew,
      onDelete,
    },
    ref
  ) {
    const [editorSetting, setEditorSetting] = useState<EditorSetting | null>(null);
    const [showEditorSettingsModal, setShowEditorSettingsModal] = useState(false);
    const [showFindWidget, setShowFindWidget] = useState(false);
    const [showReplaceInput, setShowReplaceInput] = useState(false);
    const [findText, setFindText] = useState("");
    const [replaceText, setReplaceText] = useState("");
    const [isCaseSensitive, setIsCaseSensitive] = useState(false);
    const [matchIndices, setMatchIndices] = useState<number[]>([]);
    const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
    const [findTarget, setFindTarget] = useState<"main" | "extra">("main");
    const [showPearlMenu, setShowPearlMenu] = useState(false);
    const [autoPair, setAutoPair] = useState(readAutoPairEnabled);
    const previewMarkdown = useStableMathPreview(
      preparePreviewMarkdown(stripPearlMarkers(previewValue ?? value))
    );

    const mainRef = useRef<HTMLTextAreaElement>(null);
    const previewRef = useRef<HTMLDivElement>(null);
    const followBottomRef = useRef(false);
    const editorScrollRef = useRef(0);
    const extraRef = useRef<HTMLTextAreaElement>(null);
    const mainHighlightRef = useRef<HTMLDivElement>(null);
    const extraHighlightRef = useRef<HTMLDivElement>(null);
    const mainPearlRef = useRef<HTMLDivElement>(null);
    const extraPearlRef = useRef<HTMLDivElement>(null);
    const copyBuffersRef = useRef<string[]>(Array.from({ length: MAX_PAIR_SLOTS }, () => ""));
    const caretRef = useRef({
      main: { value, start: 0, end: 0 },
      extra: { value: extra?.value ?? "", start: 0, end: 0 },
    });
    const historyRef = useRef({
      main: { value, undo: [] as TextHistoryEntry[], redo: [] as TextHistoryEntry[] },
      extra: {
        value: extra?.value ?? "",
        undo: [] as TextHistoryEntry[],
        redo: [] as TextHistoryEntry[],
      },
    });

    useLayoutEffect(() => {
      const textarea = mainRef.current;
      if (!textarea) return;
      const previous = caretRef.current.main;
      if (previous.value !== value && document.activeElement === textarea) {
        const start = mapSelectionOffset(previous.value, value, previous.start);
        const end = mapSelectionOffset(previous.value, value, previous.end);
        textarea.setSelectionRange(start, end);
      }
      caretRef.current.main = {
        value,
        start: textarea.selectionStart,
        end: textarea.selectionEnd,
      };
      setScrollPastEndPad(textarea.parentElement, textarea.clientHeight);
      if (followBottomRef.current) {
        scrollTextareaToOffset(textarea, textarea.selectionEnd);
      } else {
        textarea.scrollTop = editorScrollRef.current;
      }
      editorScrollRef.current = textarea.scrollTop;
      syncOverlays(textarea, [mainHighlightRef.current, mainPearlRef.current]);
    }, [value]);

    useLayoutEffect(() => {
      const textarea = extraRef.current;
      const nextValue = extra?.value ?? "";
      if (!textarea) return;
      const previous = caretRef.current.extra;
      if (previous.value !== nextValue && document.activeElement === textarea) {
        const start = mapSelectionOffset(previous.value, nextValue, previous.start);
        const end = mapSelectionOffset(previous.value, nextValue, previous.end);
        textarea.setSelectionRange(start, end);
      }
      caretRef.current.extra = {
        value: nextValue,
        start: textarea.selectionStart,
        end: textarea.selectionEnd,
      };
    }, [extra?.value]);

    useLayoutEffect(() => {
      const textarea = mainRef.current;
      const preview = previewRef.current;
      if (preview) setScrollPastEndPad(preview, preview.clientHeight);
      if (!followBottomRef.current) return;
      followBottomRef.current = false;
      if (!textarea || !preview) return;
      const pinPreview = () => syncPreviewToEditor(textarea, preview);
      pinPreview();
      const frame = requestAnimationFrame(pinPreview);
      return () => cancelAnimationFrame(frame);
    }, [previewMarkdown]);

    useEffect(() => {
      const textarea = mainRef.current;
      const preview = previewRef.current;
      if (!textarea) return;
      const apply = () => {
        setScrollPastEndPad(textarea.parentElement, textarea.clientHeight);
        if (preview) setScrollPastEndPad(preview, preview.clientHeight);
        syncOverlays(textarea, [mainHighlightRef.current, mainPearlRef.current]);
      };
      apply();
      const observer = new ResizeObserver(apply);
      observer.observe(textarea);
      if (preview) observer.observe(preview);
      return () => observer.disconnect();
    }, []);

    const valueRef = useRef(value);
    const extraValueRef = useRef(extra?.value ?? "");
    const onChangeRef = useRef(onChange);
    const extraOnChangeRef = useRef(extra?.onChange);
    const onSaveRef = useRef(onSave);
    const onSaveAsRef = useRef(onSaveAs);
    const onExitRef = useRef(onExit);
    const onNewRef = useRef(onNew);
    const onDeleteRef = useRef(onDelete);

    valueRef.current = value;
    extraValueRef.current = extra?.value ?? "";
    onChangeRef.current = onChange;
    extraOnChangeRef.current = extra?.onChange;
    onSaveRef.current = onSave;
    onSaveAsRef.current = onSaveAs;
    onExitRef.current = onExit;
    onNewRef.current = onNew;
    onDeleteRef.current = onDelete;

    const fields = () =>
      [mainRef.current, extraRef.current].filter(Boolean) as HTMLTextAreaElement[];

    const isEditorField = (element: Element | null): element is HTMLTextAreaElement =>
      element instanceof HTMLTextAreaElement &&
      (element === mainRef.current || element === extraRef.current);

    const historyFor = (textarea: HTMLTextAreaElement) =>
      textarea === extraRef.current ? historyRef.current.extra : historyRef.current.main;

    const recordFieldChange = (
      textarea: HTMLTextAreaElement,
      next: string,
      selectionStart = textarea.selectionStart,
      selectionEnd = textarea.selectionEnd
    ) => {
      const history = historyFor(textarea);
      if (history.value === next) return;
      history.undo.push({
        value: history.value,
        selectionStart,
        selectionEnd,
      });
      if (history.undo.length > MAX_UNDO_STEPS) history.undo.shift();
      history.redo = [];
      history.value = next;
    };

    const writeField = (
      textarea: HTMLTextAreaElement,
      next: string,
      selectionStart = textarea.selectionStart,
      selectionEnd = textarea.selectionEnd
    ) => {
      recordFieldChange(textarea, next, selectionStart, selectionEnd);
      if (textarea === mainRef.current) onChangeRef.current(next);
      else if (textarea === extraRef.current) extraOnChangeRef.current?.(next);
    };

    const applyHistory = (
      textarea: HTMLTextAreaElement,
      direction: "undo" | "redo"
    ) => {
      const history = historyFor(textarea);
      const source = direction === "undo" ? history.undo : history.redo;
      const destination = direction === "undo" ? history.redo : history.undo;
      const previous = source.pop();
      if (!previous) return;
      destination.push({
        value: history.value,
        selectionStart: textarea.selectionStart,
        selectionEnd: textarea.selectionEnd,
      });
      history.value = previous.value;
      if (textarea === mainRef.current) onChangeRef.current(previous.value);
      else extraOnChangeRef.current?.(previous.value);
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(
          Math.min(previous.selectionStart, previous.value.length),
          Math.min(previous.selectionEnd, previous.value.length)
        );
        syncOverlays(textarea, overlaysFor(textarea));
      }, 0);
    };

    const overlaysFor = (textarea: HTMLTextAreaElement) =>
      textarea === extraRef.current
        ? [extraHighlightRef.current, extraPearlRef.current]
        : [mainHighlightRef.current, mainPearlRef.current];

    const closeFind = () => {
      setShowFindWidget(false);
      setMatchIndices([]);
      setCurrentMatchIndex(0);
    };

    const insertTextAtCursor = (text: string) => {
      if (readOnly || !text) return;
      const textarea = mainRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      writeField(
        textarea,
        textarea.value.slice(0, start) + text + textarea.value.slice(end),
        start + text.length,
        start + text.length
      );
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + text.length, start + text.length);
        syncOverlays(textarea, overlaysFor(textarea));
      }, 0);
    };

    useImperativeHandle(ref, () => ({ closeFind, insertTextAtCursor }), [readOnly]);

    useEffect(() => {
      if (historyRef.current.main.value === value) return;
      historyRef.current.main = { value, undo: [], redo: [] };
    }, [value]);

    useEffect(() => {
      const nextValue = extra?.value ?? "";
      if (historyRef.current.extra.value === nextValue) return;
      historyRef.current.extra = { value: nextValue, undo: [], redo: [] };
    }, [extra?.value]);

    useEffect(() => {
      const migrated = migratePearlMarkers(value);
      if (migrated !== value) onChange(migrated);
    }, [value, onChange]);

    useEffect(() => {
      if (!extra) return;
      const migrated = migratePearlMarkers(extra.value);
      if (migrated !== extra.value) extra.onChange(migrated);
    }, [extra]);

    useEffect(() => {
      if (!user) {
        setEditorSetting(getDefaultEditorSetting());
        return;
      }

      let cancelled = false;
      (async () => {
        try {
          const direct = await getUserDocument(user.uid);
          const siblings = await getDocs(
            query(collection(db, "users"), where("id", "==", user.uid))
          );
          const documents = [
            ...(direct?.exists() ? [direct] : []),
            ...siblings.docs.filter((entry) => entry.id !== direct?.id),
          ];
          const saved = documents
            .map((entry) => entry.data()?.editorSetting as EditorSetting | undefined)
            .find((setting) => setting && setting.keybinds);
          if (cancelled) return;
          const next = mergeEditorSetting(saved ?? getDefaultEditorSetting());
          setEditorSetting(next);
          if (!saved) {
            const userRef = await ensureUserDocumentAtUid(user.uid);
            if (userRef) await updateDoc(userRef, { editorSetting: next });
          }
        } catch (err) {
          console.error("Error loading editor settings:", err);
          if (!cancelled) setEditorSetting(getDefaultEditorSetting());
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [user]);

    const handleSaveEditorSetting = async (setting: EditorSetting) => {
      setEditorSetting(setting);
      setShowEditorSettingsModal(false);
      if (!user) return;
      try {
        await ensureUserDocumentAtUid(user.uid);
        await updateDoc(userDocumentRef(user.uid), { editorSetting: setting });
      } catch (err) {
        console.error("Error saving editor settings:", err);
        alert("Failed to save editor settings.");
      }
    };

    const openFind = (isReplaceMode: boolean) => {
      const active = document.activeElement;
      setFindTarget(active === extraRef.current ? "extra" : "main");
      setShowReplaceInput(isReplaceMode);
      setShowFindWidget(true);
    };

    const findTextarea =
      findTarget === "extra" ? extraRef.current : mainRef.current;

    useEffect(() => {
      if (!showFindWidget || !findText || !findTextarea) {
        setMatchIndices([]);
        setCurrentMatchIndex(0);
        return;
      }

      const text = findTextarea.value;
      const userCursorPos = findTextarea.selectionStart || 0;
      const flags = isCaseSensitive ? "g" : "gi";
      const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, flags);
      const indices: number[] = [];
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        indices.push(match.index);
      }
      setMatchIndices(indices);
      if (indices.length > 0) {
        const targetIdx = indices.findIndex((pos) => pos >= userCursorPos);
        setCurrentMatchIndex(targetIdx === -1 ? 0 : targetIdx);
      } else {
        setCurrentMatchIndex(0);
      }
    }, [findText, value, extra?.value, isCaseSensitive, findTarget, showFindWidget, findTextarea]);

    const renderHighlightedText = (text: string, isTarget: boolean) => {
      if (!showFindWidget || !findText || !isTarget || matchIndices.length === 0) {
        return text;
      }
      const elements: React.ReactNode[] = [];
      let lastIdx = 0;
      matchIndices.forEach((matchPos, i) => {
        if (matchPos > lastIdx) elements.push(text.slice(lastIdx, matchPos));
        elements.push(
          <mark
            key={i}
            className={i === currentMatchIndex ? "search-active" : "search-match"}
          >
            {text.slice(matchPos, matchPos + findText.length)}
          </mark>
        );
        lastIdx = matchPos + findText.length;
      });
      if (lastIdx < text.length) elements.push(text.slice(lastIdx));
      return elements;
    };

    useEffect(() => {
      if (showEditorSettingsModal || showPearlMenu) return;

      const heldKeys = new Set<string>();
      const heldModifiers = new Set<string>();
      const armedModifiers = new Set<string>();
      const capturedKeys: string[] = [];
      const doubleModifiers = new Set<string>();
      const releasedModifiers = new Map<string, ReturnType<typeof setTimeout>>();
      let pendingTimer: ReturnType<typeof setTimeout> | null = null;
      let pendingPrefixKey: string | null = null;
      let pendingEvent: KeyboardEvent | null = null;
      let pendingAction: string | null = null;
      let pendingSlot = 0;
      let chordIdleTimer: ReturnType<typeof setTimeout> | null = null;

      const shortcuts = Object.entries(
        (editorSetting ?? getDefaultEditorSetting()).keybinds
      ).flatMap(
        ([actionId, bound]) =>
          splitKeybinds(bound)
            .map((shortcut, slot) => ({ actionId, shortcut, slot }))
            .filter(({ shortcut }) => Boolean(shortcut) && !isModifierOnlyCombo(shortcut))
      );

      const addCapturedKey = (key: string) => {
        const isModifier = ["Ctrl", "Ctrl²", "Shift", "Shift²", "Alt", "Meta"].includes(key);
        if (isModifier) {
          if (!capturedKeys.includes(key)) capturedKeys.push(key);
          return;
        }
        capturedKeys.push(key);
      };

      const armPhysicalModifiers = () => {
        MODIFIER_PAIRS.forEach(([eventKey, shortcutKey]) => {
          if (heldModifiers.has(eventKey) && !doubleModifiers.has(`${shortcutKey}²`)) {
            armedModifiers.add(shortcutKey);
          }
        });
      };

      const clearReleasedModifier = (key: string) => {
        const timer = releasedModifiers.get(key);
        if (timer) clearTimeout(timer);
        releasedModifiers.delete(key);
      };

      const clearCapture = () => {
        releasedModifiers.forEach((timer) => clearTimeout(timer));
        releasedModifiers.clear();
        heldKeys.clear();
        heldModifiers.clear();
        armedModifiers.clear();
        capturedKeys.length = 0;
        doubleModifiers.clear();
        if (pendingTimer) clearTimeout(pendingTimer);
        pendingTimer = null;
        pendingPrefixKey = null;
        pendingEvent = null;
        pendingAction = null;
        pendingSlot = 0;
        if (chordIdleTimer) clearTimeout(chordIdleTimer);
        chordIdleTimer = null;
      };

      const armChordIdleClear = () => {
        if (pendingPrefixKey) return;
        if (chordIdleTimer) clearTimeout(chordIdleTimer);
        chordIdleTimer = setTimeout(() => {
          if (heldKeys.size === 0 && heldModifiers.size === 0 && !pendingPrefixKey) {
            clearCapture();
          }
        }, CHORD_GAP_MS);
      };

      const flushPendingKey = () => {
        if (pendingEvent && pendingPrefixKey && isEditorField(document.activeElement)) {
          const textarea = document.activeElement;
          const start = textarea.selectionStart;
          const end = textarea.selectionEnd;
          const char = pendingEvent.key.length === 1 ? pendingEvent.key : "";
          if (char) {
            writeField(textarea, textarea.value.slice(0, start) + char + textarea.value.slice(end));
            setTimeout(() => textarea.setSelectionRange(start + 1, start + 1), 0);
          }
        }
        if (pendingTimer) clearTimeout(pendingTimer);
        pendingTimer = null;
        pendingPrefixKey = null;
        pendingEvent = null;
        pendingAction = null;
        pendingSlot = 0;
      };

      const executeAction = async (boundAction: string, slot = 0) => {
        if (readOnly && boundAction !== "usePearl") return;
        const activeTextarea = isEditorField(document.activeElement)
          ? document.activeElement
          : null;

        if (boundAction === "save") {
          await onSaveRef.current?.();
        } else if (boundAction === "saveAs") {
          await onSaveAsRef.current?.();
        } else if (boundAction === "exit") {
          await onExitRef.current?.();
        } else if (boundAction === "new") {
          onNewRef.current?.();
        } else if (boundAction === "delete") {
          onDeleteRef.current?.();
        } else if (boundAction === "find" || boundAction === "replace") {
          openFind(boundAction === "replace");
        } else if (boundAction === "usePearl") {
          setShowPearlMenu(true);
        } else if (!activeTextarea) {
          return;
        } else if (boundAction === "undo") {
          applyHistory(activeTextarea, "undo");
        } else if (boundAction === "redo") {
          applyHistory(activeTextarea, "redo");
        } else if (boundAction === "copy") {
          const selectedText = activeTextarea.value.slice(
            activeTextarea.selectionStart,
            activeTextarea.selectionEnd
          );
          if (selectedText) {
            copyBuffersRef.current[slot] = selectedText;
            if (slot === 0) await navigator.clipboard.writeText(selectedText);
          }
        } else if (boundAction === "paste") {
          let clipboardText = copyBuffersRef.current[slot] || "";
          if (slot === 0) {
            try {
              const systemText = await navigator.clipboard.readText();
              if (systemText !== "") clipboardText = systemText;
            } catch {
              // keep the in-editor buffer if the OS clipboard is unavailable
            }
          }
          if (!clipboardText) return;
          const start = activeTextarea.selectionStart;
          const end = activeTextarea.selectionEnd;
          writeField(
            activeTextarea,
            activeTextarea.value.slice(0, start) + clipboardText + activeTextarea.value.slice(end)
          );
          setTimeout(
            () =>
              activeTextarea.setSelectionRange(
                start + clipboardText.length,
                start + clipboardText.length
              ),
            0
          );
        } else if (boundAction === "addPearl") {
          if (readOnly) return;
          const placed = insertPearlMarker(
            activeTextarea.value,
            activeTextarea.selectionStart,
            nextPearlId([valueRef.current, extraValueRef.current])
          );
          writeField(activeTextarea, placed.text);
          setTimeout(() => {
            activeTextarea.focus();
            activeTextarea.setSelectionRange(
              placed.offset + placed.marker.length,
              placed.offset + placed.marker.length
            );
          }, 0);
        } else if (boundAction === "selectAll") {
          activeTextarea.select();
        } else if (boundAction === "bold") {
          wrapSelection(activeTextarea, "**", "bold text");
        } else if (boundAction === "italic") {
          wrapSelection(activeTextarea, "*", "italic text");
        } else if (boundAction === "underline") {
          wrapSelection(activeTextarea, "<u>", "underlined text");
        } else if (boundAction === "cutLine") {
          cutLine(activeTextarea);
        } else if (boundAction === "nextLine") {
          const cursorPos = activeTextarea.selectionStart;
          const nextNewline = activeTextarea.value.indexOf("\n", cursorPos);
          activeTextarea.setSelectionRange(
            nextNewline === -1 ? activeTextarea.value.length : nextNewline + 1,
            nextNewline === -1 ? activeTextarea.value.length : nextNewline + 1
          );
        }
      };

      const isTypingField = (element: EventTarget | null) =>
        element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement ||
        (element instanceof HTMLElement && element.isContentEditable);

      const isNativeEditingShortcut = (shortcut: string, target: EventTarget | null) =>
        isTypingField(target) &&
        [
          "Ctrl+A",
          "Meta+A",
          "Ctrl+C",
          "Meta+C",
          "Ctrl+V",
          "Meta+V",
          "Ctrl+X",
          "Meta+X",
          "Ctrl+Z",
          "Meta+Z",
          "Ctrl+Y",
          "Meta+Y",
        ].includes(shortcut);

      const isOsClipboardShortcut = (actionId: string, slot: number, shortcut: string) =>
        slot === 0 &&
        ((actionId === "copy" && (shortcut === "Ctrl+C" || shortcut === "Meta+C")) ||
          (actionId === "paste" && (shortcut === "Ctrl+V" || shortcut === "Meta+V")));

      const dispatchShortcut = (
        actionId: string,
        slot: number,
        shortcut: string,
        event: KeyboardEvent
      ) => {
        if (isOsClipboardShortcut(actionId, slot, shortcut) || isNativeEditingShortcut(shortcut, event.target)) {
          if (actionId === "copy" && isEditorField(document.activeElement)) {
            const textarea = document.activeElement;
            const selectedText = textarea.value.slice(
              textarea.selectionStart,
              textarea.selectionEnd
            );
            if (selectedText) copyBuffersRef.current[0] = selectedText;
          }
          clearCapture();
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        void executeAction(actionId, slot);
        clearCapture();
      };

      const wrapSelection = (
        textarea: HTMLTextAreaElement,
        wrapper: string,
        defaultText: string
      ) => {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const selected = textarea.value.slice(start, end) || defaultText;
        const formatted = wrapper.startsWith("<")
          ? `<${wrapper.replace(/[<>]/g, "")}>${selected}</${wrapper.replace(/[<>]/g, "")}>`
          : `${wrapper}${selected}${wrapper}`;
        writeField(
          textarea,
          textarea.value.slice(0, start) + formatted + textarea.value.slice(end)
        );
        setTimeout(() => {
          textarea.focus();
          textarea.setSelectionRange(start + wrapper.length, end + wrapper.length);
        }, 0);
      };

      const cutLine = (textarea: HTMLTextAreaElement) => {
        const text = textarea.value;
        const cursorPos = textarea.selectionStart;
        const lines = text.split("\n");
        let currentLength = 0;
        let targetIndex = 0;
        for (let i = 0; i < lines.length; i++) {
          if (cursorPos <= currentLength + lines[i].length) {
            targetIndex = i;
            break;
          }
          currentLength += lines[i].length + 1;
        }
        navigator.clipboard.writeText(lines[targetIndex]);
        lines.splice(targetIndex, 1);
        writeField(textarea, lines.join("\n"));
      };

      const waitForLongerChord = () => {
        if (pendingTimer) clearTimeout(pendingTimer);
        if (chordIdleTimer) {
          clearTimeout(chordIdleTimer);
          chordIdleTimer = null;
        }
        pendingTimer = setTimeout(() => {
          const actionToRun = pendingAction;
          const slotToRun = pendingSlot;
          if (actionToRun) {
            pendingTimer = null;
            pendingPrefixKey = null;
            pendingEvent = null;
            pendingAction = null;
            pendingSlot = 0;
            clearCapture();
            void executeAction(actionToRun, slotToRun);
          } else {
            flushPendingKey();
          }
        }, CHORD_GAP_MS);
      };

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.repeat) return;
        if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) {
          heldModifiers.add(event.key);
          if (
            (event.key === "Control" || event.key === "Shift") &&
            releasedModifiers.has(event.key)
          ) {
            event.preventDefault();
            clearReleasedModifier(event.key);
            const doubleModifier = event.key === "Control" ? "Ctrl²" : "Shift²";
            doubleModifiers.add(doubleModifier);
            armedModifiers.delete(event.key === "Control" ? "Ctrl" : "Shift");
            armedModifiers.add(doubleModifier);
            addCapturedKey(doubleModifier);
          } else {
            armPhysicalModifiers();
          }
          return;
        }
        const target = event.target instanceof Element ? event.target : null;
        if (
          isEditorField(target) &&
          (event.ctrlKey || event.metaKey) &&
          !event.altKey &&
          ["z", "y"].includes(event.key.toLowerCase())
        ) {
          event.preventDefault();
          event.stopPropagation();
          const direction =
            event.key.toLowerCase() === "y" || event.shiftKey ? "redo" : "undo";
          applyHistory(target, direction);
          clearCapture();
          return;
        }
        if (!isAllowedKey(event)) return;

        if (pendingPrefixKey) {
          const testCombo = `${pendingPrefixKey}+${getKeyToken(event)}`;
          const matchedShortcut = shortcuts.find(({ shortcut }) => shortcut === testCombo);
          const hasLongerChord = shortcuts.some(({ shortcut }) =>
            shortcut.startsWith(`${testCombo}+`)
          );
          if (hasLongerChord || matchedShortcut) {
            addCapturedKey(getKeyToken(event));
            pendingPrefixKey = testCombo;
            pendingEvent = event;
            pendingAction = matchedShortcut?.actionId ?? pendingAction;
            pendingSlot = matchedShortcut?.slot ?? pendingSlot;
            if (hasLongerChord) {
              event.preventDefault();
              event.stopPropagation();
              waitForLongerChord();
              return;
            }
            pendingTimer = null;
            pendingPrefixKey = null;
            pendingEvent = null;
            pendingAction = null;
            pendingSlot = 0;
            dispatchShortcut(
              matchedShortcut!.actionId,
              matchedShortcut!.slot,
              matchedShortcut!.shortcut,
              event
            );
            return;
          }
          flushPendingKey();
        }

        armPhysicalModifiers();
        armedModifiers.forEach((token) => addCapturedKey(token));
        heldKeys.add(event.code);
        addCapturedKey(getKeyToken(event));
        const combo = capturedKeys.join("+");
        if (isModifierOnlyCombo(combo)) return;

        const exactMatch = shortcuts.find(({ shortcut }) => shortcut === combo);
        const hasPrefixMatch = shortcuts.some(({ shortcut }) =>
          shortcut.startsWith(`${combo}+`)
        );

        if (hasPrefixMatch && !isNativeEditingShortcut(combo, event.target)) {
          event.preventDefault();
          event.stopPropagation();
          pendingPrefixKey = combo;
          pendingEvent = event;
          pendingAction = exactMatch?.actionId ?? null;
          pendingSlot = exactMatch?.slot ?? 0;
          waitForLongerChord();
          return;
        }

        if (exactMatch) {
          dispatchShortcut(exactMatch.actionId, exactMatch.slot, exactMatch.shortcut, event);
          return;
        }

        capturedKeys.length = 0;
        doubleModifiers.clear();
        armedModifiers.clear();
      };

      const handleKeyUp = (event: KeyboardEvent) => {
        if (["Control", "Alt", "Shift", "Meta"].includes(event.key)) {
          heldModifiers.delete(event.key);
          if (event.key === "Control" || event.key === "Shift") {
            const doubleModifier = event.key === "Control" ? "Ctrl²" : "Shift²";
            if (!doubleModifiers.has(doubleModifier)) {
              clearReleasedModifier(event.key);
              releasedModifiers.set(
                event.key,
                setTimeout(() => releasedModifiers.delete(event.key), 300)
              );
            }
          }
          if (heldKeys.size === 0 && heldModifiers.size === 0) armChordIdleClear();
          return;
        }
        heldKeys.delete(event.code);
        if (heldKeys.size === 0 && heldModifiers.size === 0) armChordIdleClear();
      };

      window.addEventListener("keydown", handleKeyDown, { capture: true });
      window.addEventListener("keyup", handleKeyUp, { capture: true });
      return () => {
        window.removeEventListener("keydown", handleKeyDown, { capture: true });
        window.removeEventListener("keyup", handleKeyUp, { capture: true });
        clearCapture();
      };
    }, [editorSetting, showEditorSettingsModal, showPearlMenu, readOnly]);

    const handleEditorKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (
        !readOnly &&
        !event.nativeEvent.isComposing &&
        event.key === "Tab" &&
        !event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        const textarea = event.currentTarget;
        if (textarea.selectionStart === textarea.selectionEnd) {
          const matched = matchEditorShortcut(
            textarea.value,
            textarea.selectionStart,
            readEditorShortcuts()
          );
          if (matched) {
            event.preventDefault();
            const next =
              textarea.value.slice(0, matched.start) +
              matched.item.context +
              textarea.value.slice(textarea.selectionStart);
            const caret = matched.start + matched.item.context.length;
            writeField(textarea, next);
            setTimeout(() => {
              textarea.focus();
              textarea.setSelectionRange(caret, caret);
              syncOverlays(textarea, overlaysFor(textarea));
            }, 0);
            return;
          }
        }
      }
      if (!autoPair || readOnly || event.nativeEvent.isComposing || event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const textarea = event.currentTarget;
      const edit = autoPairEdit(
        textarea.value,
        textarea.selectionStart,
        textarea.selectionEnd,
        event.key
      );
      if (!edit) return;
      event.preventDefault();
      if (edit.value === textarea.value) {
        textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
        return;
      }
      writeField(textarea, edit.value);
      const selectionStart = edit.selectionStart;
      const selectionEnd = edit.selectionEnd;
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(selectionStart, selectionEnd);
        syncOverlays(textarea, overlaysFor(textarea));
      }, 0);
    };

    const applyMarkdownPatch = (patcher: MarkdownPatcher) => {
      if (readOnly) return;
      const textarea = mainRef.current;
      if (!textarea) return;
      const patch = patcher(textarea.value, textarea.selectionStart, textarea.selectionEnd);
      writeField(textarea, patch.text);
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(patch.start, patch.end);
        syncOverlays(textarea, overlaysFor(textarea));
      }, 0);
    };

    const renderField = (
      compact: boolean,
      fieldRef: React.RefObject<HTMLTextAreaElement>,
      highlightRef: React.RefObject<HTMLDivElement>,
      pearlRef: React.RefObject<HTMLDivElement>,
      fieldValue: string,
      fieldOnChange: (next: string) => void,
      fieldPlaceholder: string,
      isFindTarget: boolean
    ) => (
      <FieldWrapper $compact={compact}>
        <HighlightOverlay ref={highlightRef} $compact={compact}>
          {renderHighlightedText(fieldValue, isFindTarget)}
        </HighlightOverlay>
        <FieldBox
          ref={fieldRef}
          $compact={compact}
          value={fieldValue}
          disabled={readOnly}
          placeholder={fieldPlaceholder}
          onChange={(event) => {
            const textarea = event.currentTarget;
            const next = textarea.value;
            const changeStart = firstDifferentIndex(historyFor(textarea).value, next);
            followBottomRef.current =
              !compact &&
              textarea.selectionStart === textarea.selectionEnd &&
              textarea.selectionEnd >= next.length;
            if (!compact) editorScrollRef.current = textarea.scrollTop;
            recordFieldChange(textarea, next, changeStart, changeStart);
            const caret = compact ? caretRef.current.extra : caretRef.current.main;
            caret.value = next;
            caret.start = textarea.selectionStart;
            caret.end = textarea.selectionEnd;
            fieldOnChange(next);
          }}
          onSelect={(event) => {
            const textarea = event.currentTarget;
            const caret = compact ? caretRef.current.extra : caretRef.current.main;
            caret.start = textarea.selectionStart;
            caret.end = textarea.selectionEnd;
            caret.value = textarea.value;
          }}
          onScroll={(event) => {
            const textarea = event.currentTarget;
            if (!compact) {
              editorScrollRef.current = textarea.scrollTop;
              syncPreviewToEditor(textarea, previewRef.current);
            }
            syncOverlays(textarea, [highlightRef.current, pearlRef.current]);
          }}
          onKeyDown={handleEditorKeyDown}
        />
        <PearlOverlay ref={pearlRef} $compact={compact}>
          {renderPearlText(fieldValue)}
        </PearlOverlay>
      </FieldWrapper>
    );

    return (
      <>
      <EditorPage>
        {showFindWidget && (
          <FindReplaceWidget
            findText={findText}
            setFindText={setFindText}
            replaceText={replaceText}
            setReplaceText={setReplaceText}
            matches={matchIndices}
            currentIndex={currentMatchIndex}
            onNext={() => {
              if (matchIndices.length === 0) return;
              setCurrentMatchIndex((currentMatchIndex + 1) % matchIndices.length);
            }}
            onPrev={() => {
              if (matchIndices.length === 0) return;
              setCurrentMatchIndex(
                (currentMatchIndex - 1 + matchIndices.length) % matchIndices.length
              );
            }}
            onReplace={() => {
              if (matchIndices.length === 0 || !findTextarea) return;
              const matchPos = matchIndices[currentMatchIndex];
              writeField(
                findTextarea,
                findTextarea.value.slice(0, matchPos) +
                  replaceText +
                  findTextarea.value.slice(matchPos + findText.length)
              );
            }}
            onReplaceAll={() => {
              if (!findText || !findTextarea) return;
              const flags = isCaseSensitive ? "g" : "gi";
              const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              writeField(
                findTextarea,
                findTextarea.value.replace(new RegExp(escaped, flags), replaceText)
              );
            }}
            onClose={closeFind}
            showReplace={showReplaceInput}
            setShowReplace={setShowReplaceInput}
            isCaseSensitive={isCaseSensitive}
            setIsCaseSensitive={setIsCaseSensitive}
          />
        )}

        <ActiveBar $accent={accent}>
          <div>
            {readOnly ? "Viewing Status:" : "Working Status:"}
            <ActiveBadge>{status}</ActiveBadge>
          </div>
          {statusAction}
        </ActiveBar>
        {error}
        {header}
        <TitleInput
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          placeholder={titlePlaceholder}
          disabled={titleDisabled || readOnly}
        />

        {(!readOnly || insertBar) && (
          <FormatRow>
            {!readOnly && (
              <MarkdownToolbar
                onApply={applyMarkdownPatch}
                autoPair={autoPair}
                onAutoPairChange={(enabled) => {
                  setAutoPair(enabled);
                  writeAutoPairEnabled(enabled);
                }}
              />
            )}
            {insertBar}
          </FormatRow>
        )}

        <EditorBody>
        {editorBody ?? (
          <>
            <ContentWrapper>
              {writePane ??
                renderField(
                  false,
                  mainRef,
                  mainHighlightRef,
                  mainPearlRef,
                  value,
                  onChange,
                  placeholder,
                  findTarget === "main"
                )}
              <PreviewBox ref={previewRef}>
                <ReactMarkdown
                  remarkPlugins={[remarkGfm, remarkBreaks, remarkMath]}
                  rehypePlugins={[
                    rehypeRaw,
                    [rehypeSanitize, previewSanitizeSchema],
                    rehypeKatex,
                  ]}
                  components={{
                    table: ({ children }) => (
                      <div className="md-table-wrap">
                        <table>{children}</table>
                      </div>
                    ),
                  }}
                >
                  {previewMarkdown || " "}
                </ReactMarkdown>
              </PreviewBox>
            </ContentWrapper>
            {extra &&
              renderField(
                true,
                extraRef,
                extraHighlightRef,
                extraPearlRef,
                extra.value,
                extra.onChange,
                extra.placeholder || "Write here...",
                findTarget === "extra"
              )}
          </>
        )}
        </EditorBody>

        <ButtonRow>
          {toolbar}
          <Button type="button" onClick={() => setShowEditorSettingsModal(true)}>
            Editor Settings
          </Button>
        </ButtonRow>

        {overlay ? <EditorOverlay>{overlay}</EditorOverlay> : null}

        <PearlMenuModal
          open={showPearlMenu}
          entries={[
            ...listPearlHits(value).map((hit) => ({
              key: `main-${hit.index}-${hit.id}`,
              field: "main" as const,
              fieldLabel: "Editor",
              id: hit.id,
              index: hit.index,
              length: hit.length,
              snippet: pearlSnippet(value, hit.index, hit.length),
            })),
            ...(extra
              ? listPearlHits(extra.value).map((hit) => ({
                  key: `extra-${hit.index}-${hit.id}`,
                  field: "extra" as const,
                  fieldLabel: extra.placeholder || "Answer",
                  id: hit.id,
                  index: hit.index,
                  length: hit.length,
                  snippet: pearlSnippet(extra.value, hit.index, hit.length),
                }))
              : []),
          ]}
          onJump={(entry) => {
            const textarea = entry.field === "extra" ? extraRef.current : mainRef.current;
            if (!textarea) return;
            textarea.focus();
            const caret = entry.index + entry.length;
            textarea.setSelectionRange(caret, caret);
            scrollTextareaToOffset(textarea, entry.index);
            syncOverlays(textarea, overlaysFor(textarea));
            setShowPearlMenu(false);
          }}
          onDelete={(entry) => {
            const textarea = entry.field === "extra" ? extraRef.current : mainRef.current;
            if (!textarea) return;
            writeField(textarea, removePearlRange(textarea.value, entry.index, entry.length));
          }}
          onDeleteAll={() => {
            if (mainRef.current) writeField(mainRef.current, stripPearlMarkers(value));
            if (extra && extraRef.current) {
              extraOnChangeRef.current?.(stripPearlMarkers(extra.value));
            }
          }}
          onClose={() => setShowPearlMenu(false)}
          readOnly={readOnly}
        />

        <EditorSettingsModal
          open={showEditorSettingsModal}
          initialSetting={editorSetting}
          onSave={handleSaveEditorSetting}
          onDismiss={() => {
            setEditorSetting((prev) => prev ?? getDefaultEditorSetting());
            setShowEditorSettingsModal(false);
          }}
        />
      </EditorPage>
      {children ? <EditorDetails>{children}</EditorDetails> : null}
      </>
    );
  }
);

export default GadtacTextEditor;
