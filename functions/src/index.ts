import {initializeApp} from "firebase-admin/app";
import {
  FieldValue,
  getFirestore,
  type DocumentData,
  type QueryDocumentSnapshot,
  type UpdateData,
} from "firebase-admin/firestore";
import {getAuth} from "firebase-admin/auth";
import {HttpsError, onCall} from "firebase-functions/v2/https";
import {onSchedule} from "firebase-functions/v2/scheduler";
import {logger} from "firebase-functions";

initializeApp();

const db = getFirestore();
const auth = getAuth();
const NAMELESS_SCHOLAR = "Nameless Scholar";
const REGION = "asia-northeast1";

type DocSnap = QueryDocumentSnapshot<DocumentData>;

const DIFFICULTY_POINTS: Record<string, number> = {
  N: 4,
  Z: 8,
  Q: 14,
  R: 18,
  C: 23,
  H: 27,
  O: 30,
  S: 35,
};
const RATING_RECONCILE_TTL_MS = 60_000;

type RatingReconciliationResult = {
  rating: number;
  ratingStatus: string;
  badges: string[];
  createdProblemCount: number;
  contributionCount: number;
  solvedCount: number;
  streak: number;
};

function ratingStatusFor(rating: number) {
  if (rating >= 3450) return "Potassium";
  if (rating >= 3301) return "Sodium";
  if (rating >= 3001) return "Platinum";
  if (rating >= 2601) return "Palladium";
  if (rating >= 2201) return "Mercury";
  if (rating >= 2001) return "Gold";
  if (rating >= 1701) return "Silver";
  if (rating >= 1351) return "Tin";
  if (rating >= 951) return "Nickel";
  if (rating >= 601) return "Copper";
  if (rating >= 351) return "Zinc";
  if (rating >= 201) return "Aluminum";
  if (rating >= 141) return "Lead";
  if (rating >= 71) return "Magnesium";
  return "Iron";
}

function earnedProgressBadges(solvedCount: number, streak: number) {
  const badges: string[] = [];
  if (solvedCount >= 1) badges.push("gadtac");
  for (let power = 1; power <= 10; power += 1) {
    if (streak >= 2 ** power) badges.push(`two_power_${power}`);
  }
  return badges;
}

function hasRecentRatingReconciliation(value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    !("toMillis" in value) ||
    typeof value.toMillis !== "function"
  ) {
    return false;
  }
  const age = Date.now() - value.toMillis();
  return age >= 0 && age < RATING_RECONCILE_TTL_MS;
}

function isRatingConsistent(data: DocumentData) {
  const expectedStatus =
    typeof data.rating === "number" && Number.isFinite(data.rating) ?
      ratingStatusFor(data.rating) :
      null;
  return (
    Number.isInteger(data.rating) &&
    data.rating >= 0 &&
    expectedStatus !== null &&
    data.ratingStatus === expectedStatus &&
    (!("status" in data) || data.status === expectedStatus) &&
    (!("tier" in data) || data.tier === expectedStatus) &&
    Number.isInteger(data.createdProblemCount) &&
    data.createdProblemCount >= 0 &&
    Number.isInteger(data.contributionCount) &&
    data.contributionCount >= 0 &&
    Array.isArray(data.badges)
  );
}

function reconciliationResult(data: DocumentData): RatingReconciliationResult {
  const rating =
    typeof data.rating === "number" && Number.isFinite(data.rating) ?
      Math.floor(data.rating) :
      0;
  return {
    rating,
    ratingStatus: ratingStatusFor(rating),
    badges: Array.isArray(data.badges) ?
      data.badges.filter((badge: unknown): badge is string => typeof badge === "string") :
      [],
    createdProblemCount:
      typeof data.createdProblemCount === "number" ? data.createdProblemCount : 0,
    contributionCount:
      typeof data.contributionCount === "number" ? data.contributionCount : 0,
    solvedCount: Array.isArray(data.solvedProblems) ? data.solvedProblems.length : 0,
    streak: typeof data.streak === "number" ? data.streak : 0,
  };
}

async function findUserRef(uid: string) {
  const directRef = db.collection("users").doc(uid);
  if ((await directRef.get()).exists) return directRef;
  const legacy = await db.collection("users").where("id", "==", uid).limit(1).get();
  return legacy.docs[0]?.ref ?? null;
}

