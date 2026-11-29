import type { DocumentData } from "firebase/firestore";
import { NAMELESS_SCHOLAR } from "./nameless-scholar";
import { getUserDocument } from "../user-document";

export function nicknameFromUserData(
  data: DocumentData | undefined | null
): string {
  const nickname = typeof data?.nickname === "string" ? data.nickname.trim() : "";
  if (nickname) return nickname;
  const displayName =
    typeof data?.displayName === "string" ? data.displayName.trim() : "";
  if (displayName) return displayName;
  return NAMELESS_SCHOLAR;
}

export async function loadNickname(uid: string): Promise<string> {
  if (!uid) return NAMELESS_SCHOLAR;
  try {
    const snapshot = await getUserDocument(uid);
    return nicknameFromUserData(snapshot?.data());
  } catch {
    return NAMELESS_SCHOLAR;
  }
}
