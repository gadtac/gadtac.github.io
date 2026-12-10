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
import {
  BADGE_BY_ID,
  commentCountFrom,
  computeRating,
  earnedBadgeIds,
  ratingStatus,
  storedRatingStatusField,
} from "./rating";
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
  return Array.from(
    new Set(
      value.filter(
        (item): item is number => typeof item === "number" && Number.isFinite(item)
      )
    )
  );
}

export async function loadProblemDifficulties(
  numbers: number[],
  options: { strict?: boolean } = {}
) {
  const valid = asNumberArray(numbers);
  if (valid.length === 0) return [] as string[];
  const difficultyByNumber = new Map<number, string>();
  try {
    for (let i = 0; i < valid.length; i += PROBLEM_IN_LIMIT) {
      const batch = valid.slice(i, i + PROBLEM_IN_LIMIT);
      if (batch.length === 0) continue;
      const snapshot = await getDocs(
        query(collection(db, "problems"), where("number", "in", batch))
      );
      snapshot.docs.forEach((entry) => {
        const number = entry.data().number;
        if (typeof number === "number") {
          difficultyByNumber.set(number, displayDifficulty(entry.data()));
        }
      });
    }
  } catch (error) {
    console.error("Error loading problem difficulties:", error);
    if (options.strict) throw error;
  }
  return valid.map((number) => difficultyByNumber.get(number) || "0");
}

async function countCreatedProblems(nickname: string, stored = 0, strict = false) {
  if (!nickname) return strict ? 0 : stored;
  try {
    const snapshot = await getDocs(
      query(collection(db, "problems"), where("creator", "==", nickname))
    );
    return snapshot.size;
  } catch (error) {
    console.error("Error counting created problems:", error);
    if (strict) throw error;
    return stored;
  }
}

async function countContributions(uid: string, stored: number, strict = false) {
  try {
    const snapshot = await getDocs(
      query(collectionGroup(db, "difficultyVotes"), where("uid", "==", uid))
    );
    return snapshot.size;
  } catch (error) {
    console.error("Error counting contributions:", error);
    if (strict) throw error;
    return stored;
  }
}

const syncedThisSession = new Set<string>();
const inFlightSyncs = new Map<string, Promise<UserProgress | null>>();
const calculatedProgressCache = new Map<
  string,
  { signature: string; expiresAt: number; progress: UserProgress }
>();
const inFlightCalculations = new Map<
  string,
  { signature: string; promise: Promise<UserProgress> }
>();
const CALCULATED_PROGRESS_CACHE_MS = 60_000;

type SyncUserProgressOptions = { force?: boolean };

function streakFrom(value: unknown) {
  return typeof value === "number" && value > 0 ? Math.floor(value) : 0;
}

function badgesFor(data: {
  solvedProblems?: unknown;
  streak?: unknown;
  commentCount?: unknown;
}) {
  return earnedBadgeIds(
    asNumberArray(data.solvedProblems).length,
    streakFrom(data.streak),
    commentCountFrom(data.commentCount)
  );
}

export function calculateUserProgress(
  uid: string,
  data: {
    solvedProblems?: unknown;
    nickname?: unknown;
    streak?: unknown;
    commentCount?: unknown;
  },
  options: {
    difficultiesByNumber?: ReadonlyMap<number, string>;
    force?: boolean;
  } = {}
): Promise<UserProgress> {
  const solved = asNumberArray(data.solvedProblems);
  const nickname = typeof data.nickname === "string" ? data.nickname.trim() : "";
  const streak = streakFrom(data.streak);
  const commentCount = commentCountFrom(data.commentCount);
  const difficulties = options.difficultiesByNumber
    ? [...options.difficultiesByNumber.entries()].sort(([left], [right]) => left - right)
    : null;
  const signature = JSON.stringify({ solved, nickname, streak, commentCount, difficulties });
  const cached = calculatedProgressCache.get(uid);
  if (
    !options.force &&
    cached?.signature === signature &&
    cached.expiresAt > Date.now()
  ) {
    return Promise.resolve(cached.progress);
  }

  const pending = inFlightCalculations.get(uid);
  if (!options.force && pending?.signature === signature) return pending.promise;

  const promise = (async () => {
    const [loadedDifficulties, createdProblemCount, contributionCount] =
      await Promise.all([
        options.difficultiesByNumber
          ? Promise.resolve(
              solved.map((number) => options.difficultiesByNumber?.get(number) || "0")
            )
          : loadProblemDifficulties(solved, { strict: true }),
        countCreatedProblems(nickname, 0, true),
        countContributions(uid, 0, true),
      ]);
    const breakdown = computeRating({
      difficulties: loadedDifficulties,
      solvedCount: solved.length,
      createdCount: createdProblemCount,
      contributionCount,
    });
    return {
      ...breakdown,
      badges: earnedBadgeIds(solved.length, streak, commentCount),
      createdProblemCount,
      contributionCount,
      solvedCount: solved.length,
      streak,
    };
  })();
  const calculation = { signature, promise };
  inFlightCalculations.set(uid, calculation);
  return promise
    .then((progress) => {
      calculatedProgressCache.set(uid, {
        signature,
        expiresAt: Date.now() + CALCULATED_PROGRESS_CACHE_MS,
        progress,
      });
      return progress;
    })
    .finally(() => {
      if (inFlightCalculations.get(uid) === calculation) {
        inFlightCalculations.delete(uid);
      }
    });
}

