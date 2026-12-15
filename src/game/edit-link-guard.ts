export const LARGE_PUBLIC_ROOM = 100;

export function textHasEditLink(text: string) {
  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    decoded = text;
  }
  return /(?:[?&#]|%3f|%26)edit(?:=|%3d)/i.test(`${text}\n${decoded}`);
}

const acceptedEditLinks = new Set<string>();

export function clipboardText(data: DataTransfer | null) {
  if (!data) return "";
  return [data.getData("text/plain"), data.getData("text/uri-list"), data.getData("text/html")].join("\n");
}

function editLinkPieces(text: string) {
  const found = text.match(/(?:https?:\/\/|\/)[^\s<>"')]+/gi) || [];
  const pieces = found.filter((piece) => textHasEditLink(piece));
  return pieces.length > 0 ? pieces : [text];
}

export function rejectEditLink(text: string, warning: string) {
  if (!textHasEditLink(text)) return false;
  const pending = editLinkPieces(text).filter((piece) => !acceptedEditLinks.has(piece));
  if (pending.length === 0) return false;
  if (!window.confirm(warning)) return true;
  pending.forEach((piece) => acceptedEditLinks.add(piece));
  return false;
}

export function rejectEditLinkPaste(
  event: { clipboardData: DataTransfer | null; preventDefault: () => void },
  warning: string
) {
  if (rejectEditLink(clipboardText(event.clipboardData), warning)) event.preventDefault();
}
