import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "../firebase";

export type PortfolioFolder = {
  id: string;
  name: string;
  color?: string;
};

export type PortfolioOrganization = {
  folders: PortfolioFolder[];
  assignments: Record<string, string>;
};

const PORTFOLIO_SETTINGS_COLLECTION = "portfolioSettings";

export function emptyPortfolioOrganization(): PortfolioOrganization {
  return { folders: [], assignments: {} };
}

function portfolioFolderColor(value: unknown) {
  if (typeof value !== "string") return undefined;
  const color = value.trim();
  return /^#(?:[0-9a-f]{6})$/i.test(color) ? color.toLowerCase() : undefined;
}

export function portfolioWorkKey(
  kind: "notebook" | "localProblem",
  id: string
) {
  return `${kind}:${encodeURIComponent(id)}`;
}

export function parsePortfolioOrganization(value: unknown): PortfolioOrganization {
  if (!value || typeof value !== "object") return emptyPortfolioOrganization();

  const data = value as Record<string, unknown>;
  const folders: PortfolioFolder[] = [];
  const folderIds = new Set<string>();
  const folderNames = new Set<string>();

  if (Array.isArray(data.folders)) {
    data.folders.forEach((value) => {
      if (!value || typeof value !== "object") return;
      const folder = value as Record<string, unknown>;
      if (typeof folder.id !== "string" || typeof folder.name !== "string") return;
      const id = folder.id.trim();
      const name = folder.name.trim().slice(0, 40);
      const normalizedName = name.toLocaleLowerCase();
      if (
        !id ||
        id.includes("/") ||
        folderIds.has(id) ||
        !name ||
        folderNames.has(normalizedName)
      ) {
        return;
      }
      folderIds.add(id);
      folderNames.add(normalizedName);
      const color = portfolioFolderColor(folder.color);
      folders.push(color ? { id, name, color } : { id, name });
    });
  }

  const assignments: Record<string, string> = {};
  if (
    data.assignments &&
    typeof data.assignments === "object" &&
    !Array.isArray(data.assignments)
  ) {
    Object.entries(data.assignments).forEach(([key, folderId]) => {
      if (
        (key.startsWith("notebook:") || key.startsWith("localProblem:")) &&
        typeof folderId === "string" &&
        folderIds.has(folderId)
      ) {
        assignments[key] = folderId;
      }
    });
  }

  return { folders, assignments };
}

export async function loadPortfolioOrganization(uid: string) {
  const snapshot = await getDoc(doc(db, PORTFOLIO_SETTINGS_COLLECTION, uid));
  return parsePortfolioOrganization(snapshot.data());
}

export async function savePortfolioOrganization(
  uid: string,
  organization: PortfolioOrganization
) {
  await setDoc(doc(db, PORTFOLIO_SETTINGS_COLLECTION, uid), {
    ...parsePortfolioOrganization(organization),
    updatedAt: serverTimestamp(),
  });
}
