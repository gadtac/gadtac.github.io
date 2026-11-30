import { useEffect, useState } from "react";
import styled from "styled-components";

// ============================================================
// TYPES
// ============================================================

export type EditorPreset = "default" | "nano";

export interface EditorSetting {
  preset: EditorPreset;
  keybinds: Record<string, string>;
}

export const EDITOR_ACTIONS: { id: string; label: string }[] = [
  { id: "save", label: "Save" },
  { id: "saveAs", label: "Save as" },
  { id: "exit", label: "Exit" },
  { id: "delete", label: "Delete" },
  { id: "new", label: "New" },
  { id: "undo", label: "Undo" },
  { id: "redo", label: "Redo" },
  { id: "copy", label: "Copy" },
  { id: "paste", label: "Paste" },
  { id: "addPearl", label: "Add pearl" },
  { id: "usePearl", label: "Pearl menu" },
  { id: "selectAll", label: "Select All" },
  { id: "find", label: "Find" },
  { id: "replace", label: "Replace" },
  { id: "bold", label: "Bold" },
  { id: "italic", label: "Italic" },
  { id: "underline", label: "Underline" },
  { id: "cutLine", label: "Cut Line" },
  { id: "nextLine", label: "Next Line" },
];

export const MAX_PAIR_SLOTS = 8;

export const PAIRED_ACTIONS = [
  {
    sourceId: "copy",
    targetId: "paste",
    sourceLabel: "Copy",
    targetLabel: "Paste",
    hint: "The nth paste inserts what the nth copy stored. Matching slots share a color.",
  },
] as const;

export const PEARL_ACTION_IDS = new Set(["addPearl", "usePearl"]);

export const PAIRED_ACTION_IDS = new Set(
  PAIRED_ACTIONS.flatMap((pair) => [pair.sourceId, pair.targetId])
);

const OLD_PEARL_MARKERS = [
  "\u2060",
  "\u2061",
  "\u2062",
  "\u2063",
  "\u2064",
  "\u200B",
  "\u200C",
  "\u200D",
] as const;

const LEGACY_PEARL_MARKERS = ["✱", "✲", "✳", "✴", "✵", "✶", "✷", "✸"] as const;

const PEARL_OPEN = "\uFEFF";
const PEARL_CLOSE = "\u206A";
const PEARL_BIT0 = "\u206B";
const PEARL_BIT1 = "\u206C";

function encodedPearlPattern() {
  return new RegExp(`${PEARL_OPEN}[${PEARL_BIT0}${PEARL_BIT1}]+${PEARL_CLOSE}`, "g");
}

export const PAIR_COLORS = [
  "#e84393",
  "#1d9bf0",
  "#2ecc71",
  "#e74c3c",
  "#f1c40f",
  "#9b59b6",
  "#e67e22",
  "#1abc9c",
];

const KEY_TOKEN_COLORS: Record<string, string> = {
  O: "#b45309",
  "0": "#0369a1",
};

export const PEARL_COLORS = [
  "#ff7ad9",
  "#2ecc71",
  "#1d9bf0",
  "#f1c40f",
  "#9b59b6",
  "#e67e22",
  "#1abc9c",
  "#e74c3c",
];

export function splitKeybinds(value: string | undefined): string[] {
  if (value == null || value === "") return [];
  return value.split(" or ");
}

export function joinKeybinds(list: string[]): string {
  return list.join(" or ");
}

export function equalizePair(source: string[], target: string[]): [string[], string[]] {
  const n = Math.max(source.length, target.length);
  const nextSource = [...source];
  const nextTarget = [...target];
  while (nextSource.length < n) nextSource.push("");
  while (nextTarget.length < n) nextTarget.push("");
  return [nextSource, nextTarget];
}

export function isModifierOnlyCombo(combo: string) {
  const keys = combo.split("+").filter(Boolean);
  return (
    keys.length > 0 &&
    keys.every((key) => ["Ctrl", "Ctrl²", "Shift", "Shift²", "Alt", "Meta"].includes(key))
  );
}

/** Idle gap after a key tap before a sequential chord is finished or a prefix shortcut fires. */
export const CHORD_GAP_MS = 800;

