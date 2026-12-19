"use client";
import { useSyncExternalStore } from "react";

/**
 * Notifications a person swiped away (TSK-1148, 19 December 2026). Hiding one marks it read on the server; that it is
 * hidden is kept on this device only (the server has no "hide"), per person, and the notifications page can show them
 * all again. At most the latest 500 are kept: the server sends only the latest 100 anyway.
 */
const keyOf = (me: number) => `p3.hidden-notifications.${me}`;
const CHANGED = "p3-hidden-notifications";
const EMPTY: number[] = [];
const cache = new Map<string, { raw: string | null; ids: number[] }>();

function read(me: number): number[] {
  const key = keyOf(me);
  const raw = localStorage.getItem(key);
  const seen = cache.get(key);
  if (seen && seen.raw === raw) return seen.ids; // the same list each time, or React would draw again and again
  let ids: number[] = [];
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) ids = parsed.filter((x): x is number => Number.isInteger(x));
  } catch {
    ids = [];
  }
  cache.set(key, { raw, ids });
  return ids;
}

function write(me: number, ids: number[]) {
  localStorage.setItem(keyOf(me), JSON.stringify(ids.slice(-500)));
  window.dispatchEvent(new Event(CHANGED));
}

const subscribe = (done: () => void) => {
  window.addEventListener(CHANGED, done);
  window.addEventListener("storage", done); // another tab
  return () => {
    window.removeEventListener(CHANGED, done);
    window.removeEventListener("storage", done);
  };
};

/** The hidden notifications of `me`, and ways to hide one or show them all again. */
export function useHiddenNotifications(me: number) {
  const ids = useSyncExternalStore(subscribe, () => read(me), () => EMPTY);
  return {
    hidden: new Set(ids),
    hide: (id: number) => write(me, [...read(me).filter((x) => x !== id), id]),
    showAll: () => write(me, []),
  };
}
