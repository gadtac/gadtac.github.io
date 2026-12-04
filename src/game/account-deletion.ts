import {
  EmailAuthProvider,
  GithubAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { auth, db, functions } from "../firebase";
import { getUserDocument } from "../user-document";
import { NAMELESS_SCHOLAR } from "./nameless-scholar";

export class AccountDeletionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountDeletionError";
  }
}

async function reauthenticate(user: User, password: string) {
  const providers = user.providerData.map((entry) => entry.providerId);
  if (providers.includes("password")) {
    if (!user.email) {
      throw new AccountDeletionError("email-required");
    }
    if (!password.trim()) {
      throw new AccountDeletionError("password-required");
    }
    await reauthenticateWithCredential(
      user,
      EmailAuthProvider.credential(user.email, password)
    );
    return;
  }
  if (providers.includes("github.com")) {
    await reauthenticateWithPopup(user, new GithubAuthProvider());
    return;
  }
  throw new AccountDeletionError("reauth-unsupported");
}

async function updateMatching(
  snapshots: QueryDocumentSnapshot<DocumentData>[],
  patch: Record<string, string>
) {
  for (let index = 0; index < snapshots.length; index += 400) {
    const batch = writeBatch(db);
    snapshots.slice(index, index + 400).forEach((entry) => {
      batch.update(entry.ref, patch);
    });
    await batch.commit();
  }
}

async function deleteMatching(snapshots: QueryDocumentSnapshot<DocumentData>[]) {
  for (let index = 0; index < snapshots.length; index += 400) {
    const batch = writeBatch(db);
    snapshots.slice(index, index + 400).forEach((entry) => {
      batch.delete(entry.ref);
    });
    await batch.commit();
  }
}

async function anonymizeGammaTree(uid: string) {
  const gammas = await getDocs(collection(db, "gammas"));
  for (const gamma of gammas.docs) {
    const data = gamma.data();
    if (data.ownerUID === uid) {
      await updateDoc(gamma.ref, { ownerNickname: NAMELESS_SCHOLAR });
    }

    try {
      await updateDoc(doc(gamma.ref, "people", uid), { nickname: NAMELESS_SCHOLAR });
    } catch {
      // Owners and some member docs cannot be rewritten by the client.
    }

    const forums = await getDocs(collection(gamma.ref, "forums"));
    for (const forum of forums.docs) {
      if (forum.data().createdBy === uid) {
        await updateDoc(forum.ref, { createdByNickname: NAMELESS_SCHOLAR });
      }
      const posts = await getDocs(collection(forum.ref, "posts"));
      for (const post of posts.docs) {
        if (post.data().authorUID === uid) {
          await updateDoc(post.ref, { authorNickname: NAMELESS_SCHOLAR });
        }
        const comments = await getDocs(collection(post.ref, "comments"));
        await updateMatching(
          comments.docs.filter((entry) => entry.data().authorUID === uid),
          { authorNickname: NAMELESS_SCHOLAR }
        );
      }
    }

    const chats = await getDocs(collection(gamma.ref, "chats"));
    for (const chat of chats.docs) {
      if (chat.data().createdBy === uid) {
        await updateDoc(chat.ref, { createdByNickname: NAMELESS_SCHOLAR });
      }
      const posts = await getDocs(collection(chat.ref, "posts"));
      for (const post of posts.docs) {
        if (post.data().authorUID === uid) {
          await updateDoc(post.ref, { authorNickname: NAMELESS_SCHOLAR });
        }
        const comments = await getDocs(collection(post.ref, "comments"));
        await updateMatching(
          comments.docs.filter((entry) => entry.data().authorUID === uid),
          { authorNickname: NAMELESS_SCHOLAR }
        );
      }
    }
  }
}

