// What the project board shows when it was opened from a count, a person or a phase (?show=late&assignee=5&phase=2).
// Pure functions, tested in tests/unit/board-filter.test.ts. The links are built by boardHref (shared/lib/board-link.ts).
import { isFinished, keysOfTone, lateDays, type Project } from "@/features/projects";
import type { BoardShow } from "@/shared/lib/board-link";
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

export const isFiltered = (f: BoardFilter) => !!f.show || !!f.assignee || !!f.phase;

/** Whether a task fits the filter. Each part narrows the list; an empty part keeps everything. */
export function fitsFilter(project: Pick<Project, "statuses">, task: Task, f: BoardFilter, today: string) {
  // A person's tasks: theirs, and the ones they take part in.
  if (f.assignee && !isOnTask(f.assignee, task)) return false;
  if (f.phase && (f.phase === "none" ? !!task.phase_id : String(task.phase_id) !== f.phase)) return false;
  switch (f.show) {
    case "open":
      return !isFinished(project, task);
    case "late":
      return lateDays(project, task, today) > 0;
    case "blocked":
      return keysOfTone(project, "blocked").has(task.status);
    case "review":
      return keysOfTone(project, "review").has(task.status);
    default:
      return true;
  }
}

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
