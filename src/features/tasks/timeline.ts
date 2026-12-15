// The project timeline (the client, 29 November 2026: "make our tasks just like Jira, a timeline to see what, when and
// who"): each task is a bar from its start day to its due day, in rows grouped by phase, person or sprint, with today,
// the sprints, lateness and the tasks each one waits for. Pure functions (no React), tested in
// tests/unit/timeline.test.ts. The timeline reads the task fields the server already sends and saves a dragged bar with
// the ordinary task edit (PATCH /tasks/:id {start, due}), so it needs nothing new from the backend.
import { isDone, lateDays, type Project, type Sprint } from "@/features/projects";
import type { StatusTone } from "@/shared/api/types";
import { daysBetween, matches, today as dayOf } from "@/shared/lib/utils";
import { makesLoop } from "./rules";
import type { Task, TaskPatch } from "./types";

export type Zoom = "weeks" | "months" | "quarters";
export const ZOOMS: Zoom[] = ["weeks", "months", "quarters"];

/** How wide one day is at each zoom, in px. */
export const DAY_WIDTH: Record<Zoom, number> = { weeks: 46, months: 18, quarters: 6 };

export type GroupBy = "phase" | "person" | "sprint" | "none";

/** A day `n` days after `iso` (before it when negative). */
export const addDays = (iso: string, n: number) => dayOf(n, new Date(iso + "T00:00:00"));

/**
 * A day the timeline can draw: "YYYY-MM-DD", a real date, within ten years of today. Anything else (a day the server
 * stored in another shape, a typo such as the year 0202 or 2206) is left out, as if the task had no day: once, such a
 * day made the timeline loop for ever and freeze the page (15 December 2026).
 */
export function usableDay(day: unknown, today: string): day is string {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const time = new Date(day + "T00:00:00").getTime();
  if (Number.isNaN(time) || dayOf(0, new Date(time)) !== day) return false;
  return Math.abs(daysBetween(today, day)) <= 3653;
}

/** The days a bar covers, both included. `point`: the task has only one of its two days (shown as a short mark). */
export interface Bar {
  start: string;
  end: string;
  point: boolean;
  /** Days past the due day when the task isn't done (0 = not late): the late part runs from the due day to today. */
  late: number;
}

/** A task's bar, or none when it has neither a start nor a due day. */
export function barOf(project: Pick<Project, "statuses">, task: Pick<Task, "start" | "due" | "status">, today: string): Bar | undefined {
  const own = { start: usableDay(task.start, today) ? task.start : undefined, due: usableDay(task.due, today) ? task.due : undefined };
  const start = own.start ?? own.due;
  const end = own.due ?? own.start;
  if (!start || !end) return undefined;
  return { start, end: end < start ? start : end, point: !own.start || !own.due, late: lateDays(project, { ...task, due: own.due }, today) };
}

/** The days the timeline shows: the project, its sprints, every bar and today, with a week before and two after. */
export function timelineRange(project: Pick<Project, "start" | "end">, bars: Bar[], sprints: Pick<Sprint, "start" | "end">[], today: string) {
  const days = [project.start, project.end, today, ...bars.flatMap((b) => [b.start, b.end]), ...sprints.flatMap((s) => [s.start, s.end])].filter((d) => usableDay(d, today)).sort();
  const from = addDays(days[0], -7);
  const to = addDays(days[days.length - 1], 14);
  return { from, to, days: daysBetween(from, to) + 1 };
}

/** Where a day starts on the timeline, in px from the timeline's start edge (the right in Arabic, the left in English). */
export const dayX = (from: string, day: string, dayWidth: number) => daysBetween(from, day) * dayWidth;

/** A stretch of the header: a month, a week, a day or a quarter, cut to the range. `start` is its first shown day. */
export interface Segment {
  start: string;
  days: number;
}

/**
 * The header's pieces from `from` to `to`. Weeks start on Saturday (the Iraqi working week). Every piece is cut to the
 * range, so the first and the last may be short.
 */
