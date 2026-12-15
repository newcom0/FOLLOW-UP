import { describe, expect, it } from "vitest";
import { addDays, barOf, canLink, categoryOf, dayX, dependencyLinks, dragBar, dragPatch, groupSpan, groupTasks, scheduleAt, segments, statusSplit, usableDay, timelineFilter, timelineRange, warningOf, zoomFor } from "@/features/tasks/timeline";
import type { Task } from "@/features/tasks";
import { seed } from "@/mock/seed";

const now = new Date(2026, 10, 16);
const db = seed(now);
const today = "2026-11-16";
const booking = db.projects.find((p) => p.id === 1)!;
const tasksOf = (id: number) => db.tasks.filter((t) => t.project_id === id);
const task = (code: string) => db.tasks.find((t) => t.code === code)!;
const make = (over: Partial<Task>): Task => ({ ...task("TSK-104"), ...over });

describe("the timeline's bars", () => {
  it("runs from the start day to the due day", () => {
    const t = task("TSK-104");
    expect(barOf(booking, t, today)).toEqual({ start: t.start, end: t.due, point: false, late: 0 });
  });

  it("a task with only one of its days is a one-day mark; with none it has no bar", () => {
    expect(barOf(booking, make({ start: undefined, due: "2026-11-20" }), today)).toEqual({ start: "2026-11-20", end: "2026-11-20", point: true, late: 0 });
    expect(barOf(booking, make({ start: "2026-11-20", due: undefined }), today)?.point).toBe(true);
    expect(barOf(booking, make({ start: undefined, due: undefined }), today)).toBeUndefined();
  });

  it("knows how late an open task is, and a done one is never late", () => {
    expect(barOf(booking, task("TSK-109"), today)?.late).toBe(2); // in progress, due 2 days ago
    expect(barOf(booking, task("TSK-088"), today)?.late).toBe(0); // done
  });
});

describe("the range, the positions and the header", () => {
  it("covers the project, every bar and today, with room on both sides", () => {
    const bars = tasksOf(1).map((t) => barOf(booking, t, today)!);
    const r = timelineRange(booking, bars, [], today);
    expect(r.from).toBe(addDays(booking.start, -7));
    expect(r.to >= addDays(booking.end!, 14)).toBe(true);
    expect(r.days).toBeGreaterThan(70);
  });

  it("places a day by its distance from the start", () => {
    expect(dayX("2026-11-01", "2026-11-01", 20)).toBe(0);
    expect(dayX("2026-11-01", "2026-11-11", 20)).toBe(200);
  });

  it("cuts months to the range", () => {
    expect(segments("2026-10-25", "2026-12-03", "month")).toEqual([
      { start: "2026-10-25", days: 7 },
      { start: "2026-11-01", days: 30 },
      { start: "2026-12-01", days: 3 },
    ]);
  });

  it("starts weeks on Saturday", () => {
    // 2026-11-16 is a Monday; the next Saturday is the 21st.
    expect(segments("2026-11-16", "2026-11-30", "week")).toEqual([
      { start: "2026-11-16", days: 5 },
      { start: "2026-11-21", days: 7 },
      { start: "2026-11-28", days: 3 },
    ]);
  });

  it("groups months into quarters", () => {
    expect(segments("2026-11-15", "2027-02-10", "quarter")).toEqual([
      { start: "2026-11-15", days: 47 },
      { start: "2027-01-01", days: 41 },
    ]);
  });

  it("every day of the range is in exactly one piece", () => {
    for (const unit of ["day", "week", "month", "quarter"] as const) {
      expect(segments("2026-10-03", "2027-01-19", unit).reduce((n, s) => n + s.days, 0)).toBe(109);
    }
  });

  it("picks a zoom that fits", () => {
    expect(zoomFor(30)).toBe("weeks");
    expect(zoomFor(90)).toBe("months");
    expect(zoomFor(400)).toBe("quarters");
  });
});