async function computeUserRating(uid: string, data: DocumentData) {
  const solved = Array.isArray(data.solvedProblems) ?
    Array.from(
      new Set(
        data.solvedProblems.filter(
          (number: unknown): number is number =>
            typeof number === "number" && Number.isFinite(number),
        ),
      )
    ) :
    [];
  const difficultiesByNumber = new Map<number, string>();

  for (let index = 0; index < solved.length; index += 10) {
    const batch = solved.slice(index, index + 10);
    if (batch.length === 0) continue;
    const snapshot = await db.collection("problems")
      .where("number", "in", batch)
      .get();
    snapshot.docs.forEach((problem) => {
      const problemData = problem.data();
      if (typeof problemData.number !== "number") return;
      const communityDifficulty = problemData.communityDifficulty;
      const difficulty = typeof communityDifficulty === "string" &&
        typeof DIFFICULTY_POINTS[communityDifficulty] === "number" ?
        communityDifficulty :
        typeof problemData.difficulty === "string" ?
          problemData.difficulty :
          "0";
      difficultiesByNumber.set(problemData.number, difficulty);
    });
  }

  const points = solved
    .map((number) => {
      const score = DIFFICULTY_POINTS[difficultiesByNumber.get(number) || "0"];
      return typeof score === "number" ? score : 0;
    })
    .sort((left, right) => right - left);
  const sigma1 = points.slice(0, 100).reduce((sum, point) => sum + point, 0);
  const sigma2 = Math.floor(220 * (1 - 0.999 ** solved.length));
  const nickname = typeof data.nickname === "string" ? data.nickname.trim() : "";
  const streak =
    typeof data.streak === "number" && data.streak > 0 ? Math.floor(data.streak) : 0;
  const [createdProblemCount, contributionSnapshot] = await Promise.all([
    nickname ?
      db.collection("problems").where("creator", "==", nickname).get() :
      Promise.resolve(null),
    db.collectionGroup("difficultyVotes").where("uid", "==", uid).get(),
  ]);
  const createdCount = createdProblemCount?.size ?? 0;
  const contributionCount = contributionSnapshot.size;
  const sigma3 = Math.floor(
    100 * (1 - 0.997 ** Math.max(0, createdCount + 0.1 * contributionCount)),
  );
  const rating = sigma1 + sigma2 + sigma3;
  return {
    rating,
    ratingStatus: ratingStatusFor(rating),
    sigma1,
    sigma2,
    sigma3,
    badges: earnedProgressBadges(solved.length, streak),
    createdProblemCount: createdCount,
    contributionCount,
    solvedCount: solved.length,
    streak,
  };
}

async function commitUpdates(
  docs: DocSnap[],
  patch: UpdateData<DocumentData>,
) {
  for (let index = 0; index < docs.length; index += 400) {
    const batch = db.batch();
    docs.slice(index, index + 400).forEach((entry) => {
      batch.update(entry.ref, patch);
    });
    await batch.commit();
  }
}

async function commitDeletes(docs: DocSnap[]) {
  for (let index = 0; index < docs.length; index += 400) {
    const batch = db.batch();
    docs.slice(index, index + 400).forEach((entry) => {
      batch.delete(entry.ref);
    });
    await batch.commit();
  }
}

async function queryBy(
  collectionPath: string,
  field: string,
  uid: string,
): Promise<DocSnap[]> {
  const snapshot = await db.collection(collectionPath).where(field, "==", uid).get();
  return snapshot.docs;
}

async function deleteSubcollection(
  parent: FirebaseFirestore.DocumentReference,
  name: string,
) {
  const snapshot = await parent.collection(name).get();
  await commitDeletes(snapshot.docs);
}