export function segments(from: string, to: string, unit: "day" | "week" | "month" | "quarter"): Segment[] {
  const out: Segment[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return out;
  let day = from;
  // Never for ever: each step moves forward, and at most about 20 years of days.
  while (day <= to && out.length < 8000) {
    const d = new Date(day + "T00:00:00");
    let next: string;
    if (unit === "day") next = addDays(day, 1);
    else if (unit === "week") next = addDays(day, ((6 - d.getDay() + 7) % 7) || 7);
    else {
      const months = unit === "month" ? 1 : 3 - (d.getMonth() % 3);
      next = dayOf(0, new Date(d.getFullYear(), d.getMonth() + months, 1));
    }
    const end = next > to ? addDays(to, 1) : next;
    out.push({ start: day, days: daysBetween(day, end) });
    if (!(next > day)) break;
    day = next;
  }
  return out;
}

/** The header at each zoom: the top row and the bottom row. */
export const HEADER_UNITS: Record<Zoom, [top: "month" | "quarter", bottom: "day" | "week" | "month"]> = {
  weeks: ["month", "day"],
  months: ["month", "week"],
  quarters: ["quarter", "month"],
};

/** The zoom that suits a range: weeks for up to about six weeks, months up to about eight months, then quarters. */
export const zoomFor = (days: number): Zoom => (days <= 45 ? "weeks" : days <= 240 ? "months" : "quarters");

/** One group of rows. `key`: a phase, a person or a sprint id ("none" = without one; "all" when not grouped). */
export interface TimelineGroup {
  key: string;
  tasks: Task[];
}

/** Earliest first; tasks with no days last; then by code, so the order never jumps. */
export function byStart(a: Task, b: Task) {
  const as = a.start ?? a.due;
  const bs = b.start ?? b.due;
  if (as !== bs) return !as ? 1 : !bs ? -1 : as < bs ? -1 : 1;
  return a.code.localeCompare(b.code);
}

/**
 * The rows in groups, in the project's order: phases as the project lists them, people as `people` lists them,
 * sprints by their start day (the backlog last). "none" (no phase, nobody, no sprint) always comes last. Empty
 * groups are left out.
 */
export function groupTasks(tasks: Task[], by: GroupBy, project: Pick<Project, "phases">, sprints: Pick<Sprint, "id" | "start">[], people: { id: number }[]): TimelineGroup[] {
  const sorted = [...tasks].sort(byStart);
  if (by === "none") return sorted.length ? [{ key: "all", tasks: sorted }] : [];
  const keyOf = (t: Task) => String((by === "phase" ? t.phase_id : by === "person" ? t.assignee_id : t.sprint_id) ?? "none");
  const order =
    by === "phase"
      ? project.phases.map((p) => String(p.id))
      : by === "person"
        ? people.map((p) => String(p.id))
        : [...sprints].sort((a, b) => (a.start < b.start ? -1 : 1)).map((s) => String(s.id));
  const keys = [...order, ...new Set(sorted.map(keyOf).filter((k) => k !== "none" && !order.includes(k))), "none"];
  return keys.map((key) => ({ key, tasks: sorted.filter((t) => keyOf(t) === key) })).filter((g) => g.tasks.length);
}

/** A group's span (its earliest start to its latest end) and how much of it is done, for the group's summary bar. */
export function groupSpan(project: Pick<Project, "statuses">, tasks: Task[], today: string) {
  const bars = tasks.map((t) => barOf(project, t, today)).filter((b): b is Bar => !!b);
  if (!bars.length) return undefined;
  const done = tasks.filter((t) => isDone(project, t)).length;
  return {
    start: bars.map((b) => b.start).sort()[0],
    end: bars.map((b) => b.end).sort().at(-1)!,
    ratio: tasks.length ? done / tasks.length : 0,
  };
}

/**
 * The arrows between tasks: `to` waits for `from`. `clash`: the waiting task starts before the other one is due, and
 * that one isn't done yet (Jira shows such a line in red: the plan can't work as drawn).
 */
export interface DependencyLink {
  from: number;
  to: number;
  clash: boolean;
}

export function dependencyLinks(project: Pick<Project, "statuses">, tasks: Task[], today: string): DependencyLink[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const out: DependencyLink[] = [];
  for (const t of tasks) {
    for (const id of t.depends_on ?? []) {
      const before = byId.get(id);
      if (!before) continue;
      const a = barOf(project, before, today);
      const b = barOf(project, t, today);
      if (!a || !b) continue;
      out.push({ from: before.id, to: t.id, clash: !isDone(project, before) && b.start <= a.end });
    }
  }
  return out;
}

/** What a drag does: the whole bar moves, or only its start edge or its end edge. */
export type DragEdge = "move" | "start" | "end";

/**
 * The bar after dragging it `days` days (later when positive). An edge never passes the other one (a task of at least
 * one day). Moving a task that has only a due day moves just that day.
 */
export function dragBar(bar: Pick<Bar, "start" | "end">, edge: DragEdge, days: number) {
  if (edge === "move") return { start: addDays(bar.start, days), end: addDays(bar.end, days) };
  if (edge === "start") {
    const start = addDays(bar.start, days);
    return { start: start > bar.end ? bar.end : start, end: bar.end };
  }
  const end = addDays(bar.end, days);
  return { start: bar.start, end: end < bar.start ? bar.start : end };
}

/** The change to save after a drag, or undefined when nothing changed. Only the days the drag touched are sent. */
export function dragPatch(task: Pick<Task, "start" | "due">, bar: Pick<Bar, "start" | "end">, edge: DragEdge, days: number): TaskPatch | undefined {
  if (!days) return undefined;
  const next = dragBar(bar, edge, days);
  const patch: TaskPatch = {};
  if (edge === "move") {
    if (task.start) patch.start = next.start;
    if (task.due) patch.due = next.end;
    // A task with only a due day (or only a start) has one day: moving it moves that one.
    if (!task.start && !task.due) return undefined;
  } else if (edge === "start") {
    if (next.start !== (task.start ?? bar.start) || !task.start) patch.start = next.start;
  } else if (next.end !== (task.due ?? bar.end) || !task.due) patch.due = next.end;
  const same = (patch.start === undefined || patch.start === task.start) && (patch.due === undefined || patch.due === task.due);
  return same ? undefined : patch;
}

// ---- Like Jira's timeline (the client, 30 November 2026: "make the timeline just like Jira's") ----

/** The four kinds of status the timeline filters and counts by (a project's own statuses each belong to one). */
export type StatusCategory = "todo" | "doing" | "blocked" | "done";
export const STATUS_CATEGORIES: StatusCategory[] = ["todo", "doing", "blocked", "done"];

export function categoryOf(tone: StatusTone): StatusCategory {
  if (tone === "done" || tone === "cancelled") return "done"; // finished
  if (tone === "blocked") return "blocked";
  if (tone === "new" || tone === "todo") return "todo";
  return "doing"; // in progress, in review, testing
}

/** How many of the tasks are in each kind of status, for a phase's progress bar. */
export function statusSplit(project: Pick<Project, "statuses">, tasks: Pick<Task, "status">[]) {
  const out: Record<StatusCategory, number> = { todo: 0, doing: 0, blocked: 0, done: 0 };
  for (const t of tasks) out[categoryOf(project.statuses.find((s) => s.key === t.status)?.tone ?? "new")]++;
  return out;
}

/** The timeline's own search and status filter, on top of the board's (a person, late…). */
export function timelineFilter(project: Pick<Project, "statuses">, tasks: Task[], q: string, categories: StatusCategory[]) {
  return tasks.filter(
    (t) => matches(q, t.code, t.title) && (!categories.length || categories.includes(categoryOf(project.statuses.find((s) => s.key === t.status)?.tone ?? "new"))),
  );
}

/** A task with no days, placed by a click on its row: it starts on that day and runs a working week (5 days). */
export const SCHEDULE_DAYS = 5;
export const scheduleAt = (day: string): TaskPatch => ({ start: day, due: addDays(day, SCHEDULE_DAYS - 1) });

/**
 * Whether `waiting` may be made to wait for `first` (a link drawn on the timeline): not itself, not twice, not a loop
 * (the two could never both be done), and not more than the limit a task may wait for.
 */
export function canLink(waiting: Pick<Task, "id" | "depends_on">, first: Pick<Task, "id">, all: Pick<Task, "id" | "depends_on">[], limit: number) {
  if (waiting.id === first.id) return "self";
  const now = waiting.depends_on ?? [];
  if (now.includes(first.id)) return "already";
  if (now.length >= limit) return "limit";
  if (makesLoop(waiting.id, [first.id], all)) return "loop";
  return "ok";
}

/** The warning a bar shows (Jira's ⚠), or none: late, or it starts before a task it waits for is due. */
export function warningOf(link: DependencyLink[], task: Pick<Task, "id">, bar: Pick<Bar, "late"> | undefined): "late" | "clash" | undefined {
  if (link.some((l) => l.to === task.id && l.clash)) return "clash";
  if (bar && bar.late > 0) return "late";
  return undefined;
}
