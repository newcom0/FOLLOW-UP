// The nudge: "look, I am talking to you" (the CEO, 29 December 2026: "an option like a vibration, that alerts the user
// that I am talking to them, with emoji like «attention» and the others"). In a private chat only. It is a message like
// any other, whose text is one emoji and a mark nobody sees or types, so it needs nothing new from the server, and an
// app that doesn't know it shows the emoji (docs/backend.md section 11i). Pure functions, tested in Node.
import { isOneEmoji } from "./rules";
import type { Message } from "./types";

/** Unicode's "invisible separator", after the emoji. It has no width, and trimming a text leaves it. */
export const NUDGE_MARK = "\u2063";

/** The ready ones, each with a word for it. Any other emoji can be sent too, without one. */
export const NUDGES: { emoji: string; ar: string; en: string }[] = [
  { emoji: "⚠️", ar: "انتباه", en: "Attention" },
  { emoji: "👋", ar: "أهلاً", en: "Hello" },
  { emoji: "❓", ar: "سؤال", en: "A question" },
  { emoji: "⏰", ar: "عاجل", en: "Urgent" },
  { emoji: "📞", ar: "مكالمة", en: "A call" },
  { emoji: "‼️", ar: "مهم", en: "Important" },
  { emoji: "🙏", ar: "من فضلك", en: "Please" },
  { emoji: "👏", ar: "أحسنت", en: "Well done" },
];

export const nudgeBody = (emoji: string) => emoji + NUDGE_MARK;

/** A text as it is read: the mark is only for the nudge itself, never in what is copied, typed or previewed. */
export const withoutMark = (text: string) => text.replaceAll(NUDGE_MARK, "");

/** The emoji of a message that is a nudge. One passed on, deleted, or in a chat of several people is not one. */
export function nudgeOf(m: Pick<Message, "body"> & Partial<Pick<Message, "chat" | "deleted" | "forwarded">>): string | undefined {
  if (m.deleted || m.forwarded || !m.chat?.startsWith("d-") || !m.body.endsWith(NUDGE_MARK)) return undefined;
  const emoji = withoutMark(m.body);
  return isOneEmoji(emoji) ? emoji : undefined;
}

type Tr = (ar: string, en: string) => string;

/** The word under a nudge: its own ("Attention"), or simply what it is. */
export function nudgeWord(emoji: string, tr: Tr) {
  const ready = NUDGES.find((n) => n.emoji === emoji);
  return ready ? tr(ready.ar, ready.en) : tr("تنبيه", "Nudge");
}

/** One at a time to the same person: the next one waits this long, and the other side is not shaken more often either. */
export const NUDGE_EVERY_MS = 10_000;

/** One that comes this late (the computer was asleep) is an unread message, not a knock on the door. */
export const NUDGE_FRESH_MS = 10 * 60_000;

/** Is this new nudge to be felt now: a fresh one, and not right after another in the same chat? `last`: when that was. */
export const nudgeRings = (m: Pick<Message, "created_at">, now: number, last?: number) =>
  now - new Date(m.created_at).getTime() < NUDGE_FRESH_MS && (last === undefined || now - last >= NUDGE_EVERY_MS);
