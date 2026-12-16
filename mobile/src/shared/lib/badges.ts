// Small counts the frame shows (the bell's unread number). The feature that knows the number sets it (the
// notifications feature); the frame only reads it, so shared code never imports a feature.
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let unread = 0;

export function setUnread(n: number) {
  if (n === unread) return;
  unread = n;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Unread notifications of the signed-in person. */
export const useUnread = () => useSyncExternalStore(subscribe, () => unread);
