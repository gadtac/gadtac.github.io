import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "../firebase";
import { getUserDocument } from "../user-document";
import { nicknameFromUserData } from "./user-label";

export async function openOrCreateDirectMessage(args: {
  currentUid: string;
  otherUid: string;
}) {
  const { currentUid, otherUid } = args;
  if (!currentUid || !otherUid || currentUid === otherUid) {
    throw new Error("invalid-dm");
  }

  const currentDoc = await getUserDocument(currentUid);
  if (!currentDoc) throw new Error("user-not-found");
  const currentData = currentDoc.data();
  const friends: string[] = Array.isArray(currentData?.friends)
    ? currentData.friends
    : [];
  if (!friends.includes(otherUid)) {
    throw new Error("not-friends");
  }

  const otherDoc = await getUserDocument(otherUid);
  const currentName = nicknameFromUserData(currentData);
  const otherName = nicknameFromUserData(otherDoc?.data());

  const snapshot = await getDocs(
    query(collection(db, "monoids"), where("members", "array-contains", currentUid))
  );

  const existing = snapshot.docs.find((entry) => {
    const data = entry.data();
    if (data.dm !== true) return false;
    const members = Array.isArray(data.members) ? data.members : [];
    return members.length === 2 && members.includes(currentUid) && members.includes(otherUid);
  });

  if (existing) return existing.id;

  const monoidRef = doc(collection(db, "monoids"));
  const chatRef = doc(collection(db, "chats"));
  const batch = writeBatch(db);
  batch.set(monoidRef, {
    name: `${currentName}, ${otherName}`,
    members: [otherUid, currentUid],
    dm: true,
    createdAt: serverTimestamp(),
    createdBy: currentUid,
    systemApproved: true,
  });
  batch.set(chatRef, {
    monoidId: monoidRef.id,
    members: [otherUid, currentUid],
    createdAt: serverTimestamp(),
    createdBy: currentUid,
    lastMessage: null,
    type: "dm",
    systemApproved: true,
  });
  await batch.commit();
  return monoidRef.id;
}
