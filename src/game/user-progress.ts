import {
  arrayUnion,
  collection,
  collectionGroup,
  getDocs,
  query,
  runTransaction,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { displayDifficulty } from "./difficulty";
import { BADGE_BY_ID, computeRating, earnedBadgeIds, ratingStatus, storedRatingStatusField } from "./rating";
import { inspectRatingIntegrity, reportRatingMismatch } from "./mismatch-report";
import { getUserDocument } from "../user-document";
import { invalidateRatingCache } from "./rating-cache";

const PROBLEM_IN_LIMIT = 10;

export type UserProgress = {
  rating: number;
  sigma1: number;
  sigma2: number;
  sigma3: number;
  badges: string[];
  createdProblemCount: number;
  contributionCount: number;
  solvedCount: number;
  streak: number;
};

function asNumberArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is number => typeof item === "number" && Number.isFinite(item)
  );
}

export async function loadProblemDifficulties(numbers: number[]) {
  const valid = asNumberArray(numbers);
  if (valid.length === 0) return [] as string[];
  const difficulties: string[] = [];
  try {
    for (let i = 0; i < valid.length; i += PROBLEM_IN_LIMIT) {
      const batch = valid.slice(i, i + PROBLEM_IN_LIMIT);
      if (batch.length === 0) continue;
      const snapshot = await getDocs(
        query(collection(db, "problems"), where("number", "in", batch))
      );
      snapshot.docs.forEach((entry) => {
        difficulties.push(displayDifficulty(entry.data()));
      });
    }
  } catch (error) {
    console.error("Error loading problem difficulties:", error);
  }
  return difficulties;
}

async function countCreatedProblems(nickname: string, stored = 0) {
  if (!nickname) return stored;
  try {
    const snapshot = await getDocs(
      query(collection(db, "problems"), where("creator", "==", nickname))
    );
    return snapshot.size;
  } catch (error) {
    console.error("Error counting created problems:", error);
    return stored;
  }
}

async function countContributions(uid: string, stored: number) {
  try {
    const snapshot = await getDocs(
      query(collectionGroup(db, "difficultyVotes"), where("uid", "==", uid))
    );
    return snapshot.size;
  } catch {
    return stored;
  }
}

const syncedThisSession = new Set<string>();

