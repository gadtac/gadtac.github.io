import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  type DocumentData,
  type DocumentSnapshot,
} from "firebase/firestore";
import { db } from "./firebase";

export const userDocumentRef = (uid: string) => doc(db, "users", uid);

export async function getUserDocument(
  uid: string
): Promise<DocumentSnapshot<DocumentData> | null> {
  const directSnapshot = await getDoc(userDocumentRef(uid));

  if (directSnapshot.exists()) {
    return directSnapshot;
  }

  const legacySnapshot = await getDocs(
    query(collection(db, "users"), where("id", "==", uid))
  );

  return legacySnapshot.docs[0] ?? null;
}

// Firestore rules that use get(/users/{uid}) cannot fall back to a legacy
// document ID. Create a UID-keyed copy without deleting the existing document.
export async function ensureUserDocumentAtUid(uid: string) {
  const directSnapshot = await getDoc(userDocumentRef(uid));

  if (directSnapshot.exists()) {
    return directSnapshot.ref;
  }

  const legacySnapshot = await getDocs(
    query(collection(db, "users"), where("id", "==", uid))
  );
  const legacyDocument = legacySnapshot.docs[0];

  if (!legacyDocument) {
    return null;
  }

  await setDoc(userDocumentRef(uid), {
    ...legacyDocument.data(),
    id: uid,
  });

  return userDocumentRef(uid);
}

export async function migrateUserDocument(uid: string) {
  const directSnapshot = await getDoc(userDocumentRef(uid));

  if (directSnapshot.exists()) {
    return directSnapshot.ref;
  }

  const legacySnapshot = await getDocs(
    query(collection(db, "users"), where("id", "==", uid))
  );
  const legacyDocument = legacySnapshot.docs[0];

  if (!legacyDocument) {
    return null;
  }

  await setDoc(userDocumentRef(uid), {
    ...legacyDocument.data(),
    id: uid,
  });
  await deleteDoc(legacyDocument.ref);

  return userDocumentRef(uid);
}