export const MODIFIER_PAIRS: [string, string][] = [
  ["Control", "Ctrl"],
  ["Alt", "Alt"],
  ["Shift", "Shift"],
  ["Meta", "Meta"],
];

export type PearlHit = {
  id: number;
  index: number;
  length: number;
  marker: string;
};

export function encodePearlMarker(id: number) {
  const bits = Math.max(0, Math.floor(id)).toString(2);
  const encoded = [...bits].map((bit) => (bit === "1" ? PEARL_BIT1 : PEARL_BIT0)).join("");
  return `${PEARL_OPEN}${encoded}${PEARL_CLOSE}`;
}

function decodePearlMarker(marker: string) {
  const bits = [...marker.slice(PEARL_OPEN.length, marker.length - PEARL_CLOSE.length)]
    .map((char) => (char === PEARL_BIT1 ? "1" : "0"))
    .join("");
  const id = Number.parseInt(bits, 2);
  return Number.isFinite(id) ? id : 0;
}

function oldPearlSlotOf(char: string) {
  const current = OLD_PEARL_MARKERS.indexOf(char as (typeof OLD_PEARL_MARKERS)[number]);
  if (current >= 0) return current;
  return LEGACY_PEARL_MARKERS.indexOf(char as (typeof LEGACY_PEARL_MARKERS)[number]);
}

export function listPearlHits(text: string): PearlHit[] {
  const hits: PearlHit[] = [];
  const covered = new Array(text.length).fill(false);
  for (const match of text.matchAll(encodedPearlPattern())) {
    const marker = match[0];
    const index = match.index ?? 0;
    hits.push({
      id: decodePearlMarker(marker),
      index,
      length: marker.length,
      marker,
    });
    for (let offset = 0; offset < marker.length; offset += 1) covered[index + offset] = true;
  }
  for (let index = 0; index < text.length; index += 1) {
    if (covered[index]) continue;
    const slot = oldPearlSlotOf(text[index]);
    if (slot < 0) continue;
    hits.push({
      id: slot,
      index,
      length: 1,
      marker: text[index],
    });
  }
  return hits.sort((left, right) => left.index - right.index);
}

export function nextPearlId(texts: string[]) {
  let maxId = -1;
  for (const text of texts) {
    for (const hit of listPearlHits(text)) maxId = Math.max(maxId, hit.id);
  }
  return maxId + 1;
}

export function insertPearlMarker(text: string, offset: number, id: number) {
  const marker = encodePearlMarker(id);
  const position = Math.max(0, Math.min(text.length, offset));
  return {
    text: text.slice(0, position) + marker + text.slice(position),
    offset: position,
    marker,
  };
}

export function removePearlRange(text: string, index: number, length: number) {
  return text.slice(0, index) + text.slice(index + length);
}

export function pearlSnippet(text: string, index: number, length: number) {
  const lineStart = text.lastIndexOf("\n", Math.max(0, index - 1)) + 1;
  const newlineAt = text.indexOf("\n", index + length);
  const lineEnd = newlineAt === -1 ? text.length : newlineAt;
  const line = stripPearlMarkers(text.slice(lineStart, lineEnd)).replace(/\s+/g, " ").trim();
  return line || "(empty line)";
}

export function stripPearlMarkers(text: string) {
  return [...OLD_PEARL_MARKERS, ...LEGACY_PEARL_MARKERS].reduce(
    (value, marker) => value.split(marker).join(""),
    text.replace(encodedPearlPattern(), "")
  );
}

export function migratePearlMarkers(text: string) {
  let next = text;
  LEGACY_PEARL_MARKERS.forEach((legacy, slot) => {
    if (next.includes(legacy)) next = next.split(legacy).join(OLD_PEARL_MARKERS[slot]);
  });
  let nextId = nextPearlId([next]);
  for (const marker of OLD_PEARL_MARKERS) {
    let index = next.indexOf(marker);
    while (index >= 0) {
      const encoded = encodePearlMarker(nextId);
      next = next.slice(0, index) + encoded + next.slice(index + marker.length);
      nextId += 1;
      index = next.indexOf(marker, index + encoded.length);
    }
  }
  return next;
}

