import { getUserDocument } from "../user-document";
import { ratingColor } from "./rating";

export type RatingStyle = {
  rating: number;
  color: string;
};

const cache = new Map<string, RatingStyle>();
const inflight = new Map<string, Promise<RatingStyle>>();

export function invalidateRatingCache(uid?: string) {
  if (uid) cache.delete(uid);
  else cache.clear();
}

export function cachedRatingStyle(uid: string) {
  return cache.get(uid);
}

export async function loadRatingStyle(uid: string): Promise<RatingStyle> {
  const cached = cache.get(uid);
  if (cached) return cached;
  const pending = inflight.get(uid);
  if (pending) return pending;

  const request = (async () => {
    try {
      const snapshot = await getUserDocument(uid);
      const rating = Number(snapshot?.data()?.rating) || 0;
      const style = { rating, color: ratingColor(rating) };
      cache.set(uid, style);
      return style;
    } catch {
      return { rating: 0, color: "#ffffff" };
    } finally {
      inflight.delete(uid);
    }
  })();

  inflight.set(uid, request);
  return request;
}
