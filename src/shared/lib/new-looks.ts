// "When adding a new theme, a sign or number should appear to notify them of a new theme, and it is gone when they click on
// the new theme" (Yasser, 31 December 2026). A theme says itself since when it is there (`since` in ./look.ts), and is new
// for a month: the number on the palette in the top row, and a sign on its picture in the list. Which ones a person has
// pressed is kept in this browser, where the chosen theme is kept too.
import { useSyncExternalStore } from "react";
import type { Look, LookInfo } from "./look";
import { looksHere } from "./looks-here";

export const SEEN_KEY = "p3.looks-seen";
const MONTH = 30 * 86_400_000;

/** The new ones among `looks` that are not in `seen`. */
export const newOnes = (looks: readonly LookInfo[], seen: readonly string[], now: number): Look[] =>
  looks.filter((l) => l.since && now - Date.parse(l.since) < MONTH && !seen.includes(l.key)).map((l) => l.key);

/** Also in a browser that refuses to store anything: until the page is closed. */
let unsaved: string[] = [];
function seenLooks(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(kept) ? [...kept, ...unsaved] : unsaved;
  } catch {
    return unsaved;
  }
}

const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  // Pressed in another tab.
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
};

/** The person pressed this theme, or wears it: it is not new for them any more. Only the new ones are written down. */
export function seeLook(key: Look) {
  if (!looksHere.some((l) => l.key === key && l.since)) return;
  const seen = seenLooks();
  if (seen.includes(key)) return;
  unsaved = [...unsaved, key];
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, key]));
  } catch {
    // Storage turned off: it holds until the page is closed.
  }
  listeners.forEach((l) => l());
}

const now = () => newOnes(looksHere, seenLooks(), Date.now()).join();
/** The themes that are new for this person. */
export function useNewLooks(): readonly string[] {
  const keys = useSyncExternalStore(subscribe, now, () => "");
  return keys ? keys.split(",") : [];
}
