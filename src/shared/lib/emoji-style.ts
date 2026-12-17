// Which emoji pictures a person sees: Apple's (the default since 17 December 2026, Yasser: "apple emojis … use them";
// made by scripts/make-emoji-apple.mjs), or Microsoft Fluent's flat ones (Ali, 15 December 2026: "a clearer emoji set,
// 2D if possible") or 3D ones (Yasser, 8 December 2026), both made by scripts/make-emoji.mjs. A choice of this
// browser, like the theme, saved in localStorage.
import { useSyncExternalStore } from "react";

export type EmojiStyle = "apple" | "flat" | "3d";

const KEY = "p3.emoji";
/** The folder of each set, under public/. */
export const EMOJI_FOLDER: Record<EmojiStyle, string> = { apple: "/emoji-apple", flat: "/emoji-flat", "3d": "/emoji" };

const listeners = new Set<() => void>();

function read(): EmojiStyle {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "3d" || saved === "flat" ? saved : "apple";
  } catch {
    return "apple";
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
    if (style === "apple") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, style);
  } catch {}
  listeners.forEach((l) => l());
}

export function useEmojiStyle(): EmojiStyle {
  return useSyncExternalStore(subscribe, read, () => "apple");
}
