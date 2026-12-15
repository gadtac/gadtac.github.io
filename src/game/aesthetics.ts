export const AESTHETICS_KEY = "gadtac-aesthetics";

export const DAWN_PAINT =
  "radial-gradient(circle at top center, rgba(26, 115, 232, 0.08), transparent 28%), linear-gradient(180deg, #060b17 0%, #09121f 100%)";
export const DAWN_BASE = "#060b17";
export const CHALKBOARD_PAINT = "rgb(0, 57, 32)";
export const MANUSCRIPT_PAINT = "#1e1e1e";
export const TOPBAR_PAINT = "#2c3e50";
export const ACCENT_PAINT = "#1d9bf0";
export const TEXT_PAINT = "#ffffff";
export const MUTED_PAINT = "#9aa4af";
export const LINK_PAINT = "#7ec8ff";

export const AESTHETIC_SLOTS = [
  "dawn",
  "chalkboard",
  "manuscript",
  "topbar",
  "accent",
  "text",
  "muted",
  "link",
] as const;
export const AESTHETIC_COLOR_SLOTS = new Set<AestheticSlotId>(["accent", "text", "muted", "link"]);
export type AestheticSlotId = (typeof AESTHETIC_SLOTS)[number];
export type AestheticMode = "preset" | "color" | "gradient" | "image";

export type AestheticSlot = {
  mode: AestheticMode;
  value: string;
};

export type AestheticMessages = {
  loading: string;
};

export type NamedAesthetic = {
  id: string;
  name: string;
  slots: Partial<Record<AestheticSlotId, AestheticSlot>>;
};

export type IpTimePair = {
  id: string;
  ip: string;
  time: string;
};

export type AestheticRule = {
  id: string;
  name: string;
  themeId: string;
  pairs: IpTimePair[];
};

export type AestheticTheme = {
  version: 1;
  slots: Partial<Record<AestheticSlotId, AestheticSlot>>;
  messages: AestheticMessages;
  themes: NamedAesthetic[];
  rules: AestheticRule[];
};

export const DEFAULT_LOADING_MESSAGE = "Hang on a bit...";

const PRESET: Record<AestheticSlotId, string> = {
  dawn: DAWN_PAINT,
  chalkboard: CHALKBOARD_PAINT,
  manuscript: MANUSCRIPT_PAINT,
  topbar: TOPBAR_PAINT,
  accent: ACCENT_PAINT,
  text: TEXT_PAINT,
  muted: MUTED_PAINT,
  link: LINK_PAINT,
};

export const AESTHETIC_COLOR_SEED: Record<AestheticSlotId, string> = {
  dawn: DAWN_BASE,
  chalkboard: "#003920",
  manuscript: MANUSCRIPT_PAINT,
  topbar: TOPBAR_PAINT,
  accent: ACCENT_PAINT,
  text: TEXT_PAINT,
  muted: MUTED_PAINT,
  link: LINK_PAINT,
};

const EMPTY: AestheticTheme = {
  version: 1,
  slots: {},
  messages: { loading: DEFAULT_LOADING_MESSAGE },
  themes: [],
  rules: [],
};

export function newAestheticId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isSlotId(value: string): value is AestheticSlotId {
  return (AESTHETIC_SLOTS as readonly string[]).includes(value);
}

export function isSafeColor(value: string) {
  const color = value.trim();
  return (
    /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(color) ||
    /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(?:0|1|0?\.\d+)\s*)?\)$/.test(color) ||
    /^hsla?\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*(,\s*(?:0|1|0?\.\d+)\s*)?\)$/.test(color)
  );
}

