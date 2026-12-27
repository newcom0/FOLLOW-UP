// Teams and people as nodes of the map: the teams, the performance and the ratings. Plain functions
// (tests/unit/nodes-map-people.test.ts).
import { Users } from "lucide-react";
import { presetPeriods, type Period, type PersonPerf, type TeamPerf } from "@/features/performance";
import { isFinished, type Project } from "@/features/projects";
import type { RatingSummary, TeamListRow } from "@/features/ratings";
import { urgentFirst, type Task } from "@/features/tasks";
import type { Team, User } from "@/shared/api/types";
import { arN, enN, G, W } from "@/shared/lib/count-words";
import type { Fmt } from "@/shared/lib/format";
import { daysBetween, today } from "@/shared/lib/utils";
import type { MapNode } from "@/shared/ui";
import { jobOf, nameOf, personFace } from "./faces";
import { addressOf, type Here } from "./place";
import { blockedNote, hear, lateNote } from "./words";
import { taskNode } from "./work";

/** More people than this under one node: their teams come first, and a team holds its people. */
export const GROUP_FROM = 12;
/** A team or a person nobody rated for this many days is waiting for a rating. */
export const WAIT_DAYS = 30;
export const NO_TEAM = "none";

/** An average as it stands in a circle: "★4.3". */
export const stars = (s?: Pick<RatingSummary, "average"> | null) => (s && s.average !== null ? `★${s.average.toFixed(1)}` : undefined);

const count = (n: number, words: (typeof W)[keyof typeof W], f: Fmt) => f.tr(arN(n, words), enN(n, words));
/** The stars in a circle, and what its red point is about, in words. */
export const saidStars = (s: Pick<RatingSummary, "average"> | null | undefined, f: Fmt) => (s && s.average !== null ? f.tr(`التقييم ${s.average.toFixed(1)} من 5`, `Rated ${s.average.toFixed(1)} of 5`) : undefined);
const saidDone = (perf: { completion: number }, f: Fmt) => f.tr(`الإنجاز ${f.pct(perf.completion)}`, `${f.pct(perf.completion)} done`);
const saidLate = (now: { late: number } | undefined, f: Fmt) => (now?.late ? lateNote(now.late, f) : undefined);
const saidBlocked = (now: { blocked: number } | undefined, f: Fmt) => (now?.blocked ? blockedNote(now.blocked, f) : undefined);

// ---------- who waits for a rating ----------

export const waits = (last: string | undefined, now: Date) => !last || now.getTime() - new Date(last).getTime() > WAIT_DAYS * 86_400_000;
/** When they were last rated, in a few words. */
export function lastRated(last: string | undefined, now: Date, f: Fmt) {
  if (!last) return f.tr("لم يُقيَّم بعد", "Not rated yet");
  const days = Math.max(0, daysBetween(today(0, new Date(last)), today(0, now)));
  // Counted in days however long ago: "rated 40 days ago" says more here than a date.
  return days === 0 ? f.tr("قُيِّم اليوم", "Rated today") : days === 1 ? f.tr("قُيِّم أمس", "Rated yesterday") : f.tr(`قُيِّم قبل ${arN(days, G.day)}`, `Rated ${days} days ago`);
}
/** The ones waiting longest first: never rated, then the oldest rating. */
export const longestFirst = <T extends { last?: string }>(rows: T[]) => [...rows].sort((a, b) => (a.last ?? "").localeCompare(b.last ?? ""));

// ---------- teams ----------

export function teamNode(row: TeamListRow, now: TeamPerf | undefined, f: Fmt): MapNode {
  const red = !!now && now.late + now.blocked > 0;
  const people = count(row.member_count, W.member, f);
  return {
    key: `t${row.team.id}`,
    label: nameOf(row.team, f.lang),
    href: `/teams/${row.team.id}`,
    note: row.team.trial ? f.tr(`تجريبي، ${people}`, `Trial, ${people}`) : people,
    weight: Math.min(1, 0.5 + Math.min(row.member_count, 20) / 50 + (red ? 0.1 : 0)),
    face: stars(row.ratings) ?? <Users />,
    alert: red,
    more: [
      ...(now
        ? [
            { label: f.tr("مفتوحة", "Open"), value: String(now.left) },
            { label: f.tr("متأخرة", "Late"), value: String(now.late), bad: now.late > 0 },
            { label: f.tr("متوقفة", "Blocked"), value: String(now.blocked), bad: now.blocked > 0 },
          ]
        : []),
      ...(row.ratings ? [{ label: f.tr("التقييمات", "Ratings"), value: String(row.ratings.count) }] : []),
    ],
    hint: hear(f, saidStars(row.ratings, f), saidLate(now, f), saidBlocked(now, f)),
  };
}

