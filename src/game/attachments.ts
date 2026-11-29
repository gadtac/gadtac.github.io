export type Attachment = {
  name: string;
  url: string;
  path: string;
  contentType: string;
  size: number;
};

export function parseAttachments(value: unknown): Attachment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Record<string, unknown>;
    if (
      typeof item.name !== "string" ||
      typeof item.url !== "string" ||
      typeof item.path !== "string" ||
      typeof item.contentType !== "string" ||
      typeof item.size !== "number"
    ) {
      return [];
    }
    return [
      {
        name: item.name,
        url: item.url,
        path: item.path,
        contentType: item.contentType,
        size: item.size,
      },
    ];
  });
}

export function isImageAttachment(attachment: Attachment) {
  return attachment.contentType.startsWith("image/") || /\.(png|jpe?g|gif|webp)$/i.test(attachment.name);
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
