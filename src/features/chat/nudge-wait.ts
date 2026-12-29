// Who was nudged from this tab a moment ago: the button waits before the next one (NUDGE_EVERY_MS in nudge.ts), wherever
// it stands: in the chat, or on the person's profile.
import { useSyncExternalStore } from "react";
import { NUDGE_EVERY_MS } from "./nudge";

const waiting = new Set<number>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** This person was nudged: the next one in a while. The answer takes it back (it could not be sent). */
export function startWait(personId: number) {
  const over = () => {
    clearTimeout(timer);
    if (waiting.delete(personId)) emit();
  };
  const timer = setTimeout(over, NUDGE_EVERY_MS);
  waiting.add(personId);
  emit();
  return over;
}

export const useNudgeWait = (personId: number | undefined) =>
  useSyncExternalStore(subscribe, () => personId !== undefined && waiting.has(personId), () => false);