const PRESET_DEFAULTS: Record<EditorPreset, Record<string, string>> = {
  default: {
    save: "Ctrl+S",
    saveAs: "Ctrl+Alt+S or Alt+Ctrl+S",
    exit: "Esc",
    delete: "Ctrl+X",
    new: "Alt+N",
    undo: "Ctrl+Z",
    redo: "Ctrl+Y",
    copy: "Ctrl+C",
    paste: "Ctrl+V",
    addPearl: "Ctrl²+P",
    usePearl: "Ctrl²+Q",
    selectAll: "Ctrl+A",
    find: "Ctrl+F",
    replace: "Ctrl+H",
    bold: "Ctrl+B",
    italic: "Ctrl+I",
    underline: "Ctrl+U",
    cutLine: "",
    nextLine: "",
  },
  nano: {
    save: "Ctrl+O",
    saveAs: "Ctrl+Alt+S or Alt+Ctrl+S",
    exit: "Ctrl+X",
    cutLine: "Ctrl+K",
    nextLine: "Alt+N",
    undo: "Alt+U",
    redo: "Alt+E",
    copy: "Alt+6",
    paste: "Ctrl+U",
    addPearl: "Ctrl²+P",
    usePearl: "Ctrl²+Q",
    find: "Alt+W",
    replace: "Ctrl+\\",
    delete: "",
    new: "",
    selectAll: "",
    bold: "",
    italic: "",
    underline: "",
  },
};

export function getDefaultEditorSetting(preset: EditorPreset = "default"): EditorSetting {
  return mergeEditorSetting({ preset, keybinds: { ...PRESET_DEFAULTS[preset] } });
}

export function mergeEditorSetting(setting: EditorSetting | null | undefined): EditorSetting {
  const preset = setting?.preset === "nano" ? "nano" : "default";
  const keybinds = { ...PRESET_DEFAULTS[preset], ...(setting?.keybinds || {}) };
  for (const pair of PAIRED_ACTIONS) {
    const [source, target] = equalizePair(
      splitKeybinds(keybinds[pair.sourceId]),
      splitKeybinds(keybinds[pair.targetId])
    );
    keybinds[pair.sourceId] = joinKeybinds(source);
    keybinds[pair.targetId] = joinKeybinds(target);
  }
  for (const actionId of PEARL_ACTION_IDS) {
    const cleaned = splitKeybinds(keybinds[actionId]).filter(Boolean);
    keybinds[actionId] = joinKeybinds(
      cleaned.length > 0 ? cleaned : splitKeybinds(PRESET_DEFAULTS[preset][actionId])
    );
  }
  return { preset, keybinds };
}

export function isAllowedKey(e: KeyboardEvent): boolean {
  const code = e.code;
  const key = e.key;

  if (["Control", "Alt", "Shift", "Meta"].includes(key)) return false;

  if (code.startsWith("Key") || code.startsWith("Digit") || code.startsWith("Numpad")) return true;
  if (["Minus", "Equal", "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash", "Backquote"].includes(code)) return true;
  if (["Escape", "Enter", "Tab", "Backspace", "Delete", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) return true;
  if (/^F([1-9]|1[0-2])$/.test(key)) return true;

  return false;
}

export function getKeyToken(e: KeyboardEvent): string {
  let keyStr = "";

  if (e.code === "Minus" || e.code === "NumpadSubtract") {
    keyStr = "-";
  } else if (e.code === "Equal" || e.code === "NumpadAdd") {
    keyStr = "Plus";
  } else if (e.key === " ") {
    keyStr = "Space";
  } else if (e.key.length === 1) {
    keyStr = e.key.toUpperCase();
  } else {
    keyStr = e.key.charAt(0).toUpperCase() + e.key.slice(1);
  }

  return keyStr;
}

// ============================================================
// STYLES
// ============================================================

const ModalOverlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  z-index: 3000;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 20px;
`;

const ModalContent = styled.div`
  background-color: #0d0d0d;
  border: 1px solid #2c5282;
  border-radius: 12px;
  width: 100%;
  max-width: 640px;
  max-height: 85vh;
  overflow-y: auto;
  padding: 24px;
  box-sizing: border-box;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6);
