// When something was said, as a chat writes it: the clock in the message itself, and in the list of chats the clock
// today, the day's name this week, then the date (like Telegram). Tested in tests/unit/chat-when.test.ts.
import type { Lang } from "@/shared/lib/format";
import { daysAgo } from "./rules";

const LOCALE: Record<Lang, string> = { ar: "ar-IQ-u-nu-latn", en: "en-GB" };
const make = (o: Intl.DateTimeFormatOptions) => ({ ar: new Intl.DateTimeFormat(LOCALE.ar, o), en: new Intl.DateTimeFormat(LOCALE.en, o) });
const CLOCK = make({ hour: "2-digit", minute: "2-digit" });
const WEEKDAY = make({ weekday: "long" });
const DAY = make({ day: "numeric", month: "long" });
const DAY_AND_YEAR = make({ day: "numeric", month: "long", year: "numeric" });
const SHORT = make({ day: "numeric", month: "numeric", year: "2-digit" });

export const clockOf = (iso: string, lang: Lang) => CLOCK[lang].format(new Date(iso));

/** The pill above a day's first message: "today", "yesterday", the date, and the year when it is another one. */
export function dayName(iso: string, lang: Lang, now = new Date()) {
  const ago = daysAgo(iso, now);
  if (ago === 0) return lang === "ar" ? "اليوم" : "Today";
  if (ago === 1) return lang === "ar" ? "أمس" : "Yesterday";
  const at = new Date(iso);
  return (at.getFullYear() === now.getFullYear() ? DAY : DAY_AND_YEAR)[lang].format(at);
}

/** In the list of chats, where there is little room. */
export function listTime(iso: string, lang: Lang, now = new Date()) {
  const ago = daysAgo(iso, now);
  if (ago <= 0) return clockOf(iso, lang);
  if (ago === 1) return lang === "ar" ? "أمس" : "Yesterday";
  return (ago < 7 ? WEEKDAY : SHORT)[lang].format(new Date(iso));
}