async function anonymizeGammas(uid: string) {
  const gammas = await db.collection("gammas").get();
  for (const gamma of gammas.docs) {
    if (gamma.get("ownerUID") === uid) {
      await gamma.ref.update({ownerNickname: NAMELESS_SCHOLAR});
    }
    const person = gamma.ref.collection("people").doc(uid);
    const personSnap = await person.get();
    if (personSnap.exists) {
      await person.update({nickname: NAMELESS_SCHOLAR});
    }

    const forums = await gamma.ref.collection("forums").get();
    for (const forum of forums.docs) {
      if (forum.get("createdBy") === uid) {
        await forum.ref.update({createdByNickname: NAMELESS_SCHOLAR});
      }
      const posts = await forum.ref.collection("posts").get();
      for (const post of posts.docs) {
        if (post.get("authorUID") === uid) {
          await post.ref.update({authorNickname: NAMELESS_SCHOLAR});
        }
        const comments = await post.ref.collection("comments").get();
        await commitUpdates(
          comments.docs.filter((entry) => entry.get("authorUID") === uid),
          {authorNickname: NAMELESS_SCHOLAR},
        );
      }
    }

    const chats = await gamma.ref.collection("chats").get();
    for (const chat of chats.docs) {
      if (chat.get("createdBy") === uid) {
        await chat.ref.update({createdByNickname: NAMELESS_SCHOLAR});
      }
      const posts = await chat.ref.collection("posts").get();
      for (const post of posts.docs) {
        if (post.get("authorUID") === uid) {
          await post.ref.update({authorNickname: NAMELESS_SCHOLAR});
        }
        const comments = await post.ref.collection("comments").get();
        await commitUpdates(
          comments.docs.filter((entry) => entry.get("authorUID") === uid),
          {authorNickname: NAMELESS_SCHOLAR},
        );
      }
    }
  }
}

async function anonymizeMonoids(uid: string) {
  const monoids = await db.collection("monoids").get();
  for (const monoid of monoids.docs) {
    const member = monoid.ref.collection("members").doc(uid);
    const memberSnap = await member.get();
    if (memberSnap.exists) {
      await member.update({nickname: NAMELESS_SCHOLAR});
    }
    const messages = await monoid.ref.collection("messages")
      .where("authorId", "==", uid).get();
    await commitUpdates(messages.docs, {nickname: NAMELESS_SCHOLAR});
  }
}

async function anonymizeProblems(uid: string) {
  const created = await queryBy("problems", "creatorUID", uid);
  await commitUpdates(created, {creator: NAMELESS_SCHOLAR});

  const votes = await db.collectionGroup("difficultyVotes")
    .where("uid", "==", uid).get()
    .catch(() => null);
  if (votes) {
    await commitUpdates(votes.docs, {nickname: NAMELESS_SCHOLAR});
    return;
  }

  const problems = await db.collection("problems").get();
  for (const problem of problems.docs) {
    const vote = problem.ref.collection("difficultyVotes").doc(uid);
    const voteSnap = await vote.get();
    if (voteSnap.exists) {
      await vote.update({nickname: NAMELESS_SCHOLAR});
    }
  }
}

async function stripFromOtherUsers(uid: string) {
  const users = await db.collection("users").get();
  for (const other of users.docs) {
    if (other.id === uid || other.get("id") === uid) continue;
    const data = other.data();
    const friends = Array.isArray(data.friends) ? data.friends : [];
    const blocked = Array.isArray(data.blocked) ? data.blocked : [];
    const sent = Array.isArray(data.sentFriendRequests) ?
      data.sentFriendRequests : [];
    const accepted = Array.isArray(data.acceptedFriendRequests) ?
      data.acceptedFriendRequests : [];
    const notifications = Array.isArray(data.notifications) ?
      data.notifications : [];
    const nextFriends = friends.filter((item: string) => item !== uid);
    const nextBlocked = blocked.filter((item: string) => item !== uid);
    const nextSent = sent.filter((item: string) => item !== uid);
    const nextAccepted = accepted.filter((item: string) => item !== uid);
    const nextNotifications = notifications.filter((item: {id?: string}) =>
      !(typeof item?.id === "string" && item.id.startsWith(`${uid}-`)),
    );
    if (
      nextFriends.length === friends.length &&
      nextBlocked.length === blocked.length &&
      nextSent.length === sent.length &&
      nextAccepted.length === accepted.length &&
      nextNotifications.length === notifications.length
    ) {
      continue;
    }
    await other.ref.update({
      friends: nextFriends,
      blocked: nextBlocked,
      sentFriendRequests: nextSent,
      acceptedFriendRequests: nextAccepted,
      notifications: nextNotifications,
    });
  }
}

