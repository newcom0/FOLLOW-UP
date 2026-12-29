// What the project board shows when it was opened from a count, a person or a phase (?show=late&assignee=5&phase=2).
// Pure functions, tested in tests/unit/board-filter.test.ts. The links are built by boardHref (shared/lib/board-link.ts).
import { isFinished, lateDays, type Project } from "@/features/projects";
import { BOARD_SHOWS, type BoardShow } from "@/shared/lib/board-link";
import { toneOf } from "./my-summary";
import { isOnTask } from "./rules";
import type { Task } from "./types";

export interface BoardFilter {
  show: BoardShow;
  /** A person's id, or 0 for everyone. */
  assignee: number;
  /** "" = every phase, "none" = no phase, or a phase id. */
  phase: string;
}

export const NO_FILTER: BoardFilter = { show: "", assignee: 0, phase: "" };

/** One choice of tasks ("" is "every task", said by the control itself). */
export type Shown = Exclude<BoardShow, "">;

export const SHOW_NAMES: Record<Shown, [ar: string, en: string]> = {
  open: ["المفتوحة", "Open"],
  late: ["المتأخرة", "Late"],
  new: ["الجديدة", "New"],
  todo: ["قيد الانتظار", "To do"],
  progress: ["قيد التنفيذ", "In progress"],
  review: ["قيد المراجعة", "In review"],
  testing: ["قيد الاختبار", "Testing"],
  blocked: ["المتوقفة", "Blocked"],
  done: ["المكتملة", "Completed"],
  cancelled: ["الملغاة", "Cancelled"],
};

/** One family of statuses was asked for ("open" and "late" cross several): the other columns are empty on purpose. */
export const isOneStatus = (show: BoardShow) => !!show && show !== "open" && show !== "late";

export const isFiltered = (f: BoardFilter) => !!f.show || !!f.assignee || !!f.phase;

/** Whether a task fits the filter. Each part narrows the list; an empty part keeps everything. */
export function fitsFilter(project: Pick<Project, "statuses">, task: Task, f: BoardFilter, today: string) {
  // A person's tasks: theirs, and the ones they take part in.
  if (f.assignee && !isOnTask(f.assignee, task)) return false;
  if (f.phase && (f.phase === "none" ? !!task.phase_id : String(task.phase_id) !== f.phase)) return false;
  return fitsShow(project, task, f.show, today);
}

/** Whether a task is one of those a choice shows. One whose project isn't known is open, new and never late (as in my-summary.ts). */
export function fitsShow(project: Pick<Project, "statuses"> | undefined, task: Task, show: BoardShow, today: string) {
  if (!show) return true;
  if (show === "open") return !project || !isFinished(project, task);
  if (show === "late") return !!project && lateDays(project, task, today) > 0;
  return toneOf(project, task) === show;
}

/** The ones people ask for by name are always offered; the others when they hold a task (or are chosen). */
const ALWAYS: BoardShow[] = ["open", "late", "new", "progress", "done"];

/** The choices to offer, with how many tasks each holds. */
export const showChoices = (count: (show: Shown) => number, chosen: BoardShow) =>
  BOARD_SHOWS.filter((show) => show !== "")
    .map((show) => ({ show, count: count(show) }))
    .filter((c) => c.count > 0 || ALWAYS.includes(c.show) || c.show === chosen);

export const filterTasks = (project: Pick<Project, "statuses">, tasks: Task[], f: BoardFilter, today: string) => tasks.filter((t) => fitsFilter(project, t, f, today));

/** Arabic letters that people type either way (أ/إ/آ → ا, ة → ه, ى → ي), and no case, so a search finds both spellings. */
const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();

/** Whether a task fits the board's search: every word must be in its title or its code. An empty search keeps all. */
export function matchesSearch(task: Pick<Task, "title" | "code">, q: string) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = fold(`${task.title} ${task.code}`);
  return words.every((w) => text.includes(w));
}

/** What "My tasks" shows: the open ones at first, one state, or all of them. */
export type MyState = Shown | "all";
export const MY_STATES: MyState[] = [...BOARD_SHOWS.filter((s) => s !== ""), "all"];

/**
 * Whether one of my tasks is among those a choice shows. The same as on a project's board, but one that waits for its
 * approval is "in review" too, so the list has as many as the tile above it says.
 */
export function fitsMine(project: Pick<Project, "statuses"> | undefined, task: Task, state: MyState, today: string) {
  if (state === "all") return true;
  if (state === "review" && task.approval?.state === "pending" && fitsShow(project, task, "open", today)) return true;
  return fitsShow(project, task, state, today);
}
