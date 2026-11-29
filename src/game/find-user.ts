import {
  collection,
  query,
  where,
  getDocs,
  type DocumentSnapshot,
  type DocumentData,
} from "firebase/firestore";
import { db } from "../firebase";
import { getUserDocument } from "../user-document";

export function userUidFromDoc(snapshot: DocumentSnapshot<DocumentData>): string {
  const data = snapshot.data();
  if (typeof data?.id === "string" && data.id.trim()) return data.id.trim();
  return snapshot.id;
}

export async function findUserDocByIdentifier(raw: string) {
  const value = raw.trim();
  if (!value) return null;

  const usersRef = collection(db, "users");

  if (value.includes("@")) {
    const lowered = value.toLowerCase();
    const exact = await getDocs(query(usersRef, where("email", "==", lowered)));
    if (!exact.empty) return exact.docs[0];
    if (lowered !== value) {
      const original = await getDocs(query(usersRef, where("email", "==", value)));
      if (!original.empty) return original.docs[0];
    }
    return null;
  }

  const byNickname = await getDocs(query(usersRef, where("nickname", "==", value)));
  if (!byNickname.empty) return byNickname.docs[0];

  const byUid = await getUserDocument(value);
  return byUid?.exists() ? byUid : null;
}
