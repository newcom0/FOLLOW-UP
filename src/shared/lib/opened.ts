import { useSyncExternalStore } from "react";

/** A window that buttons in different places open: they and the one place that draws it share this. */
export function opened() {
  let open = false;
  const listeners = new Set<() => void>();
  const set = (to: boolean) => {
    open = to;
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  return {
    open: () => set(true),
    close: () => set(false),
    useOpen: () => useSyncExternalStore(subscribe, () => open, () => false),
  };
}
