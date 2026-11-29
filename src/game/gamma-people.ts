import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "../firebase";
import {
  normalizeRole,
  type GammaPerson,
  type GammaRole,
} from "./gammas";

export function peopleRef(gammaId: string) {
  return collection(db, "gammas", gammaId, "people");
}

export function personRef(gammaId: string, uid: string) {
  return doc(db, "gammas", gammaId, "people", uid);
}

export function peopleFromDocs(
  docs: { id: string; data: () => Record<string, unknown> }[]
): Record<string, GammaPerson> {
  const people: Record<string, GammaPerson> = {};
  docs.forEach((entry) => {
    const data = entry.data();
    people[entry.id] = {
      uid: entry.id,
      nickname: typeof data.nickname === "string" ? data.nickname : "user",
      role: normalizeRole(data.role),
      banned: data.banned === true,
    };
  });
  return people;
}

export async function loadPeople(gammaId: string): Promise<Record<string, GammaPerson>> {
  const snapshot = await getDocs(peopleRef(gammaId));
  return peopleFromDocs(snapshot.docs);
}

export async function joinGamma(gammaId: string, uid: string, nickname: string) {
  const existing = await getDoc(personRef(gammaId, uid));
  if (existing.exists()) {
    if (existing.data().banned === true) {
      throw new Error("You are banned from this Gamma.");
    }
    return;
  }

  const gamma = await getDoc(doc(db, "gammas", gammaId));
  const isOwnerAccount = gamma.data()?.ownerUID === uid;

  await setDoc(personRef(gammaId, uid), {
    uid,
    nickname,
    role: isOwnerAccount ? "owner" : "member",
    banned: false,
    joinedAt: new Date().toISOString(),
  });
}

export async function kickPerson(gammaId: string, uid: string) {
  await deleteDoc(personRef(gammaId, uid));
}

export async function setBanned(gammaId: string, uid: string, banned: boolean) {
  await updateDoc(personRef(gammaId, uid), banned ? { banned: true, role: "member" } : { banned: false });
}

export async function setRole(gammaId: string, uid: string, role: Exclude<GammaRole, "owner">) {
  await updateDoc(personRef(gammaId, uid), { role });
}
