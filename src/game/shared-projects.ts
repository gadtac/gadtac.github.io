import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { hasEditAccess, type ShareCollection } from "./edit-share";

export type ProjectKind = "notebook" | "list" | "spreadsheet" | "flashcard" | "localProblem";

export type PortfolioProject = {
  id: string;
  collection: ShareCollection;
  kind: ProjectKind;
  title: string;
  ownerId: string;
  linkAccess: boolean;
  access: "view" | "edit";
  shared: boolean;
};

function projectKind(value: unknown, collectionName: ShareCollection): ProjectKind {
  if (collectionName === "localProblems") return "localProblem";
  if (value === "list" || value === "spreadsheet" || value === "flashcard") return value;
  return "notebook";
}

function ownerIdOf(collectionName: ShareCollection, data: Record<string, unknown>) {
  if (collectionName === "localProblems") {
    return typeof data.ownerId === "string" ? data.ownerId : "";
  }
  if (typeof data.owner === "string" && data.owner) return data.owner;
  if (Array.isArray(data.authors) && typeof data.authors[0] === "string") return data.authors[0];
  return "";
}

function stringList(value: unknown) {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function rememberedKey(collectionName: ShareCollection, id: string) {
  return `${collectionName}_${id}`;
}

export async function rememberSharedProject(uid: string, project: PortfolioProject) {
  if (!uid || !project.ownerId || project.ownerId === uid) return null;
  const saved: PortfolioProject = { ...project, shared: true };
  await setDoc(
    doc(db, "users", uid, "sharedProjects", rememberedKey(project.collection, project.id)),
    {
      ...saved,
      resourceId: project.id,
      openedAt: new Date().toISOString(),
    },
    { merge: true }
  );
  return saved;
}

async function describeAccess(
  uid: string,
  collectionName: ShareCollection,
  id: string
): Promise<PortfolioProject | "gone"> {
  const snapshot = await getDoc(doc(db, collectionName, id));
  if (!snapshot.exists()) return "gone";
  const data = snapshot.data() as Record<string, unknown>;
  const ownerId = ownerIdOf(collectionName, data);
  if (!ownerId || ownerId === uid) return "gone";
  const readers = stringList(data.readers);
  const authors = stringList(data.authors);
  const linkAccess = data.linkAccess === true;
  const editor = await hasEditAccess(collectionName, id, uid);
  const canEdit = editor || authors.includes(uid);
  const canRead = linkAccess || readers.includes(uid) || canEdit;
  if (!canRead) return "gone";
  const titleValue = collectionName === "localProblems" ? data.title : data.title;
  const title = typeof titleValue === "string" && titleValue.trim() ? titleValue.trim() : id;
  return {
    id,
    collection: collectionName,
    kind: projectKind(data.kind, collectionName),
    title,
    ownerId,
    linkAccess,
    access: canEdit ? "edit" : "view",
    shared: true,
  };
}

export async function loadOwnedProjects(uid: string): Promise<PortfolioProject[]> {
  const notebooksRef = collection(db, "notebooks");
  const [owned, authored, localProblems] = await Promise.all([
    getDocs(query(notebooksRef, where("owner", "==", uid))),
    getDocs(query(notebooksRef, where("authors", "array-contains", uid))),
    getDocs(query(collection(db, "localProblems"), where("ownerId", "==", uid))),
  ]);
  const projects = new Map<string, PortfolioProject>();
  for (const entry of [...owned.docs, ...authored.docs]) {
    const data = entry.data() as Record<string, unknown>;
    if (ownerIdOf("notebooks", data) !== uid) continue;
    const title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : "(Untitled)";
    projects.set(`notebooks_${entry.id}`, {
      id: entry.id,
      collection: "notebooks",
      kind: projectKind(data.kind, "notebooks"),
      title,
      ownerId: uid,
      linkAccess: data.linkAccess === true,
      access: "edit",
      shared: false,
    });
  }
  for (const entry of localProblems.docs) {
    const data = entry.data() as Record<string, unknown>;
    const title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : entry.id;
    projects.set(`localProblems_${entry.id}`, {
      id: entry.id,
      collection: "localProblems",
      kind: "localProblem",
      title,
      ownerId: uid,
      linkAccess: data.linkAccess === true,
      access: "edit",
      shared: false,
    });
  }
  return [...projects.values()].sort((left, right) => left.title.localeCompare(right.title));
}

export async function loadVisibleSharedProjects(uid: string): Promise<PortfolioProject[]> {
  const notebooksRef = collection(db, "notebooks");
  const [rememberedSnap, readerNotebooks, authorNotebooks, readerProblems] = await Promise.all([
    getDocs(collection(db, "users", uid, "sharedProjects")),
    getDocs(query(notebooksRef, where("readers", "array-contains", uid))),
    getDocs(query(notebooksRef, where("authors", "array-contains", uid))),
    getDocs(query(collection(db, "localProblems"), where("readers", "array-contains", uid))),
  ]);

  const candidates = new Map<string, { collection: ShareCollection; id: string }>();
  const add = (collectionName: ShareCollection, id: string) => {
    if (id) candidates.set(rememberedKey(collectionName, id), { collection: collectionName, id });
  };
  for (const entry of [...readerNotebooks.docs, ...authorNotebooks.docs]) add("notebooks", entry.id);
  for (const entry of readerProblems.docs) add("localProblems", entry.id);
  for (const entry of rememberedSnap.docs) {
    const data = entry.data() as Record<string, unknown>;
    const collectionName = data.collection === "localProblems" ? "localProblems" : "notebooks";
    const id = typeof data.resourceId === "string" ? data.resourceId : "";
    add(collectionName, id);
  }

  const rememberedIds = new Set(rememberedSnap.docs.map((entry) => entry.id));
  const checked = await Promise.all(
    [...candidates.values()].map(async (candidate) => {
      const key = rememberedKey(candidate.collection, candidate.id);
      try {
        const result = await describeAccess(uid, candidate.collection, candidate.id);
        if (result === "gone") {
          if (rememberedIds.has(key)) {
            await deleteDoc(doc(db, "users", uid, "sharedProjects", key));
          }
          return null;
        }
        return result;
      } catch (error) {
        console.error("Could not check shared project access:", error);
        return null;
      }
    })
  );

  const unique = new Map<string, PortfolioProject>();
  for (const project of checked) {
    if (project) unique.set(rememberedKey(project.collection, project.id), project);
  }
  return [...unique.values()].sort((left, right) => left.title.localeCompare(right.title));
}
