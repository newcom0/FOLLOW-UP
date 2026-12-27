// Do the circles make a sound when they are pressed (Yasser, 27 December 2026: "when I press on nodes it gives a sound that
// suits the theme, and make it so we can turn it off or not"): the person's choice, kept in this browser and the same in
// all its tabs. Its own switch: it has nothing to do with the music's.
import { useSyncExternalStore } from "react";

export const PRESS_KEY = "p3.press-sound";

const listeners = new Set<() => void>();
/** What was chosen while the browser refuses to store anything. */
let unsaved: string | null = null;

/** On until it is turned off. */
export const readPress = (text: string | null) => text !== "off";

export function pressNow(): boolean {
  try {
    return readPress(localStorage.getItem(PRESS_KEY));
  } catch {
    return readPress(unsaved);
  }
}
export function setPress(on: boolean) {
  unsaved = on ? "on" : "off";
  try {
    localStorage.setItem(PRESS_KEY, unsaved);
  } catch {
    // It holds until the page is closed.
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  const other = (e: StorageEvent) => (e.key === PRESS_KEY || e.key === null) && l();
  listeners.add(l);
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", other);
  };
};
export const usePress = (): boolean => useSyncExternalStore(subscribe, pressNow, () => true);
