import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { updateProfile } from "firebase/auth";
import { db } from "../firebase";
import { getUserDocument } from "../user-document";
import { normalizeAffiliationList } from "./profile-info";

const PENDING_KEY = "gadtac-github-legal-pending";

export type GithubSignupProfile = {
  nickname?: string;
  showEmail?: boolean;
  language?: string;
  schools?: string[];
  workplaces?: string[];
};

export function githubLegalPendingUid() {
  try {
    return localStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}

export function isGithubLegalPending(uid: string) {
  return githubLegalPendingUid() === uid;
}

export function setGithubLegalPending(uid: string) {
  localStorage.setItem(PENDING_KEY, uid);
}

export function clearGithubLegalPending(uid?: string) {
  const current = githubLegalPendingUid();
  if (!uid || current === uid) {
    localStorage.removeItem(PENDING_KEY);
  }
}

function sanitizeNickname(raw: string) {
  const cleaned = raw
    .replace(/[^a-zA-Z_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  let next = cleaned.slice(0, 15);
  if (next.length < 4) next = `${next}user`.slice(0, 15);
  if (next.length < 4) next = "user";
  if (!/^[a-zA-Z]/.test(next)) next = `u${next}`.slice(0, 15);
  return next;
}

async function nicknameTaken(nickname: string) {
  const snapshot = await getDocs(
    query(collection(db, "users"), where("nickname", "==", nickname))
  );
  return !snapshot.empty;
}

export async function allocateNickname(preferred: string) {
  const base = sanitizeNickname(preferred);
  const letters = "abcdefghijklmnopqrstuvwxyz";

  for (let index = 0; index < 40; index += 1) {
    const suffix = index === 0 ? "" : letters[(index - 1) % 26];
    const candidate = `${base.slice(0, 15 - suffix.length)}${suffix}`;
    if (candidate.length < 4) continue;
    if (!(await nicknameTaken(candidate))) return candidate;
  }

  return sanitizeNickname(`user_${preferred}`).slice(0, 15);
}

export async function createGithubUserDocument(
  user: User,
  profile: GithubSignupProfile = {},
  preferredNickname = ""
) {
  const existing = await getUserDocument(user.uid);
  if (existing?.exists()) return existing.ref;

  const nickname = await allocateNickname(
    profile.nickname?.trim() || preferredNickname || user.displayName || user.uid
  );

  await setDoc(doc(db, "users", user.uid), {
    email: (user.email ?? "").trim().toLowerCase(),
    id: user.uid,
    nickname,
    showEmail: Boolean(profile.showEmail),
    language: profile.language || "en",
    schools: normalizeAffiliationList(profile.schools ?? []),
    workplaces: normalizeAffiliationList(profile.workplaces ?? []),
    coins: 0,
    hearts: 5,
    rating: 0,
    badges: [],
    contributionCount: 0,
    createdProblemCount: 0,
    streak: 0,
    streakAnchor: null,
    frozenDates: [],
    inventory: {
      apple: 0,
      goldenApple: 0,
      streakFreeze: 0,
      glucose100: 0,
      glucose50: 0,
      glucose25: 0,
      water: 0,
    },
    glucoseEffect: null,
    solveMap: {},
    friends: [],
    blocked: [],
    sentFriendRequests: [],
    acceptedFriendRequests: [],
    notifications: [],
    timestamp: serverTimestamp(),
  });

  if (!user.displayName) {
    await updateProfile(user, { displayName: nickname });
  }

  return doc(db, "users", user.uid);
}