describe("the rows", () => {
  const people = db.users;

  it("by phase: in the project's order, the tasks with no phase last", () => {
    const tasks = [...tasksOf(1), make({ id: 999, code: "TSK-999", phase_id: undefined })];
    const groups = groupTasks(tasks, "phase", booking, [], people);
    expect(groups.map((g) => g.key)).toEqual(["1", "2", "3", "none"]);
    expect(groups[0].tasks.map((t) => t.code).sort()).toEqual(["TSK-085", "TSK-118", "TSK-121"]);
  });

  it("by person, unassigned last; earliest first inside a group", () => {
    const tasks = [...tasksOf(1), make({ id: 998, code: "TSK-998", assignee_id: undefined })];
    const groups = groupTasks(tasks, "person", booking, [], people);
    expect(groups.at(-1)).toMatchObject({ key: "none" });
    for (const g of groups) {
      const starts = g.tasks.map((t) => t.start ?? t.due ?? "~");
      expect([...starts].sort()).toEqual(starts);
    }
  });

  it("by sprint: by the sprints' start days, the backlog last", () => {
    const sprints = db.sprints.filter((s) => s.project_id === 1);
    const groups = groupTasks(tasksOf(1), "sprint", booking, sprints, people);
    expect(groups.map((g) => g.key)).toEqual(["2", "1", "none"]); // الدورة 3 (ended), الدورة 4, then the backlog
  });

  it("not grouped: one list; nothing at all: no groups", () => {
    expect(groupTasks(tasksOf(1), "none", booking, [], people)).toHaveLength(1);
    expect(groupTasks([], "phase", booking, [], people)).toEqual([]);
  });

  it("a group's summary spans its tasks and counts what is done", () => {
    const span = groupSpan(booking, [task("TSK-085"), task("TSK-118")], today)!;
    expect(span.start).toBe(task("TSK-085").start);
    expect(span.end).toBe(task("TSK-118").due);
    expect(span.ratio).toBe(0.5);
  });
});

describe("the arrows between tasks", () => {
  it("draws one for each task another one waits for, red when the plan can't work", () => {
    const links = dependencyLinks(booking, tasksOf(1), today);
    // "Who saw the announcement" starts before the announcements page (still open) is due: a clash.
    expect(links).toContainEqual({ from: task("TSK-109").id, to: task("TSK-092").id, clash: true });
    // The performance report waits for the roles, which are done: fine.
    expect(links).toContainEqual({ from: task("TSK-085").id, to: task("TSK-121").id, clash: false });
  });
});

describe("dragging a bar", () => {
  const bar = { start: "2026-11-10", end: "2026-11-14" };

  it("moves the whole bar, or one edge, and an edge never passes the other", () => {
    expect(dragBar(bar, "move", 3)).toEqual({ start: "2026-11-13", end: "2026-11-17" });
    expect(dragBar(bar, "start", -2)).toEqual({ start: "2026-11-08", end: "2026-11-14" });
    expect(dragBar(bar, "start", 9)).toEqual({ start: "2026-11-14", end: "2026-11-14" });
    expect(dragBar(bar, "end", -9)).toEqual({ start: "2026-11-10", end: "2026-11-10" });
  });

  it("saves only the days the drag changed", () => {
    const t = { start: "2026-11-10", due: "2026-11-14" };
    expect(dragPatch(t, bar, "move", 2)).toEqual({ start: "2026-11-12", due: "2026-11-16" });
    expect(dragPatch(t, bar, "end", 1)).toEqual({ due: "2026-11-15" });
    expect(dragPatch(t, bar, "start", -1)).toEqual({ start: "2026-11-09" });
    expect(dragPatch(t, bar, "move", 0)).toBeUndefined();
    expect(dragPatch(t, bar, "end", -9)).toEqual({ due: "2026-11-10" });
  });

  it("a task with only a due day moves that day; stretching it gives it a start", () => {
    const t = { due: "2026-11-14" };
    const point = { start: "2026-11-14", end: "2026-11-14" };
    expect(dragPatch(t, point, "move", 2)).toEqual({ due: "2026-11-16" });
    expect(dragPatch(t, point, "start", -3)).toEqual({ start: "2026-11-11" });
  });
});

