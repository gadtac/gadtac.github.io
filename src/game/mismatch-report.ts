import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { ratingStatus } from "./rating";

export type RatingMismatch = {
  storedRating: number | null;
  computedRating: number;
  storedStatus: string | null;
  expectedStatus: string;
  inflated: boolean;
  tierMismatch: boolean;
};

function asRating(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asStatus(value: unknown) {
  if (typeof value !== "string") return null;
  const next = value.trim();
  return next || null;
}

export function inspectRatingIntegrity(input: {
  storedRating: unknown;
  storedStatus?: unknown;
  computedRating: number;
}): RatingMismatch | null {
  const computedRating = Math.max(0, Math.floor(input.computedRating));
  const storedRating = asRating(input.storedRating);
  const storedStatus = asStatus(input.storedStatus);
  const expectedStatus = ratingStatus(computedRating);
  const ratingMismatch = storedRating === null || storedRating !== computedRating;
  const inflated = storedRating !== null && storedRating > computedRating;
  const tierMismatch = storedStatus !== null && storedStatus !== expectedStatus;

  if (!ratingMismatch && !tierMismatch) return null;

  return {
    storedRating,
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

  const reportId =
    `rating-${suspectUid}-${mismatch.storedRating ?? "missing"}-${mismatch.computedRating}`;
  const ratingMismatch =
    mismatch.storedRating === null || mismatch.storedRating !== mismatch.computedRating;
  const summary = [
    ratingMismatch
      ? `Stored rating ${mismatch.storedRating ?? "missing"} does not match computed ${mismatch.computedRating} (${mismatch.expectedStatus}).`
      : "",
    mismatch.tierMismatch
      ? `Stored tier ${mismatch.storedStatus} should be ${mismatch.expectedStatus}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  try {
    await setDoc(doc(db, "mismatchReports", reportId), {
      kind: "rating-tier",
      summary,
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
