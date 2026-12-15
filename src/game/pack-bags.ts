import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { parseFlashcards } from "../components/portfolio-body";
import { readExportFormats } from "./export-formats";
import { parseSpreadsheetGrid } from "./spreadsheet-grid";
import {
  projectFile,
  zipFiles,
  type ExportableProjectKind,
  type ProjectExportData,
} from "./project-export";

function textOf(data: Record<string, unknown>) {
  for (const key of ["text", "context", "body", "content", "title"]) {
    const value = data[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
}

function notebookProject(id: string, data: Record<string, unknown>): ProjectExportData {
  const kind = data.kind === "list" || data.kind === "spreadsheet" || data.kind === "flashcard"
    ? data.kind
    : "notebook";
  return {
    title: typeof data.title === "string" && data.title.trim() ? data.title : id,
    kind,
    context: typeof data.context === "string" ? data.context : "",
    pages: Array.isArray(data.pages) ? data.pages.filter((page): page is string => typeof page === "string") : [],
    items: Array.isArray(data.items)
      ? data.items.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const row = item as { text?: unknown; checked?: unknown };
          return [{ text: typeof row.text === "string" ? row.text : "", checked: row.checked === true }];
        })
      : [],
    grid: parseSpreadsheetGrid(data.grid),
    cards: parseFlashcards(data.cards),
  };
}

async function writingFiles(uid: string) {
  const posts: string[] = [];
  const comments: string[] = [];
  const owned = await getDocs(query(collection(db, "epsilons"), where("authorUID", "==", uid)));
  owned.docs.forEach((entry) => {
    posts.push(`# ${entry.id}\n\n${textOf(entry.data())}`);
  });
  const groups: Array<{ name: string; field: "authorUID" | "authorId"; bucket: string[] }> = [
    { name: "comments", field: "authorUID", bucket: comments },
    { name: "comments", field: "authorId", bucket: comments },
    { name: "posts", field: "authorUID", bucket: posts },
    { name: "board", field: "authorId", bucket: posts },
  ];
  for (const group of groups) {
    try {
      const snapshot = await getDocs(query(collectionGroup(db, group.name), where(group.field, "==", uid)));
      snapshot.docs.forEach((entry) => {
        const body = textOf(entry.data());
        if (!body) return;
        group.bucket.push(`# ${entry.ref.path}\n\n${body}`);
      });
    } catch (error) {
      console.error(`Could not read ${group.name}:`, error);
    }
  }
  return [
    { name: "writing/posts.md", data: new TextEncoder().encode(posts.join("\n\n---\n\n")) },
    { name: "writing/comments.md", data: new TextEncoder().encode(comments.join("\n\n---\n\n")) },
  ];
}

export async function packBags(uid: string) {
  const formats = readExportFormats();
  const notebooks = await getDocs(query(collection(db, "notebooks"), where("owner", "==", uid)));
  const files = [];
  for (const entry of notebooks.docs) {
    const project = notebookProject(entry.id, entry.data());
    const format = formats[project.kind as ExportableProjectKind];
    const file = await projectFile(project, format);
    files.push({ name: `portfolio/${file.name}`, data: file.data });
  }
  const problems = await getDocs(query(collection(db, "localProblems"), where("ownerId", "==", uid)));
  for (const entry of problems.docs) {
    const data = (await getDoc(doc(db, "localProblems", entry.id))).data() || {};
    const pages = Array.isArray(data.pages) ? data.pages.filter((page): page is string => typeof page === "string") : [];
    const file = await projectFile({
      title: typeof data.title === "string" && data.title.trim() ? data.title : entry.id,
      kind: "localProblem",
      context: typeof data.context === "string" ? data.context : pages.join("\n\n---\n\n"),
      pages,
    }, formats.localProblem);
    files.push({ name: `portfolio/${file.name}`, data: file.data });
  }
  files.push(...await writingFiles(uid));
  zipFiles(files, "gadtac-pack.zip");
}
