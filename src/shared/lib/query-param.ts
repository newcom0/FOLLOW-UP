// A tab or a filter kept in the page's address (?tab=people), so a link from anywhere (also from the same page) can
// open the page already on it, and the back button and a shared link keep it. Built on Next.js's useSearchParams, which
// follows every navigation and window.history.pushState and replaceState; the signed-in layout gives it the <Suspense> it needs.
import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** When each key was last set, so quick changes (typing a search) make one history step, not one per letter. */
const lastSet = new Map<string, number>();
const TYPING_MS = 1000;

/**
 * One value from the address. `allowed` (optional) keeps it to known values: anything else reads as the fallback.
 * Setting it adds a history step, so the back arrow returns to the view, tab or filter before (Yasser, 14 December
 * 2026: "tabs should be steps"); a free value (no `allowed` list) changed again within a second replaces that step
 * (typing a search). The fallback removes it from the address, for a clean one.
 */
export function useQueryParam<T extends string = string>(key: string, fallback: T, allowed?: readonly T[]): [T, (value: T) => void] {
  const v = useSearchParams().get(key);
  const value = v === null || (allowed && !allowed.includes(v as T)) ? fallback : (v as T);
  const free = !allowed;
  const set = useCallback(
    (next: T) => {
      const url = new URL(window.location.href);
      if (next === fallback || next === "") url.searchParams.delete(key);
      else url.searchParams.set(key, next);
      if (url.href === window.location.href) return;
      const now = Date.now();
      // Typing: a free value (a search, no `allowed` list) changed again within a second. A tab is always a step.
      const typing = free && now - (lastSet.get(key) ?? 0) < TYPING_MS;
      lastSet.set(key, now);
      if (typing) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
    },
    [key, fallback, free],
  );
  return [value, set];
}