export function isSafeGradient(value: string) {
  const gradient = value.trim();
  if (gradient.length < 12 || gradient.length > 600) return false;
  if (!/^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.test(gradient)) return false;
  if (/[;{}]|url\s*\(|expression|@import|\\/i.test(gradient)) return false;
  return /^[a-zA-Z0-9\s(),.%#+\-_/]+$/.test(gradient);
}

export function isSafeImage(value: string) {
  return (
    value.length > 32 &&
    value.length <= 900_000 &&
    /^data:image\/(?:png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(value)
  );
}

function slotOf(raw: unknown): AestheticSlot | null {
  if (!raw || typeof raw !== "object") return null;
  const mode = (raw as { mode?: unknown }).mode;
  const value = (raw as { value?: unknown }).value;
  if (mode !== "preset" && mode !== "color" && mode !== "gradient" && mode !== "image") return null;
  if (typeof value !== "string") return null;
  return { mode, value };
}

function slotsOf(raw: unknown) {
  const slots: AestheticTheme["slots"] = {};
  if (!raw || typeof raw !== "object") return slots;
  for (const [key, value] of Object.entries(raw)) {
    if (!isSlotId(key)) continue;
    const slot = slotOf(value);
    if (slot) slots[key] = slot;
  }
  return slots;
}

function themesOf(raw: unknown): NamedAesthetic[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as { id?: unknown; name?: unknown; slots?: unknown };
    if (typeof record.id !== "string" || !record.id) return [];
    return [{
      id: record.id,
      name: typeof record.name === "string" && record.name.trim() ? record.name : "My Theme",
      slots: slotsOf(record.slots),
    }];
  });
}

function rulesOf(raw: unknown): AestheticRule[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as { id?: unknown; name?: unknown; themeId?: unknown; pairs?: unknown };
    if (typeof record.id !== "string" || typeof record.themeId !== "string") return [];
    const pairs = Array.isArray(record.pairs)
      ? record.pairs.flatMap((pair) => {
          if (!pair || typeof pair !== "object") return [];
          const item = pair as { id?: unknown; ip?: unknown; time?: unknown };
          if (typeof item.id !== "string") return [];
          return [{
            id: item.id,
            ip: typeof item.ip === "string" ? item.ip : "",
            time: typeof item.time === "string" ? item.time : "",
          }];
        })
      : [];
    return [{
      id: record.id,
      name: typeof record.name === "string" ? record.name : "",
      themeId: record.themeId,
      pairs,
    }];
  });
}

