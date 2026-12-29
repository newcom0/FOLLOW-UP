// The window "what do I work on today" is opened from the top bar and, on a phone, from the account menu. It is drawn
// once, by the button (components/today-projects.tsx), so whether it is open is kept here.
import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();
const set = (to: boolean) => {
  open = to;
  listeners.forEach((l) => l());
};
export const openToday = () => set(true);
export const closeToday = () => set(false);
export const useTodayOpen = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => open,
    () => false,
  );
