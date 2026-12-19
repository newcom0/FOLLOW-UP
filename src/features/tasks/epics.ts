// The tracks (محاور, the epics) of a project: what each one holds, how far along it is, and where its planets and
// moons sit on the galaxy (components/epic-sky.tsx, epic-stage.tsx). Plain functions, so they can be tested without a
// browser.
import type { Epic, Subtask, Task } from "./types";

/** How many tracks the project's sky shows at once, and how many tasks round one track (the rest on other pages). */
export const EPIC_PAGE = 8;
export const EPIC_TASK_PAGE = 8;

/** The key of the tasks in no track (their own dim planet). */
export const NO_EPIC = 0;

export interface EpicStats {
  /** Tasks in it, finished ones counted, and the share finished. */
  total: number;
  done: number;
  open: number;
  /** Open tasks past their due day. */
  late: number;
  ratio: number;
  /** Its tasks' sub-tasks, ticked and all. */
  subDone: number;
  subTotal: number;
  /** The people on its open tasks (main person first, each once). */
  people: number[];
}

/** The tasks of one track (`NO_EPIC`: the tasks in none, or in a track that no longer exists). */
export function tasksOf<T extends Pick<Task, "epic_id">>(epicId: number, tasks: T[], epics: Pick<Epic, "id">[]): T[] {
  if (epicId !== NO_EPIC) return tasks.filter((t) => t.epic_id === epicId);
  const known = new Set(epics.map((e) => e.id));
  return tasks.filter((t) => !t.epic_id || !known.has(t.epic_id));
}

/** What a track holds: its tasks counted (`finished`: done or cancelled), the late ones, its sub-tasks and its people. */
export function epicStats<T extends Pick<Task, "due" | "subtasks_done" | "subtasks_total" | "assignee_id" | "helper_ids">>(
  tasks: T[],
  finished: (t: T) => boolean,
  today: string,
): EpicStats {
  const done = tasks.filter(finished).length;
  const open = tasks.filter((t) => !finished(t));
  const people: number[] = [];
  for (const t of open) for (const id of [t.assignee_id, ...(t.helper_ids ?? [])]) if (id && !people.includes(id)) people.push(id);
  return {
    total: tasks.length,
    done,
    open: open.length,
    late: open.filter((t) => t.due && t.due < today).length,
    ratio: tasks.length ? done / tasks.length : 0,
    subDone: tasks.reduce((n, t) => n + t.subtasks_done, 0),
    subTotal: tasks.reduce((n, t) => n + t.subtasks_total, 0),
    people,
  };
}

/** One task's sub-tasks, in their order. */
export function stepsOf(taskId: number, subtasks: Subtask[]): Subtask[] {
  return subtasks.filter((s) => s.task_id === taskId).sort((a, b) => a.position - b.position);
}

export interface Spot {
  x: number;
  y: number;
}

/**
 * `n` places evenly round an ellipse (`rx` wide, `ry` tall) about its middle, the first at the top, going clockwise.
 * Numbers in px from the middle. One alone sits at the top; none gives none.
 */
export function ringSpots(n: number, rx: number, ry: number, startDeg = -90): Spot[] {
  if (n <= 0) return [];
  return Array.from({ length: n }, (_, i) => {
    const a = ((startDeg + (360 / n) * i) * Math.PI) / 180;
    return { x: Math.round(Math.cos(a) * rx), y: Math.round(Math.sin(a) * ry) };
  });
}

/** A planet's size in px from how many tasks it holds: from `min` (none) up to `max` (12 or more). */
export function planetSize(tasks: number, min = 58, max = 92) {
  return Math.round(min + (max - min) * Math.min(1, tasks / 12));
}

/**
 * A track's colour: six fixed hues, clearly apart in every theme (the themes' own planet colours are close to each
 * other in some of them, so tracks could not be told apart). Blue, rose, green, gold, violet, sky.
 */
export const EPIC_COLORS = ["#6f9bff", "#f26d9b", "#46d39a", "#f4c152", "#a98bff", "#4fcfee"] as const;
export const epicColor = (tone: number) => EPIC_COLORS[((tone % 6) + 6) % 6];

/** The SVG arc that draws a share (0–1) of a circle of radius `r` round (`c`, `c`), from the top, clockwise. */
export function ratioArc(c: number, r: number, ratio: number): string {
  const share = Math.max(0, Math.min(1, ratio));
  if (share >= 1) return `M${c} ${c - r} a${r} ${r} 0 1 1 0 ${2 * r} a${r} ${r} 0 1 1 0 ${-2 * r}`;
  const a = share * 2 * Math.PI;
  const x = c + r * Math.sin(a);
  const y = c - r * Math.cos(a);
  return `M${c} ${c - r} A${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
}