export function readAesthetics(): AestheticTheme {
  try {
    const raw = window.localStorage.getItem(AESTHETICS_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as {
      slots?: unknown;
      messages?: { loading?: unknown };
      themes?: unknown;
      rules?: unknown;
    };
    if (!parsed || typeof parsed !== "object") return EMPTY;
    const loading = parsed.messages && typeof parsed.messages.loading === "string"
      ? parsed.messages.loading
      : DEFAULT_LOADING_MESSAGE;
    return {
      version: 1,
      slots: slotsOf(parsed.slots),
      messages: { loading },
      themes: themesOf(parsed.themes),
      rules: rulesOf(parsed.rules),
    };
  } catch (error) {
    console.error("Could not read aesthetics:", error);
    return EMPTY;
  }
}

const aestheticsListeners = new Set<() => void>();

export function subscribeAesthetics(listener: () => void) {
  aestheticsListeners.add(listener);
  return () => {
    aestheticsListeners.delete(listener);
  };
}

export function writeAesthetics(partial: Partial<AestheticTheme>) {
  const current = readAesthetics();
  const next: AestheticTheme = {
    version: 1,
    slots: partial.slots ?? current.slots,
    messages: partial.messages ?? current.messages,
    themes: partial.themes ?? current.themes,
    rules: partial.rules ?? current.rules,
  };
  window.localStorage.setItem(AESTHETICS_KEY, JSON.stringify(next));
  applyActiveAesthetics(next);
  aestheticsListeners.forEach((listener) => listener());
  return next;
}

export function loadingMessage() {
  const message = readAesthetics().messages.loading.trim();
  return message || DEFAULT_LOADING_MESSAGE;
}

export function paintOf(id: AestheticSlotId, theme = readAesthetics()) {
  const slot = theme.slots[id];
  if (!slot || slot.mode === "preset") return PRESET[id];
  if (slot.mode === "color" && isSafeColor(slot.value)) return slot.value.trim();
  if (slot.mode === "gradient" && !AESTHETIC_COLOR_SLOTS.has(id) && isSafeGradient(slot.value)) return slot.value.trim();
  if (slot.mode === "image" && !AESTHETIC_COLOR_SLOTS.has(id) && isSafeImage(slot.value)) {
    return `url("${slot.value}") center / cover no-repeat`;
  }
  return PRESET[id];
}

function dawnBase(theme: AestheticTheme) {
  const slot = theme.slots.dawn;
  if (slot?.mode === "color" && isSafeColor(slot.value)) return slot.value.trim();
  const paint = paintOf("dawn", theme);
  const hexes = paint.match(/#[0-9a-fA-F]{6}\b/g);
  return hexes?.[hexes.length - 1] || DAWN_BASE;
}

export function applyAesthetics(theme = readAesthetics()) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--site-background", paintOf("dawn", theme));
  root.style.setProperty("--site-background-color", dawnBase(theme));
  root.style.setProperty("--chalkboard-background", paintOf("chalkboard", theme));
  root.style.setProperty("--editor-ink", paintOf("manuscript", theme));
  root.style.setProperty("--topbar-background", paintOf("topbar", theme));
  root.style.setProperty("--gadtac-accent", paintOf("accent", theme));
  root.style.setProperty("--gadtac-text", paintOf("text", theme));
  root.style.setProperty("--gadtac-muted", paintOf("muted", theme));
  root.style.setProperty("--gadtac-link", paintOf("link", theme));
}

export async function readAestheticImage(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("type");
  const bitmap = await createImageBitmap(file);
  const maxEdge = 1600;
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const url = canvas.toDataURL("image/jpeg", 0.82);
  if (!isSafeImage(url)) throw new Error("large");
  return url;
}

function minutesOf(hour: number, minute: number) {
  if (hour === 24 && minute === 0) return 0;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

function timeWindow(pattern: string) {
  const text = pattern.trim();
  if (!text) return null;
  const range = text.match(/^(\d{1,2}):(\d{2})\s*[-~]\s*(\d{1,2}):(\d{2})$/);
  if (range) {
    const start = minutesOf(Number(range[1]), Number(range[2]));
    const end = minutesOf(Number(range[3]), Number(range[4]));
    if (start == null || end == null) return null;
    return { start, end };
  }
  const single = text.match(/^(\d{1,2}):(\d{2})$/);
  if (!single) return null;
  const minute = minutesOf(Number(single[1]), Number(single[2]));
  if (minute == null) return null;
  return { start: minute, end: minute };
}

export function pairMatches(pair: IpTimePair, ip: string, now: Date) {
  const wantedIp = pair.ip.trim();
  const timeText = pair.time.trim();
  const window = timeWindow(timeText);
  if (!wantedIp && !timeText) return false;
  if (timeText && !window) return false;
  if (wantedIp && !ip.startsWith(wantedIp)) return false;
  if (!window) return true;
  const minute = now.getHours() * 60 + now.getMinutes();
  if (window.start <= window.end) return minute >= window.start && minute <= window.end;
  return minute >= window.start || minute <= window.end;
}

export function matchingRule(theme: AestheticTheme, ip: string, now = new Date()) {
  return theme.rules.find((rule) => {
    if (!theme.themes.some((item) => item.id === rule.themeId)) return false;
    return rule.pairs.some((pair) => pairMatches(pair, ip, now));
  }) || null;
}

let observedIp = "";

export function observedAddress() {
  return observedIp;
}

export function applyActiveAesthetics(theme = readAesthetics(), ip = observedIp, now = new Date()) {
  const rule = matchingRule(theme, ip, now);
  const named = rule ? theme.themes.find((item) => item.id === rule.themeId) : null;
  applyAesthetics(named ? { ...theme, slots: named.slots } : theme);
  return rule;
}

export function rememberAddress(ip: string) {
  observedIp = ip.trim();
  applyActiveAesthetics();
}

export async function resolveObservedAddress() {
  if (observedIp) return observedIp;
  try {
    const response = await fetch("https://api.ipify.org?format=json");
    const body = (await response.json()) as { ip?: unknown };
    if (typeof body.ip === "string" && body.ip.trim()) {
      rememberAddress(body.ip);
      return observedIp;
    }
  } catch {
    return "";
  }
  return "";
}

export function watchAestheticConditions() {
  applyActiveAesthetics();
  const refreshAddress = () => {
    void fetch("https://api.ipify.org?format=json")
      .then((response) => response.json())
      .then((body: { ip?: unknown }) => {
        if (typeof body.ip === "string") rememberAddress(body.ip);
      })
      .catch(() => undefined);
  };
  refreshAddress();
  const timer = window.setInterval(() => applyActiveAesthetics(), 30_000);
  return () => window.clearInterval(timer);
}
