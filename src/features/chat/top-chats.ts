// The chats a person put on top of their list, like Telegram's pinned chats. Their own arrangement, kept in this
// browser: nobody else sees it.
import { useSyncExternalStore } from "react";
import type { ChatKey } from "./types";

/** As many as fit at the top without hiding the rest. */
export const MOST_ON_TOP = 5;
const NONE: ChatKey[] = [];
const STORE = "p3.chats-on-top.";
const kept = new Map<number, ChatKey[]>();
const listeners = new Set<() => void>();

function read(me: number) {
  const known = kept.get(me);
  if (known) return known;
  let list = NONE;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORE + me) ?? "[]");
    if (Array.isArray(saved)) list = saved.filter((k): k is ChatKey => typeof k === "string").slice(0, MOST_ON_TOP);
  } catch {
    /* none kept */
  }
  kept.set(me, list);
  return list;
}

/** Put a chat on top (the newest first), or take it down. */
export function putOnTop(me: number, key: ChatKey, on: boolean) {
  const rest = read(me).filter((k) => k !== key);
  const next = on ? [key, ...rest].slice(0, MOST_ON_TOP) : rest;
  kept.set(me, next);
  try {
    localStorage.setItem(STORE + me, JSON.stringify(next));
  } catch {
    /* not allowed: it lasts until the page is closed */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useTopChats = (me: number) => useSyncExternalStore(subscribe, () => read(me), () => NONE);
