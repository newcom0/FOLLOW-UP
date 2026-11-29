import { describe, expect, it } from "vitest";
import { filterTasks, isFiltered, NO_FILTER } from "@/features/tasks/board-filter";
import { boardHref } from "@/shared/lib/board-link";
import { seed } from "@/mock/seed";

const db = seed(new Date(2026, 10, 16));
const today = "2026-11-16";
const booking = db.projects.find((p) => p.id === 1)!;
const tasks = db.tasks.filter((t) => t.project_id === 1);
const codes = (f: Parameters<typeof filterTasks>[2]) => filterTasks(booking, tasks, f, today).map((t) => t.code).sort();

describe("what the board shows", () => {
  it("everything when nothing is chosen", () => {
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(filterTasks(booking, tasks, NO_FILTER, today)).toHaveLength(tasks.length);
  });

  it("the late, the blocked, the ones in review, the open ones", () => {
    expect(codes({ ...NO_FILTER, show: "late" })).toEqual(["TSK-097", "TSK-109"]);
    expect(codes({ ...NO_FILTER, show: "blocked" })).toEqual(["TSK-097"]);
    expect(codes({ ...NO_FILTER, show: "review" })).toEqual(["TSK-099"]);
    expect(codes({ ...NO_FILTER, show: "open" })).not.toContain("TSK-085"); // done
  });

  it("one person, one phase, and all of them together", () => {
    expect(codes({ ...NO_FILTER, assignee: 5 })).toEqual(["TSK-109", "TSK-118"]);
    expect(codes({ ...NO_FILTER, phase: "1" })).toEqual(["TSK-085", "TSK-118", "TSK-121"]);
    expect(codes({ show: "late", assignee: 5, phase: "2" })).toEqual(["TSK-109"]);
    expect(isFiltered({ ...NO_FILTER, phase: "none" })).toBe(true);
  });
});

describe("links that open the board already filtered", () => {
  it("builds the address", () => {
    expect(boardHref(1)).toBe("/projects/1");
    expect(boardHref(1, { show: "late" })).toBe("/projects/1?show=late");
    expect(boardHref(1, { assignee: 5, show: "blocked" })).toBe("/projects/1?show=blocked&assignee=5");
  });

  it("a phase opens the all-tasks board, a sprint the sprint board", () => {
    expect(boardHref(1, { phase: 2 })).toBe("/projects/1?view=all&phase=2");
    expect(boardHref(1, { phase: "none" })).toBe("/projects/1?view=all&phase=none");
    expect(boardHref(1, { sprint: 3 })).toBe("/projects/1?view=sprint&sprint=3");
    expect(boardHref(2, { view: "timeline", assignee: 4 })).toBe("/projects/2?view=timeline&assignee=4");
  });
});