`;

const ModalTitle = styled.h2`
  color: white;
  font-size: 20px;
  margin: 0 0 16px;
  text-align: center;
`;

const PresetTabs = styled.div`
  display: flex;
  gap: 8px;
  justify-content: center;
  margin-bottom: 20px;
`;

const PresetTab = styled.button<{ $active: boolean }>`
  padding: 8px 20px;
  border-radius: 8px;
  border: 1px solid #2c5282;
  background-color: ${(props) => (props.$active ? "#2c5282" : "transparent")};
  color: white;
  font-weight: bold;
  cursor: pointer;

  &:hover {
    background-color: #2c5282;
  }
`;

const ActionRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid #1e1e1e;
`;

const ActionLabel = styled.span`
  color: #ffffff;
  font-size: 14px;
`;

const KeyControls = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const KeyContainer = styled.div<{ $hasConflict: boolean }>`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  min-width: 120px;
  padding: 4px 8px;
  background-color: #121212;
  border: 1px solid ${(props) => (props.$hasConflict ? "#ff5c5c" : "#2c5282")};
  border-radius: 6px;
  color: white;
  font-size: 12px;
  user-select: none;
`;

const ShortcutChip = styled.div<{ $recording: boolean; $hasConflict: boolean; $pairColor?: string }>`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 6px;
  background-color: ${(props) => (props.$recording ? "#2c5282" : "#1e1e1e")};
  border: 1px solid ${(props) =>
    props.$hasConflict ? "#ff5c5c" : props.$pairColor || "#3a3a3a"};
  border-radius: 4px;
  cursor: pointer;

  &:hover {
    border-color: ${(props) => props.$pairColor || "#1d9bf0"};
  }
`;

const Kbd = styled.span<{
  $hasConflict?: boolean;
  $pairColor?: string;
  $keyColor?: string;
}>`
  display: inline-block;
  padding: 1px 4px;
  background-color: ${(props) =>
    props.$hasConflict ? "#7a2020" : props.$keyColor || props.$pairColor || "#2c5282"};
  border: 1px solid ${(props) =>
    props.$hasConflict ? "#ff5c5c" : props.$pairColor || props.$keyColor || "#5b9bd5"};
  border-radius: 3px;
  color: white;
  font-family: "Courier New", Courier, monospace;
  font-size: 11px;
`;

const ListeningBadge = styled.span`
  color: #5b9bd5;
  font-weight: bold;
  font-size: 12px;
  padding: 2px 4px;
`;

const OrButton = styled.button`
  padding: 4px 8px;
  background-color: transparent;
  border: 1px solid #2c5282;
  border-radius: 6px;
  color: #2c5282;
  cursor: pointer;
  font-size: 12px;

  &:hover {
    background-color: #2c5282;
    color: white;
  }

  &:disabled {
    border-color: #444;
    color: #444;
    cursor: not-allowed;
  }
`;

