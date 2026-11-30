export function firebaseErrorCode(err: unknown): string {
  if (typeof err !== "object" || !err || !("code" in err)) return "";
  const code = (err as { code: unknown }).code;
  return typeof code === "string" ? code : "";
}

export function firebaseErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  return String(err ?? "");
}
