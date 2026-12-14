// Special membership (Yasser, 14 December 2026): an employee whose colleagues rate them 4.6 stars or more gets it;
// everyone above an employee (team leader, department manager, monitoring officer, CEO, admin) has it already. Members
// get a badge emoji next to their name in the chat, a profile banner of their own, who has seen their messages, and two
// more themes. The server decides it and sends `special_member` with every person (docs/backend.md section 21).
import type { User } from "@/shared/api/types";

/** The stars an employee needs (the average of their visible ratings), from at least this many ratings. */
export const SPECIAL_MEMBER = { stars: 4.6, ratings: 3 } as const;

/** Does an employee earn it from these ratings' stars? The average to one decimal, like the ratings pages show it. */
export function earnsSpecial(scores: number[]) {
  if (scores.length < SPECIAL_MEMBER.ratings) return false;
  const average = Math.round((scores.reduce((s, x) => s + x, 0) / scores.length) * 10) / 10;
  return average >= SPECIAL_MEMBER.stars;
}

/** Is this person a special member? Anyone above an employee always is; an employee when the server says so. */
export const isSpecial = (person: Pick<User, "role" | "special_member">) => person.role !== "employee" || person.special_member === true;

/** An employee who earned it with their stars (the celebration when they come in is for them). */
export const earnedSpecial = (person: Pick<User, "role" | "special_member">) => person.role === "employee" && person.special_member === true;

/** The badges a member may pick to show next to their name (the first one when they picked none). */
export const SPECIAL_BADGES = ["💎", "👑", "🌟", "🔥", "🚀", "🦁", "🦅", "⚡"] as const;