async function clientSidePurge(uid: string) {
  await deleteDoc(doc(db, "portfolioSettings", uid));
  await deleteMatching(
    (await getDocs(collection(db, "users", uid, "savedUtterances"))).docs
  );

  const problems = await getDocs(
    query(collection(db, "problems"), where("creatorUID", "==", uid))
  );
  await updateMatching(problems.docs, { creator: NAMELESS_SCHOLAR });

  for (const problem of problems.docs) {
    try {
      await updateDoc(doc(problem.ref, "difficultyVotes", uid), {
        nickname: NAMELESS_SCHOLAR,
      });
    } catch {
      // Vote may not exist.
    }
  }

  const papers = await getDocs(
    query(collection(db, "papers"), where("authorId", "==", uid))
  );
  await updateMatching(papers.docs, { author: NAMELESS_SCHOLAR });

  const problemSets = await getDocs(
    query(collection(db, "problemSets"), where("ownerUID", "==", uid))
  );
  await updateMatching(problemSets.docs, { ownerName: NAMELESS_SCHOLAR });

  const courses = await getDocs(
    query(collection(db, "courses"), where("ownerUID", "==", uid))
  );
  await updateMatching(courses.docs, { ownerName: NAMELESS_SCHOLAR });

  const epsilons = await getDocs(
    query(collection(db, "epsilons"), where("authorUID", "==", uid))
  );
  await updateMatching(epsilons.docs, { authorNickname: NAMELESS_SCHOLAR });

  for (const epsilon of [...epsilons.docs, ...(await getDocs(collection(db, "epsilons"))).docs]) {
    const comments = await getDocs(collection(epsilon.ref, "comments"));
    await updateMatching(
      comments.docs.filter((entry) => entry.data().authorUID === uid),
      { authorNickname: NAMELESS_SCHOLAR }
    );
  }

  const notebooks = await getDocs(
    query(collection(db, "notebooks"), where("owner", "==", uid))
  );
  await deleteMatching(notebooks.docs);

  const localProblems = await getDocs(
    query(collection(db, "localProblems"), where("ownerId", "==", uid))
  );
  await deleteMatching(localProblems.docs);

  const messages = await getDocs(
    query(collection(db, "messages"), where("author", "==", uid))
  );
  await deleteMatching(messages.docs);

  await anonymizeGammaTree(uid);

  const users = await getDocs(collection(db, "users"));
  for (const other of users.docs) {
    if (other.id === uid || other.data().id === uid) continue;
    const data = other.data();
    const friends = Array.isArray(data.friends) ? data.friends : [];
    const blocked = Array.isArray(data.blocked) ? data.blocked : [];
    const sent = Array.isArray(data.sentFriendRequests) ? data.sentFriendRequests : [];
    const accepted = Array.isArray(data.acceptedFriendRequests)
      ? data.acceptedFriendRequests
      : [];
    const nextFriends = friends.filter((item: string) => item !== uid);
    const nextBlocked = blocked.filter((item: string) => item !== uid);
    const nextSent = sent.filter((item: string) => item !== uid);
    const nextAccepted = accepted.filter((item: string) => item !== uid);
    if (
      nextFriends.length !== friends.length ||
      nextBlocked.length !== blocked.length
    ) {
      try {
        await updateDoc(other.ref, { friends: nextFriends, blocked: nextBlocked });
      } catch {
        // Rules may reject some friend-list writes.
      }
    }
    if (nextSent.length !== sent.length || nextAccepted.length !== accepted.length) {
      try {
        await updateDoc(other.ref, {
          sentFriendRequests: nextSent,
          acceptedFriendRequests: nextAccepted,
        });
      } catch {
        // Ignore lists the client cannot rewrite.
      }
    }
  }

  const profile = await getUserDocument(uid);
  if (profile) {
    await updateDoc(profile.ref, {
      nickname: NAMELESS_SCHOLAR,
      email: "",
      showEmail: false,
      schools: [],
      workplaces: [],
      photoURL: "",
      displayName: NAMELESS_SCHOLAR,
      friends: [],
      blocked: [],
      sentFriendRequests: [],
      acceptedFriendRequests: [],
      notifications: [],
      inventory: {},
      solvedProblems: [],
      solveMap: {},
    });
    await deleteDoc(profile.ref);
  }
}

export async function withdrawAccount(password: string) {
  const user = auth.currentUser;
  if (!user) {
    throw new AccountDeletionError("not-signed-in");
  }

  await reauthenticate(user, password);

  await setDoc(doc(db, "accountDeletionRequests", user.uid), {
    uid: user.uid,
    status: "pending",
    requestedAt: serverTimestamp(),
  });

  try {
    const requestAccountDeletion = httpsCallable(functions, "requestAccountDeletion");
    await requestAccountDeletion();
  } catch (error) {
    console.error("Cloud Function deletion failed; running client purge.", error);
    await clientSidePurge(user.uid);
  }

  try {
    await deleteUser(user);
  } catch (error) {
    console.error("Auth user deletion failed after data purge.", error);
  }

  await signOut(auth);
}

export function usesPasswordProvider(user: User | null) {
  return Boolean(user?.providerData.some((entry) => entry.providerId === "password"));
}
