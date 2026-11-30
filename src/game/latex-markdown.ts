const SLOT = (index: number) => `\0GADTACMD${index}\0`;

function stashSegments(source: string, pattern: RegExp, slots: string[]) {
  return source.replace(pattern, (match) => {
    const token = SLOT(slots.length);
    slots.push(match);
    return token;
  });
}

export function normalizeTexDelimiters(source: string) {
  const slots: string[] = [];
  let text = source;
  text = stashSegments(text, /```[\s\S]*?```/g, slots);
  text = stashSegments(text, /~~~[\s\S]*?~~~/g, slots);
  text = stashSegments(text, /`[^`]*`/g, slots);
  text = stashSegments(text, /\$\$[\s\S]*?\$\$/g, slots);

  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_match, inner: string) => `$$${inner}$$`);
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_match, inner: string) => `$${inner}$`);

  return text.replace(/\0GADTACMD(\d+)\0/g, (_match, index: string) => slots[Number(index)] ?? "");
}
