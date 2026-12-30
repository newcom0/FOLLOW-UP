// What stands over the free map, under the app's bar: the person's own shortcuts and the notices
// (shared/shell/nodes-frame.tsx). The frame says where on the screen they end, and the map begins there (node-map.tsx).
import { useSyncExternalStore } from "react";

/** 0: there is nothing but the bar. */
let end = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function tellOverMap(at: number) {
  const now = Math.round(at);
  if (now === end) return;
  end = now;
  listeners.forEach((l) => l());
}
export const useOverMap = () => useSyncExternalStore(subscribe, () => end);
