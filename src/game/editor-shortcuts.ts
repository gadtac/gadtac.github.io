export type EditorShortcut = {
  id: string;
  shortcut: string;
  context: string;
};

const STORAGE_KEY = "gadtac-editor-shortcuts";

function cleanShortcut(value: string) {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function readEditorShortcuts(): EditorShortcut[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const data = entry as Partial<EditorShortcut>;
      const shortcut = typeof data.shortcut === "string" ? cleanShortcut(data.shortcut) : "";
      const context = typeof data.context === "string" ? data.context.replace(/\r\n/g, "\n") : "";
      if (!shortcut || !context.trim() || !data.id) return [];
      return [{ id: String(data.id), shortcut, context }];
    });
  } catch {
    return [];
  }
}

export function writeEditorShortcuts(shortcuts: EditorShortcut[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(shortcuts));
}

export function newEditorShortcutId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function matchEditorShortcut(
  value: string,
  caret: number,
  shortcuts: EditorShortcut[]
) {
  const before = value.slice(0, caret);
  const ordered = [...shortcuts].sort((left, right) => right.shortcut.length - left.shortcut.length);
  for (const item of ordered) {
    if (!before.endsWith(item.shortcut)) continue;
    const start = caret - item.shortcut.length;
    const previous = start === 0 ? "" : before[start - 1];
    if (previous && !/\s/.test(previous)) continue;
    return { item, start };
  }
  return null;
}