describe("like Jira: status kinds, search, scheduling, links, warnings", () => {
  it("each status belongs to one of four kinds, and a phase counts them", () => {
    expect(["new", "todo", "progress", "review", "testing", "blocked", "done"].map((t) => categoryOf(t as never))).toEqual(["todo", "todo", "doing", "doing", "doing", "blocked", "done"]);
    const phase1 = tasksOf(1).filter((t) => t.phase_id === 1); // TSK-118 new, TSK-121 new, TSK-085 completed
    expect(statusSplit(booking, phase1)).toEqual({ todo: 2, doing: 0, blocked: 0, done: 1 });
  });

  it("searches by code or title, and keeps only the chosen kinds", () => {
    expect(timelineFilter(booking, tasksOf(1), "tsk-104", []).map((t) => t.code)).toEqual(["TSK-104"]);
    expect(timelineFilter(booking, tasksOf(1), "إعلان", []).map((t) => t.code).sort()).toEqual(["TSK-092", "TSK-109"]);
    expect(timelineFilter(booking, tasksOf(1), "", ["blocked"]).map((t) => t.code)).toEqual(["TSK-097"]);
    expect(timelineFilter(booking, tasksOf(1), "", [])).toHaveLength(tasksOf(1).length);
  });

  it("a click on an empty row places the task there, for a working week", () => {
    expect(scheduleAt("2026-11-20")).toEqual({ start: "2026-11-20", due: "2026-11-24" });
  });

  it("a link drawn on the timeline: not to itself, not twice, not in a loop, not past the limit", () => {
    const a = { id: 1, depends_on: [] as number[] };
    const b = { id: 2, depends_on: [1] };
    const all = [a, b];
    expect(canLink(a, a, all, 10)).toBe("self");
    expect(canLink(b, a, all, 10)).toBe("already");
    expect(canLink(a, b, all, 10)).toBe("loop"); // b already waits for a
    expect(canLink({ id: 3, depends_on: [1] }, b, all, 1)).toBe("limit");
    expect(canLink({ id: 3, depends_on: [] }, b, all, 10)).toBe("ok");
  });

  it("warns about a task that starts before what it waits for ends, and a late one", () => {
    const links = dependencyLinks(booking, tasksOf(1), today);
    expect(warningOf(links, task("TSK-092"), barOf(booking, task("TSK-092"), today))).toBe("clash");
    expect(warningOf(links, task("TSK-109"), barOf(booking, task("TSK-109"), today))).toBe("late");
    expect(warningOf(links, task("TSK-104"), barOf(booking, task("TSK-104"), today))).toBeUndefined();
  });
});

describe("bad days never freeze the timeline (15 December 2026: it froze on the live site)", () => {
  const statuses = { statuses: seed().projects[0].statuses };

  it("only real YYYY-MM-DD days within ten years count", () => {
    expect(usableDay("2026-12-17", today)).toBe(true);
    expect(usableDay("2030-01-01", today)).toBe(true);
    for (const bad of ["0001-01-01", "0202-12-14", "2206-12-14", "2026-1-5", "2026-02-30", "2026-12-14T00:00:00Z", "", undefined, null, 20261214]) {
      expect(usableDay(bad, today)).toBe(false);
    }
  });

  it("a task with a bad day has no bar (or a point from its good day), and the range stays small", () => {
    expect(barOf(statuses, { start: "0001-01-01", due: undefined, status: "todo" }, today)).toBeUndefined();
    expect(barOf(statuses, { start: "0001-01-01", due: "2026-11-20", status: "todo" }, today)).toMatchObject({ start: "2026-11-20", end: "2026-11-20", point: true });
    const range = timelineRange({ start: "0001-01-01", end: "9999-12-31" }, [], [{ start: "2026-1-5", end: "" }], today);
    expect(range.days).toBe(22); // today, a week before, two after
  });

  it("the header never loops for ever", () => {
    expect(segments("NaN-NaN-NaN", "NaN-NaN-NaN", "day")).toEqual([]);
    expect(segments("2026-11-16", "2026-11-14", "week")).toEqual([]);
    expect(segments("2000-01-01", "2099-12-31", "day").length).toBe(8000);
  });
});
