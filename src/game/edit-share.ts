import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
} from "firebase/firestore";
import { db } from "../firebase";
import { getUserDocument } from "../user-document";

export type ShareCollection = "notebooks" | "localProblems" | "courses" | "problemSets";

export function randomEditToken() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function getOrCreateEditToken(kind: ShareCollection, id: string) {
  const tokensRef = collection(db, kind, id, "editTokens");
  const existing = await getDocs(query(tokensRef, limit(1)));
  if (!existing.empty) return existing.docs[0].id;
  const token = randomEditToken();
  await setDoc(doc(tokensRef, token), { createdAt: new Date().toISOString() });
  return token;
}

export async function claimEditAccess(
  kind: ShareCollection,
  id: string,
  uid: string,
  token: string
) {
  const tokenSnap = await getDoc(doc(db, kind, id, "editTokens", token));
  if (!tokenSnap.exists()) {
    throw new Error("This edit link is not valid.");
  }
  let nickname = "";
  try {
    const userDoc = await getUserDocument(uid);
    const value = userDoc?.data()?.nickname;
    if (typeof value === "string") nickname = value.trim();
  } catch {
    nickname = "";
  }
  await setDoc(
    doc(db, kind, id, "editors", uid),
    {
      token,
      joinedAt: new Date().toISOString(),
      ...(nickname ? { nickname } : {}),
    },
    { merge: true }
  );
}

export async function hasEditAccess(kind: ShareCollection, id: string, uid: string) {
  const snapshot = await getDoc(doc(db, kind, id, "editors", uid));
  return snapshot.exists();
}

export type SharedEditor = {
  uid: string;
  nickname: string;
};

export async function listEditors(kind: ShareCollection, id: string): Promise<SharedEditor[]> {
  const snapshot = await getDocs(collection(db, kind, id, "editors"));
  return snapshot.docs.map((entry) => ({
    uid: entry.id,
    nickname: typeof entry.data().nickname === "string" ? entry.data().nickname : "",
  }));
}

export async function grantEditorAccess(
  kind: ShareCollection,
  id: string,
  uid: string,
  nickname: string
) {
  await setDoc(
    doc(db, kind, id, "editors", uid),
    {
      nickname,
      grantedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function revokeEditorAccess(kind: ShareCollection, id: string, uid: string) {
  await deleteDoc(doc(db, kind, id, "editors", uid));
}

export async function copyText(value: string) {
  await navigator.clipboard.writeText(value);
}