async function deleteOwnedDocuments(uid: string) {
  await commitDeletes(await queryBy("notebooks", "owner", uid));
  await commitDeletes(await queryBy("localProblems", "ownerId", uid));
  await commitDeletes(await queryBy("messages", "author", uid));
  await commitDeletes(await queryBy("problemReports", "reporterUID", uid));
}

export async function purgeAccount(uid: string) {
  await anonymizeProblems(uid);
  await commitUpdates(
    await queryBy("papers", "authorId", uid),
    {author: NAMELESS_SCHOLAR},
  );
  await commitUpdates(
    await queryBy("problemSets", "ownerUID", uid),
    {ownerName: NAMELESS_SCHOLAR},
  );
  await commitUpdates(
    await queryBy("epsilons", "authorUID", uid),
    {authorNickname: NAMELESS_SCHOLAR},
  );
  const allEpsilons = await db.collection("epsilons").get();
  for (const epsilon of allEpsilons.docs) {
    if (epsilon.get("authoruid") === uid && !epsilon.get("authorNickname")) {
      await epsilon.ref.update({authorNickname: NAMELESS_SCHOLAR});
    }
    const comments = await epsilon.ref.collection("comments").get();
    await commitUpdates(
      comments.docs.filter((entry) => entry.get("authorUID") === uid),
      {authorNickname: NAMELESS_SCHOLAR},
    );
  }
  await anonymizeGammas(uid);
  await anonymizeMonoids(uid);
  await stripFromOtherUsers(uid);
  await deleteOwnedDocuments(uid);

  const userRef = db.collection("users").doc(uid);
  const direct = await userRef.get();
  if (direct.exists) {
    await deleteSubcollection(userRef, "streaks");
    await deleteSubcollection(userRef, "notifications");
    await userRef.delete();
  }
  const legacy = await db.collection("users").where("id", "==", uid).get();
  for (const extra of legacy.docs) {
    await deleteSubcollection(extra.ref, "streaks");
    await deleteSubcollection(extra.ref, "notifications");
    await extra.ref.delete();
  }

  try {
    await auth.deleteUser(uid);
  } catch (error) {
    logger.warn("Auth user already absent or could not be deleted.", error);
  }

  await db.collection("accountDeletionRequests").doc(uid).set({
    uid,
    status: "completed",
    completedAt: FieldValue.serverTimestamp(),
  }, {merge: true});
}

async function processUid(uid: string) {
  const requestRef = db.collection("accountDeletionRequests").doc(uid);
  await requestRef.set({
    uid,
    status: "processing",
    processingAt: FieldValue.serverTimestamp(),
  }, {merge: true});
  await purgeAccount(uid);
}

