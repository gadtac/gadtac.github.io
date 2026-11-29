import { runTransaction } from "firebase/firestore";
import { db } from "../firebase";
import { ensureUserDocumentAtUid } from "../user-document";
import {
  purchaseItem,
  streakPatch,
  useGlucose,
  useHeartItem,
  diluteGlucose,
  type GlucoseFactor,
  type ShopItemId,
  type UserEconomy,
} from "./economy";

async function mutateUser(
  uid: string,
  mutate: (user: UserEconomy) => Record<string, unknown>
) {
  const ref = await ensureUserDocumentAtUid(uid);
  if (!ref) throw new Error("Could not find your profile.");

  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error("Could not find your profile.");
    const patch = mutate(snapshot.data() as UserEconomy);
    transaction.update(ref, patch as Record<string, any>);
    return patch;
  });
}

export async function syncStreak(uid: string) {
  const ref = await ensureUserDocumentAtUid(uid);
  if (!ref) return null;

  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) return null;
    const user = snapshot.data() as UserEconomy;
    const { next, changed, inventory } = streakPatch(user);
    if (changed) {
      transaction.update(ref, {
        streak: next.streak,
        streakAnchor: next.streakAnchor,
        frozenDates: next.frozenDates,
        inventory,
      });
    }
    return { ...next, inventory };
  });
}

export function buyShopItem(uid: string, itemId: ShopItemId) {
  return mutateUser(uid, (user) => purchaseItem(user, itemId));
}

export function drinkHeartItem(uid: string, itemId: "apple" | "goldenApple") {
  return mutateUser(uid, (user) => useHeartItem(user, itemId));
}

export function drinkGlucose(uid: string, factor: GlucoseFactor) {
  return mutateUser(uid, (user) => useGlucose(user, factor));
}

export function mixGlucose(uid: string, times: 2 | 4) {
  return mutateUser(uid, (user) => diluteGlucose(user, times));
}
