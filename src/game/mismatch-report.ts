import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { ratingStatus } from "./rating";

export type RatingMismatch = {
  storedRating: number;
  computedRating: number;
  storedStatus: string | null;
  expectedStatus: string;
  inflated: boolean;
  tierMismatch: boolean;
};

function asInt(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : null;
}

function asStatus(value: unknown) {
  if (typeof value !== "string") return null;
  const next = value.trim();
  return next && next !== "Unranked" ? next : null;
}

export function inspectRatingIntegrity(input: {
  storedRating: unknown;
  storedStatus?: unknown;
  computedRating: number;
}): RatingMismatch | null {
  const computedRating = Math.max(0, Math.floor(input.computedRating));
  const storedRating = asInt(input.storedRating);
  const storedStatus = asStatus(input.storedStatus);
  const displayRating = storedRating ?? computedRating;
  const expectedStatus = ratingStatus(Math.max(0, displayRating));
  const inflated = storedRating !== null && storedRating > computedRating + 1;
  const tierMismatch = storedStatus !== null && storedStatus !== expectedStatus;

  if (!inflated && !tierMismatch) return null;

  return {
    storedRating: displayRating,
    computedRating,
    storedStatus,
    expectedStatus,
    inflated,
    tierMismatch,
  };
}

export async function reportRatingMismatch(
  suspectUid: string,
  mismatch: RatingMismatch
) {
  const reporterUID = auth.currentUser?.uid;
  if (!reporterUID || !suspectUid) return;

  const reportId = `rating-${suspectUid}-${mismatch.storedRating}-${mismatch.computedRating}`;
  try {
    await setDoc(doc(db, "mismatchReports", reportId), {
      kind: "rating-tier",
      summary: mismatch.tierMismatch
        ? `Rating ${mismatch.storedRating} should be ${mismatch.expectedStatus}, stored tier was ${mismatch.storedStatus}.`
        : `Stored rating ${mismatch.storedRating} (${mismatch.expectedStatus}) does not match computed ${mismatch.computedRating} (${storedTierLabel(mismatch.computedRating)}).`,
      suspectUid,
      storedRating: mismatch.storedRating,
      computedRating: mismatch.computedRating,
      storedStatus: mismatch.storedStatus || "",
      expectedStatus: mismatch.expectedStatus,
      inflated: mismatch.inflated,
      tierMismatch: mismatch.tierMismatch,
      reporterUID,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Could not report rating mismatch.", error);
  }
}

function storedTierLabel(rating: number) {
  return ratingStatus(Math.max(0, rating));
}
