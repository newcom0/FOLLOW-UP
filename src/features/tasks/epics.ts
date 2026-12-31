// The tracks (محاور, the epics) of a project: what each one holds, how far along it is, and where its circles
// stand in the view (components/epic-sky.tsx, epic-stage.tsx). Plain functions, so they can be tested without a
// browser.
import type { Epic, EpicPatch, Subtask, Task } from "./types";

/** How many tracks the project's sky shows at once, and how many tasks round one track (the rest on other pages). */
export const EPIC_PAGE = 8;
export const EPIC_TASK_PAGE = 8;

/** The key of the tasks in no track (their own dim circle). */
export const NO_EPIC = 0;

/** How many people may answer for one track. */
export const MAX_LEADS = 2;

/** Who answers for a track, the first one chosen first: nobody, one person or two. */
export function leadsOf(track: Pick<Epic, "owner_id" | "co_owner_id"> | null | undefined): number[] {
  return [...new Set([track?.owner_id, track?.co_owner_id])].filter((id) => !!id) as number[];
}

/** Those people as the track's two fields, only where they changed: one that stays as it was is not checked again. */
export function leadsPatch(next: number[], track?: Pick<Epic, "owner_id" | "co_owner_id">): Pick<EpicPatch, "owner_id" | "co_owner_id"> {
  const [owner_id = null, co_owner_id = null] = next;
  return { ...(owner_id !== (track?.owner_id ?? null) && { owner_id }), ...(co_owner_id !== (track?.co_owner_id ?? null) && { co_owner_id }) };
}

/** Whether the server kept everyone who was chosen: one that knows only `owner_id` keeps the first (docs/backend.md, 28). */
export const leadsKept = (saved: Pick<Epic, "owner_id" | "co_owner_id">, chosen: number[]) => leadsOf(saved).length === chosen.length;
/** What is said then, in both languages. */
export const ONE_KEPT = ["حُفظ مسؤول واحد فقط: الخادم لا يحفظ المسؤول الثاني بعد.", "Only one lead was saved: the server can't keep a second one yet."] as const;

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

/** A circle's size in px from how many tasks it holds: from `min` (none) up to `max` (12 or more). */
export function planetSize(tasks: number, min = 58, max = 92) {
  return Math.round(min + (max - min) * Math.min(1, tasks / 12));
}

/** A track's shade: six steps of the look's one ink, from full to light, all at least 3:1 on the page. */
export const EPIC_SHADES = [100, 86, 76, 68, 61, 55] as const;
/** In a theme the colour that was chosen, one of its own six (--t0 to --t5, app/worlds.css); in the plain looks a shade. */
export const epicColor = (tone: number) => `var(--t${epicTone(tone)}, color-mix(in srgb, var(--accent) ${EPIC_SHADES[epicTone(tone)]}%, var(--card)))`;
/** Which of the six it is (data-tone: in a theme the circle takes that colour, and what is written on it goes with it). */
export const epicTone = (tone: number) => ((tone % 6) + 6) % 6;

/** The SVG arc that draws a share (0–1) of a circle of radius `r` round (`c`, `c`), from the top, clockwise. */
export function ratioArc(c: number, r: number, ratio: number): string {
  const share = Math.max(0, Math.min(1, ratio));
  if (share >= 1) return `M${c} ${c - r} a${r} ${r} 0 1 1 0 ${2 * r} a${r} ${r} 0 1 1 0 ${-2 * r}`;
  const a = share * 2 * Math.PI;
  const x = c + r * Math.sin(a);
  const y = c - r * Math.cos(a);
  return `M${c} ${c - r} A${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
}
