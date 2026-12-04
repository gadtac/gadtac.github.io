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
  await db.collection("portfolioSettings").doc(uid).delete();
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
    await deleteSubcollection(userRef, "savedUtterances");
    await userRef.delete();
  }
  const legacy = await db.collection("users").where("id", "==", uid).get();
  for (const extra of legacy.docs) {
    await deleteSubcollection(extra.ref, "streaks");
    await deleteSubcollection(extra.ref, "notifications");
    await deleteSubcollection(extra.ref, "savedUtterances");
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
