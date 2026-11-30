import { arrayUnion, updateDoc, type DocumentReference } from "firebase/firestore";

export type ReadReceiptStatus = "loading" | "unset" | "on" | "off";

export function parseReadReceipts(value: unknown): boolean | null {
  if (value === true) return true;
  if (value === false) return false;
  return null;
}

export function readerCount(readBy: string[] | undefined, authorId: string) {
  return (readBy ?? []).filter((uid) => uid && uid !== authorId).length;
}

export function parseReadBy(value: unknown) {
  if (!Array.isArray(value)) return [] as string[];
  return value.filter((uid): uid is string => typeof uid === "string" && uid.length > 0);
}

export async function markDocumentsRead(
  refs: DocumentReference[],
  uid: string
) {
  if (!uid || refs.length === 0) return;
  await Promise.all(
    refs.map((ref) =>
      updateDoc(ref, { readBy: arrayUnion(uid) }).catch((error) => {
        console.error("Could not mark message as read.", error);
      })
    )
  );
}
