import { useEffect, useRef, useState } from "react";
import { markdownHasBrokenMath } from "../game/math-preview";

const BROKEN_MATH_HOLD_MS = 700;
const LOCAL_EDIT_LIMIT = 6;

function isLocalEdit(previous: string, next: string) {
  let start = 0;
  const shared = Math.min(previous.length, next.length);
  while (start < shared && previous[start] === next[start]) start += 1;
  let end = 0;
  while (
    end < previous.length - start &&
    end < next.length - start &&
    previous[previous.length - 1 - end] === next[next.length - 1 - end]
  ) {
    end += 1;
  }
  return (
    previous.length - start - end <= LOCAL_EDIT_LIMIT &&
    next.length - start - end <= LOCAL_EDIT_LIMIT
  );
}

/**
 * While a formula is briefly unfinished (`$x$` → `$x{$` → `$x{}$`), keep showing
 * the last source KaTeX could render. A pause reveals the real text; a completed
 * formula updates immediately.
 */
export function useStableMathPreview(source: string) {
  const [shown, setShown] = useState(source);
  const shownRef = useRef(source);
  const previousSource = useRef(source);
  const brokenShown = useRef<boolean | null>(null);
  const latest = useRef(source);
  const timer = useRef<number | null>(null);
  latest.current = source;

  useEffect(() => {
    if (timer.current) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }

    const previous = previousSource.current;
    previousSource.current = source;
    if (brokenShown.current === null) {
      brokenShown.current = markdownHasBrokenMath(shownRef.current);
    }
    if (source === shownRef.current) return;

    const broken = markdownHasBrokenMath(source);
    if (!broken || brokenShown.current || !isLocalEdit(previous, source)) {
      shownRef.current = source;
      brokenShown.current = broken;
      setShown(source);
      return;
    }

    timer.current = window.setTimeout(() => {
      timer.current = null;
      const next = latest.current;
      const nextBroken = markdownHasBrokenMath(next);
      shownRef.current = next;
      brokenShown.current = nextBroken;
      setShown(next);
    }, BROKEN_MATH_HOLD_MS);

    return () => {
      if (timer.current) {
        window.clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, [source]);

  return shown;
}
