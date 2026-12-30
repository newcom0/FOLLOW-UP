// The order of a list of tasks by one of their dates, newest or oldest first (Ali, 29 December 2026, TSK-1515: "sort
// them up or down by a date: when it was made, when it was completed…"). Pure functions, tested in
// tests/unit/task-sort.test.ts. The choice is kept in the address as one word: ?sort=created-desc.
import { isDone, type Project } from "@/features/projects";
import { movedAt } from "./rules";
import type { Task } from "./types";

/** The dates a task can be sorted by, in the order they are offered. */
export const SORT_BY = ["created", "start", "due", "moved", "done", "updated"] as const;
export type SortBy = (typeof SORT_BY)[number];
export type SortDir = "asc" | "desc";
export interface TaskSort {
  by: SortBy;
  dir: SortDir;
}
/** "" = each view's own order. */
export type SortKey = "" | `${SortBy}-${SortDir}`;
export const SORT_KEYS: SortKey[] = ["", ...SORT_BY.flatMap((by): SortKey[] => [`${by}-asc`, `${by}-desc`])];

export function readSort(key: SortKey): TaskSort | null {
  if (!key) return null;
  const [by, dir] = key.split("-") as [SortBy, SortDir];
  return { by, dir };
}

/** Which way a date starts: the nearest due day first; every other date, the newest first. */
export const firstWay = (by: SortBy): SortKey => `${by}-${by === "due" ? "asc" : "desc"}`;

/** The same date, the other way round. */
export const turned = ({ by, dir }: TaskSort): SortKey => `${by}-${dir === "asc" ? "desc" : "asc"}`;

type P = Pick<Project, "statuses"> | undefined;

/**
 * A task's date of that kind, or undefined when it has none. A task is completed when it moves to its done status, so
 * that move is its completion time; one that is not done (or was cancelled) has none.
 */
export function dateOf(project: P, task: Task, by: SortBy): string | undefined {
  switch (by) {
    case "created":
      return task.created_at || undefined;
    case "start":
      return task.start || undefined;
    case "due":
      return task.due || undefined;
    case "moved":
      return movedAt(task) || undefined;
    case "done":
      return (project && isDone(project, task) && movedAt(task)) || undefined;
    case "updated":
      return task.updated_at || undefined;
  }
}

/** Sorted by that date. A task without it is last both ways (it is neither old nor new); equal dates go by code. */
export function sortTasks(tasks: Task[], { by, dir }: TaskSort, projectOf: (task: Task) => P): Task[] {
  const way = dir === "asc" ? 1 : -1;
  const dated = tasks.map((task) => ({ task, at: Date.parse(dateOf(projectOf(task), task, by) ?? "") }));
  return dated
    .sort((a, b) => {
      const [noA, noB] = [Number.isNaN(a.at), Number.isNaN(b.at)];
      if (noA !== noB) return noA ? 1 : -1;
      return (noA ? 0 : way * (a.at - b.at)) || way * a.task.code.localeCompare(b.task.code, "en", { numeric: true });
    })
    .map((x) => x.task);
}
