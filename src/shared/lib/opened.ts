import { useSyncExternalStore } from "react";

/**
 * A window that buttons in different places open: they and the one place that draws it share this. `T`: what it is open
 * on (whose profile), or only `true`.
 */
export function opened<T extends string | number | true = true>() {
  let at: T | null = null;
  const listeners = new Set<() => void>();
  const set = (to: T | null) => {
    at = to;
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  return {
    open: (on: T) => set(on),
    close: () => set(null),
    useOpen: () => useSyncExternalStore(subscribe, () => at, () => null),
  };
}