/** The team's leader first, then the others by name. */
export const leaderFirst = <T extends Pick<User, "id" | "name">>(members: T[], leadId?: number | null) =>
  [...members].sort((a, b) => Number(b.id === leadId) - Number(a.id === leadId) || a.name.localeCompare(b.name, "ar"));

export function memberNode(u: User, team: Team, now: PersonPerf | undefined, rated: RatingSummary | undefined, href: string, f: Fmt): MapNode {
  const lead = u.id === team.lead_id;
  const red = !!now && now.late + now.blocked > 0;
  const job = lead ? f.tr("قائد الفريق", "Team leader") : jobOf(u, f.lang);
  return {
    key: `u${u.id}`,
    label: nameOf(u, f.lang),
    href,
    note: job,
    weight: lead ? 0.95 : 0.6,
    face: personFace(u, f.lang),
    photo: true,
    person: u.id,
    alert: red,
    more: [
      ...(now
        ? [
            { label: f.tr("مفتوحة", "Open"), value: String(now.assigned - now.done) },
            { label: f.tr("متأخرة", "Late"), value: String(now.late), bad: now.late > 0 },
            { label: f.tr("متوقفة", "Blocked"), value: String(now.blocked), bad: now.blocked > 0 },
          ]
        : []),
      ...(stars(rated) ? [{ label: f.tr("التقييم", "Rating"), value: rated!.average!.toFixed(1) }] : []),
    ],
    hint: hear(f, saidLate(now, f), saidBlocked(now, f)),
  };
}

// ---------- performance ----------

/** `perf`: over the chosen period (the ring). `now`: today only, so the red point is for what is late now. */
export function workerNode(u: User, perf: PersonPerf | undefined, now: PersonPerf | undefined, rated: RatingSummary | undefined, href: string, f: Fmt): MapNode {
  const late = now?.late ?? 0;
  const blocked = now?.blocked ?? 0;
  const had = !!perf?.assigned;
  return {
    key: `u${u.id}`,
    label: nameOf(u, f.lang),
    href,
    note: late ? lateNote(late, f) : blocked ? blockedNote(blocked, f) : had ? f.tr(`${perf.done} من ${perf.assigned} منجزة`, `${perf.done} of ${perf.assigned} done`) : f.tr("لا مهام", "No tasks"),
    // Bigger with the work they carry, and bigger still when some of it is late.
    weight: Math.min(1, 0.5 + Math.min(perf?.assigned ?? 0, 20) / 60 + (late + blocked ? 0.15 : 0)),
    face: personFace(u, f.lang),
    photo: true,
    person: u.id,
    ring: had ? perf.completion : undefined,
    alert: late + blocked > 0,
    more: had
      ? [
          { label: f.tr("الإنجاز", "Done"), value: f.pct(perf.completion) },
          ...(perf.on_time === null ? [] : [{ label: f.tr("في الموعد", "On time"), value: f.pct(perf.on_time) }]),
          { label: f.tr("متأخرة", "Late"), value: String(late), bad: late > 0 },
          ...(stars(rated) ? [{ label: f.tr("التقييم", "Rating"), value: rated!.average!.toFixed(1) }] : []),
        ]
      : [],
    // The line under it already says what is late, else what is stopped, else what is done.
    hint: hear(f, had && late + blocked > 0 && saidDone(perf, f), late > 0 && saidBlocked(now, f)),
  };
}

/** Late or stopped work first, then whoever carries the most. */
export const troubledFirst = (people: PersonPerf[], now: Map<number, PersonPerf>) => {
  const bad = (p: PersonPerf) => (now.get(p.user_id)?.late ?? 0) + (now.get(p.user_id)?.blocked ?? 0);
  return [...people].sort((a, b) => bad(b) - bad(a) || b.assigned - a.assigned);
};

/** A team as a group of the performance: how much of its work is done. `team` null: the people in no team. */
export function groupNode(team: Pick<Team, "id" | "name" | "name_en"> | null, people: number, perf: TeamPerf | undefined, now: TeamPerf | undefined, href: string, f: Fmt): MapNode {
  const red = !!now && now.late + now.blocked > 0;
  return {
    key: `g${team?.id ?? NO_TEAM}`,
    label: team ? nameOf(team, f.lang) : f.tr("بلا فريق", "No team"),
    href,
    note: now?.late ? lateNote(now.late, f) : now?.blocked ? blockedNote(now.blocked, f) : count(people, W.person, f),
    weight: Math.min(1, 0.5 + Math.min(people, 20) / 50 + (red ? 0.1 : 0)),
    face: perf?.assigned ? f.pct(perf.completion) : <Users />,
    ring: perf?.assigned ? perf.completion : undefined,
    alert: red,
    more: perf
      ? [
          { label: f.tr("منجزة", "Done"), value: `${perf.done}/${perf.assigned}` },
          { label: f.tr("المخطَّط", "Planned"), value: f.pct(perf.planned) },
          { label: f.tr("متأخرة", "Late"), value: String(now?.late ?? 0), bad: !!now?.late },
          { label: f.tr("متوقفة", "Blocked"), value: String(now?.blocked ?? 0), bad: !!now?.blocked },
        ]
      : [],
    hint: hear(f, !!perf?.assigned && saidDone(perf, f), red && count(people, W.person, f), !!now?.late && saidBlocked(now, f)),
  };
}

