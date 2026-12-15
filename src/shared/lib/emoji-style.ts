// Which emoji pictures a person sees (Ali, 15 December 2026: "a clearer emoji set, 2D if possible"): Fluent's flat
// ones (the default, clearer at small sizes) or its 3D ones (round and shiny like the iPhone's, Yasser, 8 December
// 2026). A choice of this browser, like the theme, saved in localStorage. Both sets are made by scripts/make-emoji.mjs.
import { useSyncExternalStore } from "react";

export type EmojiStyle = "flat" | "3d";

const KEY = "p3.emoji";
/** The folder of each set, under public/. */
export const EMOJI_FOLDER: Record<EmojiStyle, string> = { flat: "/emoji-flat", "3d": "/emoji" };

const listeners = new Set<() => void>();

function read(): EmojiStyle {
  try {
    return localStorage.getItem(KEY) === "3d" ? "3d" : "flat";
  } catch {
    return "flat";
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  // Another tab changed it: follow.
  const onStorage = (e: StorageEvent) => e.key === KEY && l();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function setEmojiStyle(style: EmojiStyle) {
  try {
    if (style === "flat") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, style);
  } catch {}
  listeners.forEach((l) => l());
}

export function useEmojiStyle(): EmojiStyle {
  return useSyncExternalStore(subscribe, read, () => "flat");
}