export async function syncUserProgress(
  uid: string,
  options: { force?: boolean } = {}
): Promise<UserProgress | null> {
  if (!options.force && syncedThisSession.has(uid)) return null;
  try {
  const userDoc = await getUserDocument(uid);
  if (!userDoc?.exists()) return null;

  const data = userDoc.data();
  const solved = asNumberArray(data.solvedProblems);
  const nickname = String(data.nickname || "").trim();
  const streak =
    typeof data.streak === "number" && data.streak > 0 ? Math.floor(data.streak) : 0;
  const storedContributions =
    typeof data.contributionCount === "number" && data.contributionCount > 0
      ? Math.floor(data.contributionCount)
      : 0;
  const storedCreated =
    typeof data.createdProblemCount === "number" && data.createdProblemCount > 0
      ? Math.floor(data.createdProblemCount)
      : 0;

  const [difficulties, createdProblemCount, contributionCount] = await Promise.all([
    loadProblemDifficulties(solved),
    countCreatedProblems(nickname, storedCreated),
    countContributions(uid, storedContributions),
  ]);

  const breakdown = computeRating({
    difficulties,
    solvedCount: solved.length,
    createdCount: createdProblemCount,
    contributionCount,
  });
  const badges = earnedBadgeIds(solved.length, streak);
  const mismatch = inspectRatingIntegrity({
    storedRating: data.rating,
    storedStatus: storedRatingStatusField(data as Record<string, unknown>),
    computedRating: breakdown.rating,
  });
  if (mismatch) void reportRatingMismatch(uid, mismatch);
  const storedRating =
    typeof data.rating === "number" && Number.isFinite(data.rating)
      ? Math.floor(data.rating)
      : breakdown.rating;
  const ratingToKeep = mismatch?.inflated ? storedRating : breakdown.rating;
  const patch = {
    rating: ratingToKeep,
    createdProblemCount,
    contributionCount,
    badges,
  };

  await runTransaction(db, async (transaction) => {
    const latestUserDoc = await transaction.get(userDoc.ref);
    if (!latestUserDoc.exists()) return;

    const latestData = latestUserDoc.data();
    const previousBadges = Array.isArray(latestData.badges)
      ? latestData.badges.filter((id): id is string => typeof id === "string")
      : null;
    const newlyEarnedBadges = previousBadges
      ? badges.filter((id) => !previousBadges.includes(id))
      : [];
    const previousRating =
      typeof latestData.rating === "number" && Number.isFinite(latestData.rating)
        ? latestData.rating
        : null;
    const nextTier = ratingStatus(breakdown.rating);
    const reachedNewTier =
      previousRating !== null &&
      breakdown.rating > previousRating &&
      ratingStatus(previousRating) !== nextTier;

    const notificationTimestamp = new Date().toISOString();
    const notifications = [
      ...newlyEarnedBadges.map((id) => ({
        id: `${uid}-badge-${id}-${notificationTimestamp}`,
        message: `You earned the ${BADGE_BY_ID[id]?.name || id} badge!`,
        isFromSystem: true,
        isRead: false,
        timestamp: notificationTimestamp,
        redirectedTo: "/profile",
      })),
      ...(reachedNewTier
        ? [
            {
              id: `${uid}-tier-${nextTier}-${notificationTimestamp}`,
              message: `You reached the ${nextTier} tier!`,
              isFromSystem: true,
              isRead: false,
              timestamp: notificationTimestamp,
              redirectedTo: "/profile",
            },
          ]
        : []),
    ];

    const sameBadges =
      previousBadges !== null &&
      previousBadges.length === badges.length &&
      badges.every((id, index) => previousBadges[index] === id);
    const progressChanged =
      latestData.rating !== patch.rating ||
      latestData.createdProblemCount !== createdProblemCount ||
      latestData.contributionCount !== contributionCount ||
      !sameBadges;

    if (!progressChanged && notifications.length === 0) return;

    transaction.update(userDoc.ref, {
      ...patch,
      ...(notifications.length > 0
        ? { notifications: arrayUnion(...notifications) }
        : {}),
    });
  });

  invalidateRatingCache(uid);
  syncedThisSession.add(uid);
  return {
    ...breakdown,
    rating: ratingToKeep,
    badges,
    createdProblemCount,
    contributionCount,
    solvedCount: solved.length,
    streak,
  };
  } catch (error) {
    console.error("Error syncing user progress:", error);
    return null;
  }
}

export async function backfillAllUserProgress() {
  const [usersSnap, problemsSnap] = await Promise.all([
    getDocs(collection(db, "users")),
    getDocs(collection(db, "problems")),
  ]);

  const difficultyByNumber = new Map<number, string>();
  const createdByNickname = new Map<string, number>();
  const votesByUid = new Map<string, number>();

  for (const problem of problemsSnap.docs) {
    const data = problem.data();
    if (typeof data.number === "number") {
      difficultyByNumber.set(data.number, displayDifficulty(data));
    }
    const creator = String(data.creator || "").trim();
    if (creator) {
      createdByNickname.set(creator, (createdByNickname.get(creator) || 0) + 1);
    }
    const votes = await getDocs(collection(problem.ref, "difficultyVotes"));
    votes.docs.forEach((vote) => {
      const uid = String(vote.data().uid || vote.id || "").trim();
      if (!uid) return;
      votesByUid.set(uid, (votesByUid.get(uid) || 0) + 1);
    });
  }

  let updated = 0;
  for (const userDoc of usersSnap.docs) {
    const data = userDoc.data();
    const uid = String(data.id || userDoc.id);
    const solved = asNumberArray(data.solvedProblems);
    const nickname = String(data.nickname || "").trim();
    const streak =
      typeof data.streak === "number" && data.streak > 0 ? Math.floor(data.streak) : 0;
    const difficulties = solved.map(
      (number) => difficultyByNumber.get(number) || "0"
    );
    const createdProblemCount = createdByNickname.get(nickname) || 0;
    const contributionCount = votesByUid.get(uid) || votesByUid.get(userDoc.id) || 0;
    const breakdown = computeRating({
      difficulties,
      solvedCount: solved.length,
      createdCount: createdProblemCount,
      contributionCount,
    });
    const badges = earnedBadgeIds(solved.length, streak);
    await updateDoc(userDoc.ref, {
      rating: breakdown.rating,
      createdProblemCount,
      contributionCount,
      badges,
    });
    invalidateRatingCache(uid);
    updated += 1;
  }

  return { users: usersSnap.size, updated };
}