export const teamKeyOf = (u?: Pick<User, "team_id">) => (u?.team_id ? String(u.team_id) : NO_TEAM);

/** People under their teams, the biggest team first and those in no team last. */
export function byTeam<T>(rows: T[], teamOf: (row: T) => string): { key: string; rows: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const r of rows) {
    const key = teamOf(r);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups].map(([key, list]) => ({ key, rows: list })).sort((a, b) => Number(a.key === NO_TEAM) - Number(b.key === NO_TEAM) || b.rows.length - a.rows.length);
}

/** A person's open tasks from every project they are in, the late ones first. */
export function openTaskNodes(items: { project: Project; task: Task }[], who: User | undefined, f: Fmt, today: string): MapNode[] {
  const projects = new Map(items.map((i) => [i.task.id, i.project]));
  const people = new Map(who ? [[who.id, who]] : []);
  return urgentFirst(
    items.map((i) => i.task),
    today,
    (t) => isFinished(projects.get(t.id)!, t),
  ).map((t) => {
    const node = taskNode(projects.get(t.id)!, t, people, f, today);
    // They are all this person's: their sub-tasks say more than the same picture again.
    return { ...node, photo: false, face: t.subtasks_total ? `${t.subtasks_done}/${t.subtasks_total}` : undefined };
  });
}

// ---------- the ratings ----------

/** Someone (or a team) to rate: bigger while they wait for it. A press opens the form beside them. */
export function rateNode(who: { user: User } | { team: Team }, ratings: RatingSummary | null, now: Date, press: () => void, f: Fmt): MapNode {
  const last = ratings?.last?.created_at;
  const waiting = waits(last, now);
  const base = "user" in who ? { key: `u${who.user.id}`, label: nameOf(who.user, f.lang), face: personFace(who.user, f.lang), photo: true, person: who.user.id } : { key: `t${who.team.id}`, label: nameOf(who.team, f.lang), face: stars(ratings) ?? <Users /> };
  return {
    ...base,
    press,
    note: lastRated(last, now, f),
    weight: waiting ? 0.8 : 0.5,
    more: ratings?.count
      ? [
          { label: f.tr("المتوسط", "Average"), value: ratings.average!.toFixed(1) },
          { label: f.tr("التقييمات", "Ratings"), value: String(ratings.count) },
        ]
      : [],
    hint: hear(f, "team" in who && saidStars(ratings, f), f.tr("اضغط للتقييم", "Press to rate")),
  };
}

// ---------- the period, kept in the address ----------

const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
export type PeriodKey = keyof ReturnType<typeof presetPeriods>;
export const PERIODS: PeriodKey[] = ["d30", "d90", "year"];
export const periodName = (key: PeriodKey | null, f: Fmt) =>
  key === "d30" ? f.tr("آخر 30 يوماً", "Last 30 days") : key === "d90" ? f.tr("آخر 90 يوماً", "Last 90 days") : key === "year" ? f.tr("هذه السنة", "This year") : f.tr("فترة أخرى", "Another period");

/** The period an address asks for: `?period=d30`, or two days (`?from=…&to=…`); 90 days when it says nothing. */
export function periodOf({ query }: Here, today: string): Period {
  const from = query.get("from"), to = query.get("to");
  if (isDay(from) && isDay(to) && from <= to) return { from, to };
  const presets = presetPeriods(today);
  return presets[PERIODS.find((k) => k === query.get("period")) ?? "d90"];
}

export const periodKeyOf = (p: Period, today: string): PeriodKey | null => {
  const presets = presetPeriods(today);
  return PERIODS.find((k) => presets[k].from === p.from && presets[k].to === p.to) ?? null;
};

/** The same period in an address. */
export function periodQuery(p: Period, today: string): Record<"period" | "from" | "to", string | null> {
  const key = periodKeyOf(p, today);
  return { period: key && key !== "d90" ? key : null, from: key ? null : p.from, to: key ? null : p.to };
}

/** Another address of the performance, with the period that is chosen here. */
export function inPeriod(here: Here, path: string, more: Record<string, string | null> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ period: here.query.get("period"), from: here.query.get("from"), to: here.query.get("to"), ...more })) if (v) q.set(k, v);
  return addressOf(path, q);
}
