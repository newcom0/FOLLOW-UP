// When the reminder of the themes comes and goes (theme-reminder.tsx), without React: tests/unit/theme-reminder.test.ts.
import { isWorld, type Look } from "@/shared/lib/look";
import { looksHere } from "@/shared/lib/looks-here";

/** How long it stays. The mouse on it, or the keyboard in it, stops the count. */
export const SECONDS = 12;
/** The page is seen first. */
export const WAIT = 2;
/** "off": this browser asked not to be reminded. */
export const REMINDER_KEY = "p3.theme-reminder";

/** One number says it all: it counts down each second, first the wait, then what the person sees. */
export type Part = "waiting" | "shown" | "leaving" | "gone";
export const partOf = (left: number): Part => (left > SECONDS ? "waiting" : left > 0 ? "shown" : left === 0 ? "leaving" : "gone");

export interface Visit {
  /** The person asked not to be reminded. */
  off: boolean;
  /** The page before this one: document.referrer, or what it was before the site itself sent them to the sign-in page. */
  from: string;
  /** location.origin */
  site: string;
  /** The page was loaded again (F5). */
  again: boolean;
}

/**
 * Is this somebody opening the site? Not when the person asked for no reminder, and not in a tab they opened from a page
 * of the site itself (a task in a new tab): they were here already.
 */
export function isOpening({ off, from, site, again }: Visit) {
  if (off) return false;
  if (again) return true;
  return !from || !URL.canParse(from) || new URL(from).origin !== site;
}

/** The themes it shows in small: the ones with a scene, but not the one in use, nor one this person can't choose. */
export const themesToShow = (now: Look, member: boolean) => looksHere.filter((l) => isWorld(l.key) && l.key !== now && (member || !l.special));
