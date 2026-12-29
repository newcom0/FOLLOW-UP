import { describe, expect, it } from "vitest";
import { filterTasks, fitsMine, fitsShow, isFiltered, isOneStatus, NO_FILTER, SHOW_NAMES, showChoices, type Shown } from "@/features/tasks/board-filter";
import { BOARD_SHOWS, boardHref } from "@/shared/lib/board-link";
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

  it("each family of statuses: together they are every task, and none is in two of them", () => {
    const families = BOARD_SHOWS.filter(isOneStatus);
    expect(families).toHaveLength(8);
    const found = families.flatMap((show) => codes({ ...NO_FILTER, show }));
    expect(found.sort()).toEqual(tasks.map((t) => t.code).sort());
    expect(codes({ ...NO_FILTER, show: "done" })).toContain("TSK-085");
    expect(codes({ ...NO_FILTER, show: "new" })).toContain("TSK-118");
    expect(codes({ ...NO_FILTER, show: "progress" })).toContain("TSK-109");
  });

  it("a task whose status the project no longer has is with the first column's; one whose project isn't known is open and new", () => {
    const lost = { ...tasks[0], status: "gone", due: "2020-01-01" };
    expect(fitsShow(booking, lost, "new", today)).toBe(true);
    expect(fitsShow(undefined, lost, "open", today)).toBe(true);
    expect(fitsShow(undefined, lost, "new", today)).toBe(true);
    expect(fitsShow(undefined, lost, "late", today)).toBe(false);
  });

  it("one person, one phase, and all of them together", () => {
    expect(codes({ ...NO_FILTER, assignee: 5 })).toEqual(["TSK-109", "TSK-118"]);
    expect(codes({ ...NO_FILTER, phase: "1" })).toEqual(["TSK-085", "TSK-118", "TSK-121"]);
    expect(codes({ show: "late", assignee: 5, phase: "2" })).toEqual(["TSK-109"]);
    expect(isFiltered({ ...NO_FILTER, phase: "none" })).toBe(true);
  });
});

describe("the choices that are offered", () => {
  const offered = (counts: Partial<Record<Shown, number>>, chosen: Parameters<typeof showChoices>[1] = "") => showChoices((s) => counts[s] ?? 0, chosen).map((c) => c.show);

  it("the ones people ask for always, another when it holds a task or is chosen, and all of them have a name", () => {
    expect(offered({})).toEqual(["open", "late", "new", "progress", "done"]);
    expect(offered({ blocked: 2 })).toEqual(["open", "late", "new", "progress", "blocked", "done"]);
    expect(offered({}, "cancelled")).toContain("cancelled");
    for (const show of BOARD_SHOWS) if (show) expect(SHOW_NAMES[show]).toHaveLength(2);
  });

  it("on My tasks, one that waits for its approval is in review too", () => {
    const asked = { ...tasks.find((t) => t.code === "TSK-109")!, approval: { state: "pending" as const, from: "in_progress", to: "completed", requested_by: 5, requested_at: "" } };
    expect(fitsMine(booking, asked, "review", today)).toBe(true);
    expect(fitsMine(booking, asked, "progress", today)).toBe(true);
    expect(fitsMine(booking, { ...asked, status: "completed" }, "review", today)).toBe(false);
    expect(fitsMine(booking, asked, "all", today)).toBe(true);
  });
});

describe("links that open the board already filtered", () => {
  it("builds the address", () => {
    expect(boardHref(1)).toBe("/projects/1");
    expect(boardHref(1, { show: "late" })).toBe("/projects/1?show=late");
    expect(boardHref(1, { assignee: 5, show: "blocked" })).toBe("/projects/1?show=blocked&assignee=5");
  });

  it("a phase opens the task board, a view opens that view", () => {
    expect(boardHref(1, { phase: 2 })).toBe("/projects/1?view=all&phase=2");
    expect(boardHref(1, { phase: "none" })).toBe("/projects/1?view=all&phase=none");
    expect(boardHref(2, { view: "timeline", assignee: 4 })).toBe("/projects/2?view=timeline&assignee=4");
  });
});
