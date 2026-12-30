import { describe, expect, it } from "vitest";
import { DEFAULT_STATUSES } from "@/shared/lib/statuses";
import { dateOf, firstWay, readSort, SORT_KEYS, sortTasks, turned } from "@/features/tasks/task-sort";
import type { Task } from "@/features/tasks";

const project = { statuses: DEFAULT_STATUSES };
const task = (n: number, more: Partial<Task>): Task => ({ id: n, code: `TSK-${n}`, project_id: 1, title: `t${n}`, description: "", priority: "medium", status: "new", subtasks_done: 0, subtasks_total: 0, updated_at: "2026-12-01T08:00:00Z", ...more });
const tasks = [
  task(1, { created_at: "2026-12-03T08:00:00Z", due: "2026-12-20", status: "completed", moved_at: "2026-12-10T08:00:00Z" }),
  task(2, { created_at: "2026-12-01T08:00:00Z", start: "2026-12-05" }),
  task(3, { created_at: "2026-12-02T08:00:00Z", due: "2026-12-10", status: "completed", moved_at: "2026-12-12T08:00:00Z" }),
  task(10, { created_at: "2026-12-03T11:00:00+03:00", status: "cancelled", moved_at: "2026-12-15T08:00:00Z" }),
];
const ids = (key: (typeof SORT_KEYS)[number]) => sortTasks(tasks, readSort(key)!, () => project).map((t) => t.id);

describe("sorting tasks by a date", () => {
  it("by the date they were made, both ways; the same moment goes by code", () => {
    expect(ids("created-asc")).toEqual([2, 3, 1, 10]); // 1 and 10 were made at the same moment, written in two time zones
    expect(ids("created-desc")).toEqual([10, 1, 3, 2]);
  });

  it("by the date they were completed: only a done task has one, the others are last both ways", () => {
    expect(ids("done-desc").slice(0, 2)).toEqual([3, 1]);
    expect(ids("done-asc").slice(0, 2)).toEqual([1, 3]);
    expect(dateOf(project, tasks[3], "done")).toBeUndefined(); // cancelled is not completed
    expect(dateOf(undefined, tasks[0], "done")).toBeUndefined(); // a project that isn't known
  });

  it("by the due day: a task with none is last both ways", () => {
    expect(ids("due-asc").slice(0, 2)).toEqual([3, 1]);
    expect(ids("due-desc").slice(0, 2)).toEqual([1, 3]);
  });

  it("a task that never moved counts from the day it was made", () => {
    expect(dateOf(project, tasks[1], "moved")).toBe("2026-12-01T08:00:00Z");
  });

  it("does not change the list it was given", () => {
    ids("created-asc");
    expect(tasks.map((t) => t.id)).toEqual([1, 2, 3, 10]);
  });
});

describe("the order kept in the address", () => {
  it("every word is read back, and a date starts the way people expect", () => {
    expect(SORT_KEYS).toHaveLength(13);
    expect(readSort("")).toBeNull();
    expect(readSort("done-desc")).toEqual({ by: "done", dir: "desc" });
    expect(firstWay("due")).toBe("due-asc");
    expect(firstWay("created")).toBe("created-desc");
    expect(turned({ by: "due", dir: "asc" })).toBe("due-desc");
  });
});
