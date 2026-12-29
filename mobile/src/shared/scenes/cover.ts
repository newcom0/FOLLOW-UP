// A window that is as large as the page covers the scene behind the map: it rests until it can be seen again.
import { useSyncExternalStore } from "react";

let covered = false;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const now = () => covered;

export function coverScenes(on: boolean) {
  if (on === covered) return;
  covered = on;
  listeners.forEach((l) => l());
}
export const useScenesCovered = (): boolean => useSyncExternalStore(subscribe, now);
