// Special membership (Yasser, 14 December 2026; 4 stars since 19 December 2026: "anyone who has the rating of 4 and
// more takes the membership"): an employee whose colleagues rate them 4 stars or more gets it;
// everyone above an employee (team leader, department manager, monitoring officer, CEO, admin) has it already. Members
// get a badge emoji next to their name in the chat, a profile banner of their own, who has seen their messages, and themes
// of their own (shared/lib/look.ts). The server decides it and sends `special_member` with every person (docs/backend.md section 21.1).
import type { User } from "@/shared/api/types";

/** The stars an employee needs (the average of their visible ratings), from at least this many ratings. */
export const SPECIAL_MEMBER = { stars: 4, ratings: 3 } as const;

/** Does an employee earn it from these ratings' stars? The average to one decimal, like the ratings pages show it. */
export function earnsSpecial(scores: number[]) {
  if (scores.length < SPECIAL_MEMBER.ratings) return false;
  const average = Math.round((scores.reduce((s, x) => s + x, 0) / scores.length) * 10) / 10;
  return average >= SPECIAL_MEMBER.stars;
}

/** Is this person a special member? Anyone above an employee always is; an employee when the server says so. */
export const isSpecial = (person: Pick<User, "role" | "special_member">) => person.role !== "employee" || person.special_member === true;

const MEMBER_HERE = "p3.member-here";
/** Kept in this browser at each sign-in: the last person who used it is a member (or is not). */
export function keepMemberHere(member: boolean) {
  try {
    if (member) localStorage.setItem(MEMBER_HERE, "1");
    else localStorage.removeItem(MEMBER_HERE);
  } catch {
    // Storage turned off: the sign-in page keeps the members' themes shut.
  }
}
/** On the sign-in page, where nobody is signed in yet: may the members' themes be chosen here? */
export function memberHere() {
  try {
    return localStorage.getItem(MEMBER_HERE) === "1";
  } catch {
    return false;
  }
}

/** An employee who earned it with their stars (the celebration when they come in is for them). */
export const earnedSpecial = (person: Pick<User, "role" | "special_member">) => person.role === "employee" && person.special_member === true;

/**
 * The scorpion in colours (Yasser, 17 December 2026: "put more scorpion variations"): the site's own drawing, recoloured
 * by scripts/make-badges.mjs into public/badges/<key>.webp. Their badge value is the key, not an emoji.
 */
export const SCORPIONS = {
  "scorpion-ruby": { ar: "عقرب ياقوتي", en: "Ruby scorpion" },
  "scorpion-gold": { ar: "عقرب ذهبي", en: "Gold scorpion" },
  "scorpion-onyx": { ar: "عقرب أسود", en: "Onyx scorpion" },
  "scorpion-ice": { ar: "عقرب جليدي", en: "Ice scorpion" },
  "scorpion-emerald": { ar: "عقرب زمردي", en: "Emerald scorpion" },
  "scorpion-amethyst": { ar: "عقرب بنفسجي", en: "Amethyst scorpion" },
} as const;

/** A badge drawn as the site's own picture (a coloured scorpion), not an emoji. */
export const isPictureBadge = (badge: string): badge is keyof typeof SCORPIONS => Object.hasOwn(SCORPIONS, badge);

/** The badges a member may pick to show next to their name (the first one when they picked none). */
export const SPECIAL_BADGES = ["💎", "👑", "🌟", "🔥", "🚀", "🦁", "🦅", "⚡", "🦂", ...(Object.keys(SCORPIONS) as (keyof typeof SCORPIONS)[]), "🐙"] as const;

/**
 * The banners a member may pick for their profile card, like Discord's: eight designs drawn by the site, or a picture
 * of their own (then `banner` is its address). The first one when they picked none.
 */
export const SPECIAL_BANNERS = [
  { key: "royal", ar: "ملكي", en: "Royal", css: "linear-gradient(135deg, #1a0f3d 0%, #4c2a9e 52%, #e6c36a 100%)" },
  { key: "dusk", ar: "غسق", en: "Dusk", css: "linear-gradient(135deg, #3b1f6e 0%, #b8417a 55%, #f0a35e 100%)" },
  { key: "aurora", ar: "شفق", en: "Aurora", css: "linear-gradient(120deg, #0a1f3d 0%, #1d4fb3 45%, #5fe3c8 100%)" },
  { key: "ocean", ar: "محيط", en: "Ocean", css: "linear-gradient(135deg, #062a5e 0%, #1a8fb5 58%, #9be7e0 100%)" },
  { key: "ember", ar: "جمر", en: "Ember", css: "linear-gradient(135deg, #2b0909 0%, #b3261e 52%, #f5b041 100%)" },
  { key: "forest", ar: "غابة", en: "Forest", css: "linear-gradient(135deg, #0c2618 0%, #2f6b3a 55%, #c5d86d 100%)" },
  { key: "rose", ar: "ورد", en: "Rose", css: "linear-gradient(135deg, #5e1238 0%, #d9577a 55%, #ffd6df 100%)" },
  { key: "night", ar: "ليل", en: "Night", css: "linear-gradient(135deg, #07070f 0%, #262645 60%, #6b6b9e 100%)" },
] as const;

export type BannerKey = (typeof SPECIAL_BANNERS)[number]["key"];

/** One of the eight designs (not a picture). */
export const isBannerKey = (banner: string | undefined): banner is BannerKey => SPECIAL_BANNERS.some((b) => b.key === banner);

/** A banner picture: the browser makes a 960×320 copy of the picked one (3 to 1, the card's shape). */
export const BANNER_PICTURE = {
  width: 960,
  height: 320,
  /** The biggest file a person may pick (before the browser makes it small). */
  maxPickBytes: 8 * 1024 * 1024,
  /** The biggest upload the server accepts: the browser sends about 30–150 KB. */
  maxUploadBytes: 400 * 1024,
} as const;
