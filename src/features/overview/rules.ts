// The overview: who may open it, and what is counted out of its answer. Pure (tests/unit/overview.test.ts).
import type { User } from "@/shared/api/types";
import { hasAdminRights, isCeo } from "@/shared/lib/access";
import type { PresenceNow } from "@/shared/lib/presence";
import { today } from "@/shared/lib/utils";
import type { Happening, Overview } from "./types";

/** Everyone's status and work in one place: the CEO, the monitor and the system admin (Yasser, 27 December 2026). */
export const canSeeOverview = (user: Pick<User, "role" | "admin_rights">) => isCeo(user) || hasAdminRights(user);

export type OverviewPeriod = "today" | "yesterday" | "week";
export const PERIODS: OverviewPeriod[] = ["today", "yesterday", "week"];
/** The first day of what is asked for: a week, so the three periods need one answer. */
export const firstDay = (now = new Date()) => today(-6, now);

/** The ones of a period, by the day on the reader's own clock. */
export function within(list: Happening[], period: OverviewPeriod, now = new Date()): Happening[] {
  if (period === "week") return list.filter((h) => today(0, new Date(h.at)) >= firstDay(now));
  const day = today(period === "today" ? 0 : -1, now);
  return list.filter((h) => today(0, new Date(h.at)) === day);
}

export const byPerson = (list: Happening[], id: number) => list.filter((h) => h.actor_id === id);
export const inProject = (list: Happening[], id: number) => list.filter((h) => h.project_id === id);

/** What someone is on now, as the main person or as one of the participants. */
export const doingNow = (o: Pick<Overview, "doing">, person: number) => o.doing.filter((t) => t.assignee_id === person || t.helper_ids?.includes(person));

export interface OverviewCounts {
  /** Online, idle or busy. */
  online?: number;
  /** Said which projects they work on today. */
  working?: number;
  /** Things done today, by everyone. */
  done?: number;
  /** Projects something happened in today. */
  updated?: number;
}

/** The four numbers of the main circle; one that isn't known yet is left out. */
export function countsOf(happenings: Happening[] | undefined, presence: PresenceNow | null, now = new Date()): OverviewCounts {
  const todays = happenings && within(happenings, "today", now);
  return {
    online: presence?.people.filter((p) => p.status !== "offline").length,
    working: presence?.people.filter((p) => p.projects.length > 0).length,
    done: todays?.length,
    updated: todays && new Set(todays.map((h) => h.project_id)).size,
  };
}

const RANK = { online: 0, dnd: 1, idle: 2, offline: 3 } as const;
/** The ones who are here first, then the ones who were here last. */
export function presentFirst<T extends { id: number }>(users: T[], presence: PresenceNow | null): T[] {
  const of = new Map(presence?.people.map((p) => [p.user_id, p]));
  const rank = (u: T) => RANK[of.get(u.id)?.status ?? "offline"];
  return [...users].sort((a, b) => rank(a) - rank(b) || (rank(a) === 3 ? (of.get(b.id)?.since ?? "").localeCompare(of.get(a.id)?.since ?? "") : 0) || a.id - b.id);
}