export function syncUserProgress(
  uid: string,
  options: SyncUserProgressOptions = {}
): Promise<UserProgress | null> {
  if (!options.force) {
    const inFlight = inFlightSyncs.get(uid);
    if (inFlight) return inFlight;
    if (syncedThisSession.has(uid)) return Promise.resolve(null);
  }

  const sync = performUserProgressSync(uid, options);
  if (options.force) return sync;

  inFlightSyncs.set(uid, sync);
  return sync.finally(() => {
    if (inFlightSyncs.get(uid) === sync) inFlightSyncs.delete(uid);
  });
}

async function performUserProgressSync(
  uid: string,
  options: SyncUserProgressOptions
): Promise<UserProgress | null> {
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
    loadProblemDifficulties(solved, { strict: true }),
    countCreatedProblems(nickname, storedCreated, true),
    countContributions(uid, storedContributions, true),
  ]);

  const breakdown = computeRating({
    difficulties,
    solvedCount: solved.length,
    createdCount: createdProblemCount,
    contributionCount,
  });
  let badges = badgesFor(data);
  const ratingToKeep = breakdown.rating;
  const tierToKeep = ratingStatus(ratingToKeep);
  const patch = {
    rating: ratingToKeep,
    ratingStatus: tierToKeep,
    createdProblemCount,
    contributionCount,
    badges,
  };
  let mismatch: ReturnType<typeof inspectRatingIntegrity> = null;

  await runTransaction(db, async (transaction) => {
    const latestUserDoc = await transaction.get(userDoc.ref);
    if (!latestUserDoc.exists()) return;

    const latestData = latestUserDoc.data();
    badges = badgesFor(latestData);
    mismatch = inspectRatingIntegrity({
      storedRating: latestData.rating,
      storedStatus: storedRatingStatusField(latestData),
      computedRating: ratingToKeep,
    });
    const previousBadges = Array.isArray(latestData.badges)
      ? latestData.badges.filter((id): id is string => typeof id === "string")
      : null;
    const newlyEarnedBadges = previousBadges
      ? badges.filter((id) => !previousBadges.includes(id))
      : [];
    const previousRating =
      typeof latestData.rating === "number" && Number.isFinite(latestData.rating)
        ? Math.floor(latestData.rating)
        : null;
    const nextTier = ratingStatus(ratingToKeep);
    const reachedNewTier =
      previousRating !== null &&
      ratingToKeep > previousRating &&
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
      latestData.ratingStatus !== tierToKeep ||
      latestData.createdProblemCount !== createdProblemCount ||
      latestData.contributionCount !== contributionCount ||
      !sameBadges;

    if (!progressChanged && notifications.length === 0) return;

    transaction.update(userDoc.ref, {
      ...patch,
      badges,
      ...(notifications.length > 0
        ? { notifications: arrayUnion(...notifications) }
        : {}),
    });
  });

  if (mismatch) await reportRatingMismatch(uid, mismatch);
  invalidateRatingCache(uid);
  calculatedProgressCache.delete(uid);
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
    const badges = badgesFor(data);
    const mismatch = inspectRatingIntegrity({
      storedRating: data.rating,
      storedStatus: storedRatingStatusField(data),
      computedRating: breakdown.rating,
    });
    await updateDoc(userDoc.ref, {
      rating: breakdown.rating,
      ratingStatus: ratingStatus(breakdown.rating),
      ...(Object.prototype.hasOwnProperty.call(data, "status")
        ? { status: ratingStatus(breakdown.rating) }
        : {}),
      ...(Object.prototype.hasOwnProperty.call(data, "tier")
        ? { tier: ratingStatus(breakdown.rating) }
        : {}),
      createdProblemCount,
      contributionCount,
      badges,
    });
    if (mismatch) await reportRatingMismatch(uid, mismatch);
    invalidateRatingCache(uid);
    calculatedProgressCache.delete(uid);
    updated += 1;
  }

  return { users: usersSnap.size, updated };
}

export async function recordUserComment(uid: string) {
  const userDoc = await getUserDocument(uid);
  if (!userDoc?.exists()) return;
  await runTransaction(db, async (transaction) => {
    const latest = await transaction.get(userDoc.ref);
    if (!latest.exists()) return;
    const latestData = latest.data();
    const commentCount = commentCountFrom(latestData.commentCount) + 1;
    const previousBadges = Array.isArray(latestData.badges)
      ? latestData.badges.filter((id): id is string => typeof id === "string")
      : [];
    const badges = earnedBadgeIds(
      asNumberArray(latestData.solvedProblems).length,
      streakFrom(latestData.streak),
      commentCount
    );
    const timestamp = new Date().toISOString();
    const notifications = badges
      .filter((id) => !previousBadges.includes(id))
      .map((id) => ({
        id: `${uid}-badge-${id}-${timestamp}`,
        message: `You earned the ${BADGE_BY_ID[id]?.name || id} badge!`,
        isFromSystem: true,
        isRead: false,
        timestamp,
        redirectedTo: "/badges",
      }));
    transaction.update(userDoc.ref, {
      commentCount,
      badges,
      ...(notifications.length > 0
        ? { notifications: arrayUnion(...notifications) }
        : {}),
    });
  });
  calculatedProgressCache.delete(uid);
}
