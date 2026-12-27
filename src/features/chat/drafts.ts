// What a person was writing in each chat and hasn't sent, like Telegram's drafts: it is in the box again when the chat
// is opened again, and the list of chats says so. Kept in this tab (it is there after a reload, gone when it closes).
import { useSyncExternalStore } from "react";
import type { ChatKey } from "./types";

export interface Draft {
  text: string;
  /** Who was called by name in it. */
  mentions: number[];
}

const STORE = "p3.chat-drafts";
const NONE: Record<string, Draft> = {};
let all: Record<string, Draft> | null = null;
const listeners = new Set<() => void>();
const nameOf = (me: number, key: ChatKey) => `${me}/${key}`;

function read() {
  if (all) return all;
  try {
    all = JSON.parse(sessionStorage.getItem(STORE) ?? "{}") as Record<string, Draft>;
  } catch {
    all = {};
  }
  return all;
}

export const draftOf = (me: number, key: ChatKey): Draft | undefined => read()[nameOf(me, key)];

/** Keep it, or (nothing left in the box) forget it. */
export function keepDraft(me: number, key: ChatKey, draft: Draft | null) {
  const { [nameOf(me, key)]: before, ...rest } = read();
  if (!draft && !before) return;
  if (draft && before?.text === draft.text && before.mentions.length === draft.mentions.length) return;
  all = draft ? { ...rest, [nameOf(me, key)]: draft } : rest;
  try {
    sessionStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    /* no room, or not allowed: it is still kept until the page is closed */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** This person's draft in a chat, by the chat's key. */
export function useDrafts(me: number) {
  const drafts = useSyncExternalStore(subscribe, read, () => NONE);
  return (key: ChatKey): string | undefined => drafts[nameOf(me, key)]?.text;
}