const FooterRow = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
`;

const FooterButton = styled.button<{ primary?: boolean }>`
  padding: 10px 20px;
  border: none;
  border-radius: 8px;
  font-weight: bold;
  cursor: pointer;
  background-color: ${(props) => (props.primary ? "#2c5282" : "#333")};
  color: white;

  &:hover {
    background-color: ${(props) => (props.primary ? "#1d3f66" : "#444")};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const Hint = styled.p`
  color: #999;
  font-size: 12px;
  text-align: center;
  margin: 0 0 16px;
`;

const ConflictMessage = styled.p`
  color: #ff7373;
  font-size: 13px;
  line-height: 1.4;
  margin: 0 0 16px;
  text-align: center;
`;

const ShortcutNotice = styled.div`
  margin: 0 0 18px;
  padding: 12px 14px;
  border: 1px solid #2c5282;
  border-radius: 8px;
  background: #101820;
  color: #c5d4e3;
  font-size: 13px;
  line-height: 1.5;
  text-align: left;

  strong {
    color: #fff;
  }

  code {
    font-family: "Courier New", Courier, monospace;
    color: #7ec8ff;
  }
`;

const PairSection = styled.div`
  margin: 12px 0 18px;
  padding: 10px 12px;
  border: 1px solid #243140;
  border-radius: 8px;
  background: #101010;
`;

const PairHint = styled.p`
  margin: 0 0 10px;
  color: #8aa0b5;
  font-size: 12px;
  line-height: 1.4;

  code {
    font-family: "Courier New", Courier, monospace;
    color: #7ec8ff;
  }
`;

const PairHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
`;

const PairSlotRemove = styled.button`
  border: 0;
  background: transparent;
  color: #888;
  cursor: pointer;
  font-size: 12px;
  padding: 0 2px;

  &:hover {
    color: #ff8a8a;
  }
`;

// ============================================================
// COMPONENT
// ============================================================

interface EditorSettingsModalProps {
  open: boolean;
  initialSetting: EditorSetting | null;
  onSave: (setting: EditorSetting) => void;
  onDismiss: () => void;
}

export default function EditorSettingsModal({
  open,
  initialSetting,
  onSave,
  onDismiss,
}: EditorSettingsModalProps) {
  const [preset, setPreset] = useState<EditorPreset>("default");
  const [keybinds, setKeybinds] = useState<Record<string, string>>(
    PRESET_DEFAULTS.default
  );
  const [recording, setRecording] = useState<{
    actionId: string;
    mode: "replaceIndex" | "append" | "clearAll";
    targetIndex?: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const seed = mergeEditorSetting(initialSetting ?? getDefaultEditorSetting());
    setPreset(seed.preset);
    setKeybinds({ ...seed.keybinds });
    setRecording(null);
  }, [open, initialSetting]);

  useEffect(() => {
    if (!recording) return;

    const heldKeys = new Set<string>();
    const heldModifiers = new Set<string>();
    const armedModifiers = new Set<string>();
    const capturedKeys: string[] = [];
    const doubleModifiers = new Set<string>();
    const releasedModifiers = new Map<string, ReturnType<typeof setTimeout>>();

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
      if (finishTimer) clearTimeout(finishTimer);
      finishTimer = null;
    };

    let finishTimer: ReturnType<typeof setTimeout> | null = null;

    const saveCombo = (combo: string) => {
      if (!combo || isModifierOnlyCombo(combo)) {
        return;
      }
      setKeybinds((prev) => {
        const existing = splitKeybinds(prev[recording.actionId]);

        let nextList: string[] = [];
        if (recording.mode === "clearAll") {
          nextList = [combo];
        } else if (recording.mode === "append") {
          if (existing.length >= 8) return prev;
          nextList = [...existing, combo];
        } else if (recording.mode === "replaceIndex" && recording.targetIndex !== undefined) {
          nextList = [...existing];
          nextList[recording.targetIndex] = combo;
        }

        const nextKeybinds = { ...prev, [recording.actionId]: joinKeybinds(nextList) };
        const pair = PAIRED_ACTIONS.find(
          (item) => item.sourceId === recording.actionId || item.targetId === recording.actionId
        );
        if (pair) {
          const [source, target] = equalizePair(
            splitKeybinds(nextKeybinds[pair.sourceId]),
            splitKeybinds(nextKeybinds[pair.targetId])
          );
          nextKeybinds[pair.sourceId] = joinKeybinds(source);
          nextKeybinds[pair.targetId] = joinKeybinds(target);
        }
        return nextKeybinds;
      });
      setRecording(null);
    };

    const finishCapture = () => {
      if (heldKeys.size !== 0 || heldModifiers.size !== 0) return;
      const combo = capturedKeys.join("+");
      if (!combo || isModifierOnlyCombo(combo)) {
        armedModifiers.clear();
        doubleModifiers.clear();
        capturedKeys.length = 0;
        return;
      }
      saveCombo(combo);
      clearCapture();
    };

    const scheduleFinish = () => {
      if (finishTimer) clearTimeout(finishTimer);
      finishTimer = setTimeout(finishCapture, CHORD_GAP_MS);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (finishTimer) {
        clearTimeout(finishTimer);
        finishTimer = null;
      }

      if (e.key === "Escape") {
        clearCapture();
        setRecording(null);
        return;
      }

      if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) {
        heldModifiers.add(e.key);

        if ((e.key === "Control" || e.key === "Shift") && releasedModifiers.has(e.key)) {
          clearReleasedModifier(e.key);
          const doubleModifier = e.key === "Control" ? "Ctrl²" : "Shift²";
          doubleModifiers.add(doubleModifier);
          armedModifiers.delete(e.key === "Control" ? "Ctrl" : "Shift");
          armedModifiers.add(doubleModifier);
          addCapturedKey(doubleModifier);
        } else {
          armPhysicalModifiers();
        }
        return;
      }

      if (!isAllowedKey(e)) return;

      armPhysicalModifiers();
      armedModifiers.forEach((token) => addCapturedKey(token));
      heldKeys.add(e.code);
      addCapturedKey(getKeyToken(e));
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) {
        heldModifiers.delete(e.key);

        if (e.key === "Control" || e.key === "Shift") {
          if (!doubleModifiers.has(e.key === "Control" ? "Ctrl²" : "Shift²")) {
            clearReleasedModifier(e.key);
            releasedModifiers.set(e.key, setTimeout(() => releasedModifiers.delete(e.key), 300));
          }
        }

        scheduleFinish();
        return;
      }

      heldKeys.delete(e.code);
      scheduleFinish();
    };

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("keyup", handleKeyUp, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("keyup", handleKeyUp, true);
      clearCapture();
    };
  }, [recording]);

  if (!open) return null;

  const handlePresetChange = (nextPreset: EditorPreset) => {
    const next = getDefaultEditorSetting(nextPreset);
    setPreset(next.preset);
    setKeybinds({ ...next.keybinds });
  };

  const updatePairLists = (
    sourceId: string,
    targetId: string,
    source: string[],
    target: string[]
  ) => {
    const [nextSource, nextTarget] = equalizePair(source, target);
    setKeybinds((prev) => ({
      ...prev,
      [sourceId]: joinKeybinds(nextSource.slice(0, MAX_PAIR_SLOTS)),
      [targetId]: joinKeybinds(nextTarget.slice(0, MAX_PAIR_SLOTS)),
    }));
  };

  const shortcutActions = new Map<string, string[]>();
  EDITOR_ACTIONS.forEach((action) => {
    (keybinds[action.id] || "")
      .split(" or ")
      .filter(Boolean)
      .forEach((combo) => {
        shortcutActions.set(combo, [...(shortcutActions.get(combo) || []), action.id]);
      });
  });

  const conflictingShortcuts = new Set(
    [...shortcutActions].filter(([, actionIds]) => actionIds.length > 1).map(([combo]) => combo)
  );

  const renderUnpairedRow = (
    action: { id: string; label: string },
    options?: { colorKeys?: boolean }
  ) => {
    const list = splitKeybinds(keybinds[action.id]).filter(Boolean);
    const isRecordingThisAction = recording?.actionId === action.id;
    const isClearAllRecording = isRecordingThisAction && recording.mode === "clearAll";

    return (
      <ActionRow key={action.id}>
        <ActionLabel>{action.label}</ActionLabel>
        <KeyControls>
          <KeyContainer
            $hasConflict={list.some((combo) => conflictingShortcuts.has(combo))}
            onDoubleClick={() => setRecording({ actionId: action.id, mode: "clearAll" })}
          >
            {list.length === 0 && !isRecordingThisAction && (
              <span
                style={{ color: "#666", cursor: "pointer" }}
                onClick={() => setRecording({ actionId: action.id, mode: "clearAll" })}
              >
                Empty
              </span>
            )}
            {isClearAllRecording ? (
              <ListeningBadge>Listening...</ListeningBadge>
            ) : (
              list.map((alt, idx) => {
                const isTargetRecording =
                  isRecordingThisAction &&
                  recording.mode === "replaceIndex" &&
                  recording.targetIndex === idx;

                return (
                  <span key={idx} style={{ display: "inline-flex", alignItems: "center", gap: "2px" }}>
                    {idx > 0 && <span style={{ color: "#888", fontSize: "10px" }}>or</span>}
                    <ShortcutChip
                      $recording={isTargetRecording}
                      $hasConflict={conflictingShortcuts.has(alt)}
                      onClick={(event) => {
                        event.stopPropagation();
                        setRecording({ actionId: action.id, mode: "replaceIndex", targetIndex: idx });
                      }}
                    >
                      {isTargetRecording ? (
                        <span style={{ color: "#5b9bd5", fontWeight: "bold", fontSize: "11px" }}>...</span>
                      ) : (
                        alt.split("+").map((key, keyIndex) => (
                          <Kbd
                            key={keyIndex}
                            $hasConflict={conflictingShortcuts.has(alt)}
                            $keyColor={
                              options?.colorKeys === false ? undefined : KEY_TOKEN_COLORS[key]
                            }
                          >
                            {key}
                          </Kbd>
                        ))
                      )}
                    </ShortcutChip>
                  </span>
                );
              })
            )}
            {isRecordingThisAction && recording.mode === "append" && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "2px" }}>
                {list.length > 0 && <span style={{ color: "#888", fontSize: "10px" }}>or</span>}
                <ListeningBadge>Listening...</ListeningBadge>
              </span>
            )}
          </KeyContainer>
          <OrButton
            disabled={list.length >= 8}
            onClick={() => setRecording({ actionId: action.id, mode: "append" })}
          >
            OR
          </OrButton>
        </KeyControls>
      </ActionRow>
    );
  };

  return (
    <ModalOverlay>
      <ModalContent>
        <ModalTitle>Editor Settings</ModalTitle>
        <Hint>
          Click a shortcut to change it. Double-click a row to replace every shortcut for that
          action. At most {MAX_PAIR_SLOTS} shortcuts per action. Hold or tap Ctrl/Alt/Shift (or
          tap Ctrl² / Shift²), then tap keys one after another.
        </Hint>
      

        {conflictingShortcuts.size > 0 && (
          <ConflictMessage>
            Duplicate shortcut detected. Each shortcut can be assigned to only one action.
          </ConflictMessage>
        )}

        <PresetTabs>
          <PresetTab
            $active={preset === "default"}
            onClick={() => handlePresetChange("default")}
          >
            Default
          </PresetTab>
          <PresetTab $active={preset === "nano"} onClick={() => handlePresetChange("nano")}>
            Nano
          </PresetTab>
        </PresetTabs>

        {PAIRED_ACTIONS.map((pair) => {
          const [sourceList, targetList] = equalizePair(
            splitKeybinds(keybinds[pair.sourceId]),
            splitKeybinds(keybinds[pair.targetId])
          );
          const renderPairedRow = (actionId: string, label: string, list: string[]) => {
            const isRecordingThisAction = recording?.actionId === actionId;
            const isClearAllRecording = isRecordingThisAction && recording.mode === "clearAll";
            return (
              <ActionRow key={actionId}>
                <ActionLabel>{label}</ActionLabel>
                <KeyControls>
                  <KeyContainer
                    $hasConflict={list.some((combo) => combo && conflictingShortcuts.has(combo))}
                    onDoubleClick={() => setRecording({ actionId, mode: "clearAll" })}
                  >
                    {list.length === 0 && !isRecordingThisAction && (
                      <span
                        style={{ color: "#666", cursor: "pointer" }}
                        onClick={() => setRecording({ actionId, mode: "clearAll" })}
                      >
                        Empty
                      </span>
                    )}
                    {isClearAllRecording ? (
                      <ListeningBadge>Listening...</ListeningBadge>
                    ) : (
                      list.map((alt, idx) => {
                        const pairColor = PAIR_COLORS[idx % PAIR_COLORS.length];
                        const isTargetRecording =
                          isRecordingThisAction &&
                          recording.mode === "replaceIndex" &&
                          recording.targetIndex === idx;
                        return (
                          <span
                            key={`${actionId}-${idx}`}
                            style={{ display: "inline-flex", alignItems: "center", gap: "2px" }}
                          >
                            {idx > 0 && <span style={{ color: "#888", fontSize: "10px" }}>or</span>}
                            <ShortcutChip
                              $recording={isTargetRecording}
                              $hasConflict={Boolean(alt) && conflictingShortcuts.has(alt)}
                              $pairColor={pairColor}
                              onClick={(event) => {
                                event.stopPropagation();
                                setRecording({ actionId, mode: "replaceIndex", targetIndex: idx });
                              }}
                            >
                              {isTargetRecording ? (
                                <span style={{ color: "#5b9bd5", fontWeight: "bold", fontSize: "11px" }}>
                                  ...
                                </span>
                              ) : alt ? (
                                alt.split("+").map((key, keyIndex) => (
                                  <Kbd
                                    key={keyIndex}
                                    $hasConflict={conflictingShortcuts.has(alt)}
                                    $pairColor={pairColor}
                                    $keyColor={KEY_TOKEN_COLORS[key]}
                                  >
                                    {key}
                                  </Kbd>
                                ))
                              ) : (
                                <span style={{ color: pairColor, fontSize: "11px" }}>Empty</span>
                              )}
                            </ShortcutChip>
                            <PairSlotRemove
                              type="button"
                              title="Remove this paired slot"
                              onClick={(event) => {
                                event.stopPropagation();
                                const nextSource = [...sourceList];
                                const nextTarget = [...targetList];
                                nextSource.splice(idx, 1);
                                nextTarget.splice(idx, 1);
                                updatePairLists(pair.sourceId, pair.targetId, nextSource, nextTarget);
                              }}
                            >
                              ×
                            </PairSlotRemove>
                          </span>
                        );
                      })
                    )}
                    {isRecordingThisAction && recording.mode === "append" && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "2px" }}>
                        {list.length > 0 && <span style={{ color: "#888", fontSize: "10px" }}>or</span>}
                        <ListeningBadge>Listening...</ListeningBadge>
                      </span>
                    )}
                  </KeyContainer>
                  <OrButton
                    disabled={list.length >= MAX_PAIR_SLOTS}
                    onClick={() => {
                      if (sourceList.length >= MAX_PAIR_SLOTS) return;
                      updatePairLists(
                        pair.sourceId,
                        pair.targetId,
                        [...sourceList, ""],
                        [...targetList, ""]
                      );
                      setRecording({
                        actionId,
                        mode: "replaceIndex",
                        targetIndex: sourceList.length,
                      });
                    }}
                  >
                    OR
                  </OrButton>
                </KeyControls>
              </ActionRow>
            );
          };

          return (
            <PairSection key={pair.sourceId}>
              <PairHeader>
                <PairHint>{pair.hint}</PairHint>
              </PairHeader>
              {renderPairedRow(pair.sourceId, pair.sourceLabel, sourceList)}
              {renderPairedRow(pair.targetId, pair.targetLabel, targetList)}
            </PairSection>
          );
        })}

        <PairSection>
          <PairHint>
            Add pearl (<code>Ctrl²+P</code> by default) always creates a new pearl at the cursor.
            Pearl menu (<code>Ctrl²+Q</code> by default) opens a popup to jump to or delete pearls.
            These two shortcuts are not paired.
          </PairHint>
          {EDITOR_ACTIONS.filter((action) => PEARL_ACTION_IDS.has(action.id)).map((action) =>
            renderUnpairedRow(action, { colorKeys: false })
          )}
        </PairSection>

        {EDITOR_ACTIONS.filter(
          (action) => !PAIRED_ACTION_IDS.has(action.id) && !PEARL_ACTION_IDS.has(action.id)
        ).map((action) => renderUnpairedRow(action))}

        <FooterRow>
          <FooterButton
            primary
            disabled={conflictingShortcuts.size > 0}
            onClick={() => onSave(mergeEditorSetting({ preset, keybinds }))}
          >
            Save
          </FooterButton>
          <FooterButton onClick={onDismiss}>Cancel</FooterButton>
        </FooterRow>
      </ModalContent>
    </ModalOverlay>
  );
}