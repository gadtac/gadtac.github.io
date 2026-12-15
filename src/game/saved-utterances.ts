import {
  addDoc,
  collection,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";

export type SavedUtteranceSource = "monoid" | "gamma-chat" | "board";

export type SavedUtterance = {
  id: string;
  source: SavedUtteranceSource;
  sourceId: string;
  sourceTitle: string;
  author: string;
  content: string;
  createdAt: { toDate?: () => Date } | null;
};

export type SavedUtteranceInput = Omit<SavedUtterance, "id" | "createdAt">;

export async function saveUtterance(uid: string, utterance: SavedUtteranceInput) {
  if (!uid) throw new Error("Sign in to save a message.");
  if (!utterance.content.trim()) throw new Error("Only messages with text can be saved.");

  await addDoc(collection(db, "users", uid, "savedUtterances"), {
    ...utterance,
    createdAt: serverTimestamp(),
  });
}

export async function loadSavedUtterances(uid: string): Promise<SavedUtterance[]> {
  if (!uid) throw new Error("Sign in to view saved messages.");

  const snapshot = await getDocs(
    query(
      collection(db, "users", uid, "savedUtterances"),
      orderBy("createdAt", "desc")
    )
  );

  return snapshot.docs.map((entry) => {
    const data = entry.data();
    return {
      id: entry.id,
      source: data.source === "gamma-chat" ? "gamma-chat" : "monoid",
      sourceId: typeof data.sourceId === "string" ? data.sourceId : "",
      sourceTitle: typeof data.sourceTitle === "string" ? data.sourceTitle : "",
      author: typeof data.author === "string" ? data.author : "",
      content: typeof data.content === "string" ? data.content : "",
      createdAt: data.createdAt ?? null,
    };
  });
}

export function savedUtteranceMarkdown(utterance: SavedUtterance) {
  const author = utterance.author.replace(/\r?\n/g, " ").trim() || "Unknown";
  const sourceTitle = utterance.sourceTitle.replace(/\r?\n/g, " ").trim();
  const attribution = sourceTitle ? `${author} · ${sourceTitle}` : author;
  const quote = utterance.content
    .trim()
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join("\n");

  return `\n\n> ${attribution}\n${quote}\n\n`;
}
