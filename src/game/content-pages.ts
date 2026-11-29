import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  type DocumentData,
} from "firebase/firestore";
import { db } from "../firebase";

export type ContentKind = "announcement" | "blog";

export interface ContentPage {
  id: string;
  kind: ContentKind;
  title: string;
  summary: string;
  body: string;
  authorId: string;
  createdAt: Timestamp | null;
}

function toContentPage(id: string, data: DocumentData): ContentPage {
  if (
    (data.kind !== "announcement" && data.kind !== "blog") ||
    typeof data.title !== "string" ||
    typeof data.body !== "string" ||
    typeof data.authorId !== "string"
  ) {
    throw new Error(`Content page "${id}" has invalid data.`);
  }

  return {
    id,
    kind: data.kind,
    title: data.title,
    summary: typeof data.summary === "string" ? data.summary : "",
    body: data.body,
    authorId: data.authorId,
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
  };
}

export async function listContentPages(): Promise<ContentPage[]> {
  const snapshot = await getDocs(collection(db, "contentPages"));
  return snapshot.docs
    .map((page) => toContentPage(page.id, page.data()))
    .sort((left, right) => {
      const leftTime = left.createdAt?.toMillis() ?? 0;
      const rightTime = right.createdAt?.toMillis() ?? 0;
      return rightTime - leftTime;
    });
}

export async function listPublishedContentPages(): Promise<ContentPage[]> {
  const snapshot = await getDocs(
    query(collection(db, "contentPages"), where("status", "==", "published"))
  );
  return snapshot.docs
    .map((page) => toContentPage(page.id, page.data()))
    .sort((left, right) => {
      const leftTime = left.createdAt?.toMillis() ?? 0;
      const rightTime = right.createdAt?.toMillis() ?? 0;
      return rightTime - leftTime;
    });
}

export async function getPublishedContentPage(
  id: string,
  kind: ContentKind
): Promise<ContentPage | null> {
  const snapshot = await getDoc(doc(db, "contentPages", id));
  if (!snapshot.exists() || snapshot.data().status !== "published") return null;

  const page = toContentPage(snapshot.id, snapshot.data());
  return page.kind === kind ? page : null;
}

export async function createContentPage({
  kind,
  title,
  summary,
  body,
  authorId,
}: {
  kind: ContentKind;
  title: string;
  summary: string;
  body: string;
  authorId: string;
}): Promise<void> {
  await addDoc(collection(db, "contentPages"), {
    kind,
    title: title.trim(),
    summary: summary.trim(),
    body: body.trim(),
    status: "published",
    authorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