async function reconcileProfileRating(uid: string, reporterUID: string) {
  const userRef = await findUserRef(uid);
  if (!userRef) {
    throw new HttpsError("not-found", "The requested profile does not exist.");
  }

  const userSnapshot = await userRef.get();
  const userData = userSnapshot.data();
  if (!userSnapshot.exists || !userData) {
    throw new HttpsError("not-found", "The requested profile does not exist.");
  }
  if (
    hasRecentRatingReconciliation(userData.ratingReconciledAt) &&
    isRatingConsistent(userData)
  ) {
    return reconciliationResult(userData);
  }

  const computed = await computeUserRating(uid, userData);
  const timestamp = new Date().toISOString();
  return db.runTransaction(async (transaction) => {
    const latestSnapshot = await transaction.get(userRef);
    const latestData = latestSnapshot.data();
    if (!latestSnapshot.exists || !latestData) {
      throw new HttpsError("not-found", "The requested profile does not exist.");
    }
    if (
      hasRecentRatingReconciliation(latestData.ratingReconciledAt) &&
      isRatingConsistent(latestData)
    ) {
      return reconciliationResult(latestData);
    }

    const solvedAtStart = Array.isArray(userData.solvedProblems) ?
      userData.solvedProblems :
      [];
    const solvedNow = Array.isArray(latestData.solvedProblems) ?
      latestData.solvedProblems :
      [];
    if (
      userData.nickname !== latestData.nickname ||
      userData.streak !== latestData.streak ||
      JSON.stringify(solvedAtStart) !== JSON.stringify(solvedNow)
    ) {
      throw new HttpsError(
        "aborted",
        "The profile changed during rating reconciliation. Please retry.",
      );
    }

    const storedRating =
      typeof latestData.rating === "number" && Number.isFinite(latestData.rating) ?
        latestData.rating :
        null;
    const storedStatus =
      typeof latestData.ratingStatus === "string" ?
        latestData.ratingStatus :
        typeof latestData.status === "string" ?
          latestData.status :
          typeof latestData.tier === "string" ?
            latestData.tier :
            null;
    const ratingMismatch = storedRating !== computed.rating;
    const tierMismatch =
      latestData.ratingStatus !== computed.ratingStatus ||
      ("status" in latestData && latestData.status !== computed.ratingStatus) ||
      ("tier" in latestData && latestData.tier !== computed.ratingStatus);

    transaction.update(userRef, {
      rating: computed.rating,
      ratingStatus: computed.ratingStatus,
      ...("status" in latestData ?
        {status: computed.ratingStatus} :
        {}),
      ...("tier" in latestData ?
        {tier: computed.ratingStatus} :
        {}),
      createdProblemCount: computed.createdProblemCount,
      contributionCount: computed.contributionCount,
      badges: computed.badges,
      ratingReconciledAt: FieldValue.serverTimestamp(),
    });

    if (ratingMismatch || tierMismatch) {
      const reportRef = db.collection("mismatchReports").doc(
        `rating-${uid}-${storedRating ?? "missing"}-${computed.rating}`,
      );
      const ratingSummary =
        `Stored rating ${storedRating ?? "missing"} does not match ` +
        `computed ${computed.rating} (${computed.ratingStatus}).`;
      const tierSummary =
        `Stored tier ${storedStatus ?? "missing"} should be ${computed.ratingStatus}.`;
      const summary = [
        ratingMismatch ? ratingSummary : "",
        tierMismatch ? tierSummary : "",
      ]
        .filter(Boolean)
        .join(" ");
      transaction.set(reportRef, {
        kind: "rating-tier",
        summary,
        suspectUid: uid,
        storedRating,
        computedRating: computed.rating,
        storedStatus: storedStatus || "",
        expectedStatus: computed.ratingStatus,
        inflated: storedRating !== null && storedRating > computed.rating,
        tierMismatch,
        reporterUID,
        timestamp,
      });
    }

    return computed;
  });
}

export const reconcileUserRating = onCall({
  region: REGION,
  timeoutSeconds: 120,
  memory: "512MiB",
}, async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Sign in to view user ratings.");
  }
  const uid = request.data?.uid;
  if (typeof uid !== "string" || !uid.trim() || uid.length > 128) {
    throw new HttpsError("invalid-argument", "A valid profile UID is required.");
  }

  try {
    return await reconcileProfileRating(uid.trim(), request.auth.uid);
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    logger.error(`Could not reconcile rating for ${uid}.`, error);
    throw new HttpsError("internal", "The profile rating could not be reconciled.");
  }
});

export const requestAccountDeletion = onCall({
  region: REGION,
  timeoutSeconds: 540,
  memory: "1GiB",
}, async (request) => {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Sign in to delete your account.");
  }
  try {
    await processUid(request.auth.uid);
    return {ok: true};
  } catch (error) {
    logger.error("Account deletion failed", error);
    throw new HttpsError("internal", "Account deletion could not be completed.");
  }
});

export const sweepAccountDeletions = onSchedule({
  region: REGION,
  schedule: "every 15 minutes",
  timeoutSeconds: 540,
  memory: "1GiB",
}, async () => {
  const pending = await db.collection("accountDeletionRequests")
    .where("status", "in", ["pending", "processing"])
    .get();
  for (const entry of pending.docs) {
    try {
      await processUid(entry.id);
    } catch (error) {
      logger.error(`Sweep failed for ${entry.id}`, error);
      await entry.ref.set({
        status: "pending",
        lastError: String(error),
      }, {merge: true});
    }
  }
});
