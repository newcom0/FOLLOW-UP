// The Nodes design's "Today": what needs each person, in which group, and when a group gets a circle of its own.
import { describe, expect, it } from "vitest";
import type { Bug } from "@/features/bugs";
import type { MonitorNote } from "@/features/monitoring";
import { todayGroups, todayNodes, watchedBy, type TodayData, type TodayGroup, type Work } from "@/features/nodes-map/today";
import type { ProjectSummary } from "@/features/projects";
import type { TeamListRow } from "@/features/ratings";
import type { Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { makeFmt } from "@/shared/lib/format";

const en = makeFmt("en");
const TODAY = "2026-12-23";
const NOW = new Date("2026-12-23T09:00:00Z");
const user = (id: number, role: User["role"], more: Partial<User> = {}) => ({ id, name: `P${id}`, role, active: true, email: "", ...more }) as User;
const statuses = [
  { key: "todo", name: "", name_en: "To do", tone: "todo" },
  { key: "stuck", name: "", name_en: "Blocked", tone: "blocked" },
  { key: "done", name: "", name_en: "Done", tone: "done" },
];
const project = (id: number, more: Partial<ProjectSummary> = {}) =>
  ({ id, code: `PR-${id}`, name: `Project ${id}`, state: "active", pm_id: 2, member_ids: [], statuses, phases: [], start: "2026-11-01", tasks_total: 10, tasks_done: 2, tasks_late: 0, tasks_blocked: 0, ...more }) as unknown as ProjectSummary;
const task = (id: number, more: Partial<Task> = {}) => ({ id, project_id: 1, code: `T-${id}`, title: `Task ${id}`, status: "todo", priority: "medium", subtasks_total: 0, subtasks_done: 0, updated_at: "", ...more }) as Task;
const work = (...tasks: Task[]): Work[] => tasks.map((t) => ({ task: t, project: project(t.project_id) }));
const data = (me: User, more: Partial<TodayData> = {}): TodayData => ({ me, users: [me], projects: [project(1)], work: [], attention: [], inbox: [], requests: [], received: [], news: [], bugs: [], teams: [], ...more });
const keysOf = (d: TodayData) => Object.fromEntries(todayGroups(d, en, TODAY, NOW).map((g) => [g.key, g.things.map((n) => n.key)]));

const pm = user(2, "pm");
const ceo = user(1, "ceo");
const monitor = user(5, "monitor");

it("a manager follows the projects they run, the CEO and monitoring all of them, and nobody a finished one", () => {
  const all = [project(1), project(2, { pm_id: 9 }), project(3, { state: "done" })];
  expect(watchedBy(pm, all).map((p) => p.id)).toEqual([1]);
  expect(watchedBy(ceo, all).map((p) => p.id)).toEqual([1, 2]);
  expect(watchedBy(monitor, all).map((p) => p.id)).toEqual([1, 2]);
});

describe("the tasks", () => {
  const tasks = work(
    task(1, { due: "2026-12-20" }),
    task(2, { due: "2026-12-18", status: "stuck" }),
    task(3, { status: "stuck" }),
    task(4, { due: TODAY }),
    task(5, { due: "2026-12-28" }),
    task(6, { due: "2027-02-01" }),
    task(7, { due: "2026-12-01", status: "done" }),
    task(8, { due: "2026-12-19", approval: { state: "pending" } as Task["approval"] }),
  );

  it("each is in one group only, the oldest first; the finished and the far ones in none", () => {
    expect(keysOf(data(pm, { work: tasks }))).toEqual({ approvals: ["k8"], late: ["k2", "k1"], blocked: ["k3"], due: ["k4"], soon: ["k5"] });
  });

  it("only who may approve has the approvals; the coming days are for who plans them", () => {
    const viewer = keysOf(data(user(7, "viewer"), { work: tasks }));
    expect(viewer.approvals).toBeUndefined();
    expect(viewer.late).toEqual(["k2", "k8", "k1"]);
    expect(viewer.soon).toBeUndefined();
  });

  it("each opens the task itself and says its project", () => {
    const late = todayGroups(data(pm, { work: tasks }), en, TODAY, NOW).find((g) => g.key === "late")!;
    expect(late.things[1]).toMatchObject({ href: "/tasks/1?project=1", note: "3 days late", alert: true });
    expect(late.things[1].more?.[0]).toEqual({ label: "Project", value: "Project 1" });
    expect(late.node).toMatchObject({ href: "/dashboard?show=late", face: "2", alert: true, hint: "2 of them" });
  });

  it("a group's own line in place of the task's: what that said is still heard", () => {
    const [due] = todayGroups(data(pm, { work: tasks }), en, TODAY, NOW).find((g) => g.key === "due")!.things;
    expect(due.note).toBe("Due today");
    expect(due.hint).toMatch(/^Nobody on it, /);
  });
});

it("a project behind its plan, and only a bug that is critical or late, of the projects they follow", () => {
  const bug = (id: number, more: Partial<Bug>) => ({ id, project_id: 1, code: `B-${id}`, title: `Bug ${id}`, status: "reported", severity: "medium", ...more }) as Bug;
  const d = data(pm, { attention: [{ id: 1, overdue: false, behind: true }], bugs: [bug(1, {}), bug(2, { severity: "critical" }), bug(3, { due: "2026-12-20" }), bug(4, { severity: "critical", project_id: 8 })] });
  const groups = todayGroups(d, en, TODAY, NOW);
  expect(groups.find((g) => g.key === "projects")!.things[0]).toMatchObject({ key: "p1", note: "Behind the plan", alert: true });
  expect(groups.find((g) => g.key === "bugs")!.things.map((n) => [n.key, n.note])).toEqual([
    ["b2", "Critical bug"],
    ["b3", "Late bug"],
  ]);
});

describe("notes, requests, teams and birthdays", () => {
  const note = (id: number, more: Partial<MonitorNote>) => ({ id, kind: "report", title: `Note ${id}`, body: "", author_id: 5, about: { type: "general" }, created_at: "2026-12-20T08:00:00Z", ...more }) as unknown as MonitorNote;

  it("the CEO has the notes not opened yet; monitoring has the requests, not the CEO's notes", () => {
    const inbox = [note(1, { ceo_state: "new", sent_at: "2026-12-20T08:00:00Z" }), note(2, { ceo_state: "seen", sent_at: "2026-12-20T08:00:00Z" })];
    const requests = [note(3, { kind: "request", author_id: 9, triage: "pending" }), note(4, {})];
    expect(keysOf(data(ceo, { inbox, requests }))).toEqual({ inbox: ["n1"] });
    expect(keysOf(data(monitor, { inbox, requests }))).toEqual({ requests: ["n3"] });
  });

  it("the teams nobody rated for a month are one circle that leads to them", () => {
    const row = (id: number, last?: string) => ({ team: { id, name: `Team ${id}` }, member_count: 3, can_rate: true, ratings: last ? { last: { created_at: last } } : null }) as unknown as TeamListRow;
    const groups = todayGroups(data(monitor, { teams: [row(1), row(2, "2026-12-20T00:00:00Z"), row(3, "2026-10-01T00:00:00Z")] }), en, TODAY, NOW);
    expect(todayNodes(groups)).toEqual([expect.objectContaining({ key: "today-teams", href: "/teams?show=waiting", face: "2" })]);
  });

  it("birthdays are monitoring's only: today's stands on its own, never with a year", () => {
    const users = [monitor, user(8, "employee", { birthday: "12-23" }), user(9, "employee", { birthday: "12-30" })];
    expect(keysOf(data(ceo, { users }))).toEqual({});
    const nodes = todayNodes(todayGroups(data(monitor, { users }), en, TODAY, NOW));
    expect(nodes.map((n) => n.key)).toEqual(["u8", "today-birthdays"]);
    expect(nodes[0].note).toBe("Birthday today");
    expect(JSON.stringify(nodes.map((n) => [n.note, n.hint]))).not.toMatch(/\d{4}/);
  });
});

describe("one circle for a kind, or the things themselves", () => {
  const group = (key: TodayGroup["key"], n: number, more: Partial<TodayGroup> = {}): TodayGroup => ({ key, node: { key: `today-${key}`, label: key }, things: Array.from({ length: n }, (_, i) => ({ key: `${key}${i}`, label: "x" })), ...more });

  it("a few things stand there themselves", () => {
    expect(todayNodes([group("late", 3), group("due", 2)]).map((n) => n.key)).toEqual(["late0", "late1", "late2", "due0", "due1"]);
  });

  it("when they are many, the biggest kinds go behind a circle first, in their own place", () => {
    expect(todayNodes([group("approvals", 2), group("late", 30), group("due", 4)]).map((n) => n.key)).toEqual(["approvals0", "approvals1", "today-late", "due0", "due1", "due2", "due3"]);
    expect(todayNodes([group("late", 30), group("blocked", 9), group("due", 8)]).map((n) => n.key)).toEqual(["today-late", "today-blocked", "due0", "due1", "due2", "due3", "due4", "due5", "due6", "due7"]);
  });

  it("the quiet kinds are always one circle, after the others", () => {
    expect(todayNodes([group("soon", 2, { quiet: true }), group("late", 1)]).map((n) => n.key)).toEqual(["late0", "today-soon"]);
  });
});
