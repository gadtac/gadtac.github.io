import { AESTHETICS_KEY, readAesthetics, writeAesthetics } from "./aesthetics";

export const ARCHIVE_KIND = "gadtac-browser-archive";
export const ARCHIVE_VERSION = 1;
const MAX_ARCHIVE_BYTES = 8_000_000;

export const ARCHIVE_GROUPS = [
  "aesthetics",
  "language",
  "font",
  "drafts",
  "editor",
  "widgets",
  "hints",
  "notices",
  "session",
  "other",
] as const;

export type ArchiveGroupId = (typeof ARCHIVE_GROUPS)[number];

export type BrowserArchive = {
  kind: typeof ARCHIVE_KIND;
  version: typeof ARCHIVE_VERSION;
  exportedAt: string;
  localStorage: Record<string, string>;
  sessionStorage: Record<string, string>;
};

export function archiveGroupOf(key: string, session = false): ArchiveGroupId | null {
  if (session) {
    if (key.startsWith("gadtac") || key.startsWith("gamma-view-")) return "session";
    return null;
  }
  if (key === AESTHETICS_KEY) return "aesthetics";
  if (key === "gadtac-language") return "language";
  if (key === "gadtac.reading-font.v1") return "font";
  if (
    key.startsWith("gadtac-editor-draft:") ||
    key.startsWith("gadtac-editor-progress:") ||
    key.startsWith("gadtac-board-drafts:")
  ) {
    return "drafts";
  }
  if (
    key === "gadtac-editor-shortcuts" ||
    key === "gadtac-editor-autopair" ||
    key.startsWith("gadtac-last-editor-work:")
  ) {
    return "editor";
  }
  if (key.startsWith("gadtac.desktop-widgets.v1")) return "widgets";
  if (key.startsWith("gadtac-local-hints:")) return "hints";
  if (key.startsWith("gadtac-notice-ok:")) return "notices";
  if (key.startsWith("gadtac") || key.startsWith("gamma-")) return "other";
  return null;
}

function readStore(store: Storage, session: boolean) {
  const entries: Record<string, string> = {};
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    if (!key || !archiveGroupOf(key, session)) continue;
    const value = store.getItem(key);
    if (typeof value === "string") entries[key] = value;
  }
  return entries;
}

export function collectBrowserEntries() {
  return {
    localStorage: readStore(window.localStorage, false),
    sessionStorage: readStore(window.sessionStorage, true),
  };
}

export function countGroups(entries: {
  localStorage: Record<string, string>;
  sessionStorage: Record<string, string>;
}) {
  const counts = Object.fromEntries(ARCHIVE_GROUPS.map((id) => [id, 0])) as Record<ArchiveGroupId, number>;
  for (const key of Object.keys(entries.localStorage)) {
    const group = archiveGroupOf(key, false);
    if (group) counts[group] += 1;
  }
  counts.session += Object.keys(entries.sessionStorage).length;
  return counts;
}

function pickEntries(entries: Record<string, string>, selected: ReadonlySet<ArchiveGroupId>, session: boolean) {
  const picked: Record<string, string> = {};
  for (const [key, value] of Object.entries(entries)) {
    const group = archiveGroupOf(key, session);
    if (group && selected.has(group)) picked[key] = value;
  }
  return picked;
}

export function downloadArchive(selected: ReadonlySet<ArchiveGroupId>) {
  const current = collectBrowserEntries();
  if (selected.has("aesthetics")) {
    current.localStorage[AESTHETICS_KEY] = JSON.stringify(readAesthetics());
  }
  const archive: BrowserArchive = {
    kind: ARCHIVE_KIND,
    version: ARCHIVE_VERSION,
    exportedAt: new Date().toISOString(),
    localStorage: pickEntries(current.localStorage, selected, false),
    sessionStorage: pickEntries(current.sessionStorage, selected, true),
  };
  const blob = new Blob([JSON.stringify(archive, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "gadtac-backup.json";
  anchor.click();
  URL.revokeObjectURL(url);
}

function stringRecord(value: unknown, session: boolean) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const entries: Record<string, string> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== "string") continue;
    if (!archiveGroupOf(key, session)) continue;
    entries[key] = item;
  }
  return entries;
}

export function parseArchive(text: string): BrowserArchive | null {
  if (text.length > MAX_ARCHIVE_BYTES) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const record = parsed as { kind?: unknown; version?: unknown; localStorage?: unknown; sessionStorage?: unknown };
  if (record.kind !== ARCHIVE_KIND || record.version !== ARCHIVE_VERSION) return null;
  return {
    kind: ARCHIVE_KIND,
    version: ARCHIVE_VERSION,
    exportedAt: "",
    localStorage: stringRecord(record.localStorage, false),
    sessionStorage: stringRecord(record.sessionStorage, true),
  };
}

export function applyArchive(archive: BrowserArchive, selected: ReadonlySet<ArchiveGroupId>) {
  const local = pickEntries(archive.localStorage, selected, false);
  const session = pickEntries(archive.sessionStorage, selected, true);
  for (const [key, value] of Object.entries(local)) window.localStorage.setItem(key, value);
  for (const [key, value] of Object.entries(session)) window.sessionStorage.setItem(key, value);
  if (selected.has("aesthetics") && local[AESTHETICS_KEY]) {
    writeAesthetics(readAesthetics());
  }
}
