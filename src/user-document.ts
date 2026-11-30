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
import { auth, db } from "./firebase";

export const userDocumentRef = (uid: string) => doc(db, "users", uid);

async function readUserByUid(uid: string) {
  const directSnapshot = await getDoc(userDocumentRef(uid));
  if (directSnapshot.exists()) return directSnapshot;
  const legacySnapshot = await getDocs(
    query(collection(db, "users"), where("id", "==", uid))
  );
  return legacySnapshot.docs[0] ?? null;
}

export async function getUserDocument(
  uid: string
): Promise<DocumentSnapshot<DocumentData> | null> {
  if (!uid) return null;
  await auth.authStateReady();

  try {
    return await readUserByUid(uid);
  } catch (error) {
    console.error("Error reading users/" + uid, error);
    await new Promise((resolve) => window.setTimeout(resolve, 300));
    return await readUserByUid(uid);
  }
}

export async function getAuthUserDocument(user: {
  uid: string;
  email?: string | null;
}) {
  const byUid = await getUserDocument(user.uid);
  if (byUid) return byUid;

  const email = user.email?.trim().toLowerCase();
  if (!email) return null;

  const byEmail = await getDocs(
    query(collection(db, "users"), where("email", "==", email))
  );
  if (!byEmail.empty) return byEmail.docs[0];

  const byOriginal = await getDocs(
    query(collection(db, "users"), where("email", "==", user.email?.trim()))
  );
  return byOriginal.docs[0] ?? null;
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
