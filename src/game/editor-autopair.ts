const STORAGE_KEY = "gadtac-editor-autopair";

const BRACKET_PAIRS: Record<string, string> = {
  "(": ")",
  "[": "]",
  "{": "}",
};

export type AutoPairEdit = {
  value: string;
  selectionStart: number;
  selectionEnd: number;
};

export function readAutoPairEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function writeAutoPairEnabled(enabled: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Private mode can reject storage; the in-memory toggle still works.
  }
}

function backslashIsEscaped(value: string, index: number) {
  let slashes = 0;
  for (let i = index - 1; i >= 0 && value[i] === "\\"; i -= 1) slashes += 1;
  return slashes % 2 === 1;
}

function bareBackslashBefore(value: string, index: number) {
  return index > 0 && value[index - 1] === "\\" && !backslashIsEscaped(value, index - 1);
}

function depthBefore(value: string, cursor: number, open: string, close: string) {
  let depth = 0;
  for (let i = 0; i < cursor; i += 1) {
    if (open.length > 1 && value.startsWith(open, i)) {
      depth += 1;
      i += open.length - 1;
      continue;
    }
    if (close.length > 1 && value.startsWith(close, i) && depth > 0) {
      depth -= 1;
      i += close.length - 1;
      continue;
    }
    if (value[i] === "\\") {
      i += 1;
      continue;
    }
    if (value[i] === open) depth += 1;
    else if (value[i] === close && depth > 0) depth -= 1;
  }
  return depth;
}

function countDollars(value: string, cursor: number) {
  let count = 0;
  for (let i = 0; i < cursor; i += 1) {
    if (value[i] === "\\") {
      i += 1;
      continue;
    }
    if (value[i] === "$") count += 1;
  }
  return count;
}

function withInsert(
  value: string,
  start: number,
  end: number,
  insert: string,
  selectionStart: number,
  selectionEnd: number
): AutoPairEdit {
  return {
    value: value.slice(0, start) + insert + value.slice(end),
    selectionStart,
    selectionEnd,
  };
}

function autoPairBackspace(value: string, start: number, end: number): AutoPairEdit | null {
  if (start !== end || start === 0) return null;
  const texPairs = [
    ["\\(", "\\)"],
    ["\\[", "\\]"],
  ];
  for (const [open, close] of texPairs) {
    if (
      value.slice(start - open.length, start) === open &&
      value.startsWith(close, start) &&
      !backslashIsEscaped(value, start - open.length)
    ) {
      const next = start - open.length;
      return {
        value: value.slice(0, next) + value.slice(start + close.length),
        selectionStart: next,
        selectionEnd: next,
      };
    }
  }
  const pairs: Record<string, string> = { ...BRACKET_PAIRS, $: "$" };
  const prev = value[start - 1];
  const next = value[start];
  if (!pairs[prev] || pairs[prev] !== next) return null;
  if (prev === "$" && backslashIsEscaped(value, start - 1)) return null;
  return {
    value: value.slice(0, start - 1) + value.slice(start + 1),
    selectionStart: start - 1,
    selectionEnd: start - 1,
  };
}

export function autoPairEdit(
  value: string,
  start: number,
  end: number,
  key: string
): AutoPairEdit | null {
  if (key === "Backspace") return autoPairBackspace(value, start, end);
  if (key.length !== 1) return null;

  if (start === end && (key === ")" || key === "]" || key === "}")) {
    const open = key === ")" ? "(" : key === "]" ? "[" : "{";
    const texOpen = `\\${open}`;
    const texClose = `\\${key}`;
    if (
      (open === "(" || open === "[") &&
      value.startsWith(texClose, start) &&
      !backslashIsEscaped(value, start) &&
      depthBefore(value, start, texOpen, texClose) > 0
    ) {
      return { value, selectionStart: start + texClose.length, selectionEnd: start + texClose.length };
    }
    if (value[start] === key && depthBefore(value, start, open, key) > 0) {
      return { value, selectionStart: start + 1, selectionEnd: start + 1 };
    }
    return null;
  }

  if (key === "$") {
    const selected = value.slice(start, end);
    if (start !== end) {
      return withInsert(value, start, end, `$${selected}$`, start + 1, end + 1);
    }
    const inside = countDollars(value, start) % 2 === 1;
    if (inside && value[start] === "$") {
      return { value, selectionStart: start + 1, selectionEnd: start + 1 };
    }
    if (inside) return withInsert(value, start, end, "$", start + 1, start + 1);
    return withInsert(value, start, end, "$$", start + 1, start + 1);
  }

  const close = BRACKET_PAIRS[key];
  if (!close) return null;
  const tex = (key === "(" || key === "[") && bareBackslashBefore(value, start);
  const closer = tex ? `\\${close}` : close;
  const selected = value.slice(start, end);
  return withInsert(value, start, end, key + selected + closer, start + 1, start + 1 + selected.length);
}
