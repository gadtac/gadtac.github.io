import { collection, getDocs } from "firebase/firestore";
import { db } from "./firebase";

export async function getNextProblemNumber(): Promise<number> {
  const snapshot = await getDocs(collection(db, "problems"));
  let highest = 999;

  snapshot.forEach((entry) => {
    const value = entry.data().number;
    if (typeof value === "number" && value > highest) highest = value;
  });

  const nextNumber = highest + 1;
  if (!Number.isSafeInteger(nextNumber)) {
    throw new Error("Could not determine a valid problem number.");
  }

  return nextNumber;
}
