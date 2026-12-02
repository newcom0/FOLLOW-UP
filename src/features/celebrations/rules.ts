// Who may celebrate a team and who sees the birthday moments. Pure functions used by the screens (to show only what a
// person may do) and by the demo backend (to refuse the rest); docs/backend.md section 23 lists them for the real server.
import type { User } from "@/shared/api/types";
import { isCeo } from "@/shared/lib/access";
import { daysBetween } from "@/shared/lib/utils";
import type { CelebrationKind } from "./types";

/** Celebrating a team (the client, 24 November 2026: "the monitor can choose a team and press a button"). And the CEO. */
export const canCelebrateTeams = (user: Pick<User, "role">) => isCeo(user) || user.role === "monitor";

export const CELEBRATION_KINDS: CelebrationKind[] = ["good", "big"];

export const CELEBRATION_LIMITS = {
  /** The sender's few words. */
  message: 200,
  /** A celebration nobody opened within these days is no longer shown (it would come too late). */
  showDays: 7,
};

/** The words of each kind (the dialog's choice, the card's title). */
export const KIND_WORDS: Record<CelebrationKind, { ar: string; en: string; title_ar: string; title_en: string; hint_ar: string; hint_en: string }> = {
  good: {
    ar: "عمل رائع",
    en: "Great work",
    title_ar: "عمل رائع!",
    title_en: "Great work!",
    hint_ar: "لعمل جيد أو أسبوع موفق: قصاصات ملوّنة.",
    hint_en: "For good work or a good week: confetti.",
  },
  big: {
    ar: "إنجاز كبير",
    en: "Big achievement",
    title_ar: "إنجاز كبير!",
    title_en: "A big achievement!",
    hint_ar: "لإطلاق مشروع أو هدف كبير: ألعاب نارية وكأس.",
    hint_en: "For a launch or a big goal: fireworks and a trophy.",
  },
};

/** The people a team's celebration reaches: its active members, but not the one who sends it. */
export const celebrationAudience = <T extends Pick<User, "id" | "active" | "team_id">>(teamId: number, users: T[], senderId: number) =>
  users.filter((u) => u.active && u.team_id === teamId && u.id !== senderId);

// ---------- the first-week welcome (the client, 2 December 2026) ----------
// "For the new accounts made by the monitor, a welcoming card just like the birthday one, for their first week."

/** How many days the welcome lasts: the first week. */
export const WELCOME_DAYS = 7;

/** Which day of their first week `today` is (1–7) for an account that started on `since`; none before or after. */
export function welcomeDay(since: string | undefined, today: string) {
  if (!since) return undefined;
  const n = daysBetween(since.slice(0, 10), today) + 1;
  return n >= 1 && n <= WELCOME_DAYS ? n : undefined;
}

/**
 * When a person's first week started. The account's own date when the server sends it (`created_at`). Without it, a
 * careful guess, kept in this browser: the first day it sees them, but only if they have no trace older than two days
 * (no notification from before), so the people who were already here are never welcomed as new. `remembered` is what
 * this browser kept from before: a day, or "no" (not new).
 */
export function welcomeStart(
  user: Pick<User, "created_at">,
  remembered: string | "no" | undefined,
  traces: string[],
  now: Date,
  today: string,
): { start?: string; remember?: string | "no" } {
  if (user.created_at) return { start: user.created_at.slice(0, 10) };
  if (remembered) return { start: remembered === "no" ? undefined : remembered };
  const old = traces.some((t) => now.getTime() - new Date(t).getTime() > 2 * 86_400_000);
  return old ? { remember: "no" } : { start: today, remember: today };
}
