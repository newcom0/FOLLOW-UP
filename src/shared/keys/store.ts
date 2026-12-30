// The keys each person chose for themself, on this device: only what differs from ./commands.ts is kept.
import { useMemo, useSyncExternalStore } from "react";
import { getSessionUser } from "@/shared/lib/session";
import { clash, type Combo } from "./combo";
import { COMMANDS } from "./commands";

export type Chosen = Record<string, Combo[]>;
const place = () => `p3.keys.${getSessionUser()?.id ?? 0}`;
const CHANGED = "p3:keys";

const raw = () => (typeof window === "undefined" ? "" : (window.localStorage.getItem(place()) ?? ""));
export function read(text: string): Chosen {
  try {
    const all: unknown = JSON.parse(text || "{}");
    if (!all || typeof all !== "object") return {};
    return Object.fromEntries(Object.entries(all).filter(([key, v]) => COMMANDS.some((c) => c.key === key) && Array.isArray(v) && v.every((x) => typeof x === "string"))) as Chosen;
  } catch {
    return {};
  }
}

/** What each command answers to now. */
export const keysOf = (chosen: Chosen): Record<string, Combo[]> => Object.fromEntries(COMMANDS.map((c) => [c.key, chosen[c.key] ?? c.keys]));

/** Gives a command its new keys; another command that had them, or a part of them, is left without. */
export function give(chosen: Chosen, command: string, combo: Combo): Chosen {
  const now = keysOf(chosen);
  const next: Chosen = { ...chosen, [command]: [combo] };
  for (const c of COMMANDS) if (c.key !== command && now[c.key].some((k) => clash(k, combo))) next[c.key] = now[c.key].filter((k) => !clash(k, combo));
  return next;
}
export const takenBy = (chosen: Chosen, command: string, combo: Combo) => COMMANDS.filter((c) => c.key !== command && (chosen[c.key] ?? c.keys).some((k) => clash(k, combo)));

function save(chosen: Chosen) {
  const same = (c: (typeof COMMANDS)[number]) => JSON.stringify(chosen[c.key]) === JSON.stringify(c.keys);
  const left = Object.fromEntries(COMMANDS.filter((c) => chosen[c.key] && !same(c)).map((c) => [c.key, chosen[c.key]]));
  if (Object.keys(left).length) window.localStorage.setItem(place(), JSON.stringify(left));
  else window.localStorage.removeItem(place());
  window.dispatchEvent(new Event(CHANGED));
}

export const chosenNow = () => read(raw());
export const setKeys = (command: string, combo: Combo) => save(give(chosenNow(), command, combo));
/** One command with its own first keys again; whoever has them now gives them back. */
export function back(chosen: Chosen, command: string): Chosen {
  const own = COMMANDS.find((c) => c.key === command)?.keys ?? [];
  const next = Object.fromEntries(Object.entries(chosen).filter(([key]) => key !== command));
  const hers = (k: Combo) => own.some((o) => clash(o, k));
  for (const c of COMMANDS) if (c.key !== command && (chosen[c.key] ?? c.keys).some(hers)) next[c.key] = (chosen[c.key] ?? c.keys).filter((k) => !hers(k));
  return next;
}
export const resetKeys = (command?: string) => save(command ? back(chosenNow(), command) : {});

function listen(tell: () => void) {
  window.addEventListener(CHANGED, tell);
  window.addEventListener("storage", tell);
  return () => {
    window.removeEventListener(CHANGED, tell);
    window.removeEventListener("storage", tell);
  };
}
export function useChosenKeys() {
  const text = useSyncExternalStore(listen, raw, () => "");
  return useMemo(() => read(text), [text]);
}
/** The keys of one command, to say them beside a button. */
export function useKeysOf(command: string): Combo[] {
  const chosen = useChosenKeys();
  return keysOf(chosen)[command] ?? [];
}
