// One clock that ticks every minute for the whole page: every "for 3 hours" on the board reads it, so a board with a
// hundred cards has one timer, not a hundred, and all the cards move on together. It stops when nothing reads it.
import { useSyncExternalStore } from "react";

let now = Date.now();
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function subscribe(l: () => void) {
  listeners.add(l);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((fn) => fn());
    }, 60_000);
  }
  return () => {
    listeners.delete(l);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** The time now (ms), new every minute. 0 while the page is drawn ahead of the browser (nothing time-based shows then). */
export function useMinuteClock() {
  return useSyncExternalStore(subscribe, () => now, () => 0);
}
