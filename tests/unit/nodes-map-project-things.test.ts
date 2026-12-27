// A project's own things on the Nodes map: what an address opens, its bugs, sprints and people as nodes.
import { describe, expect, it } from "vitest";
import type { Bug } from "@/features/bugs";
import { hereOf } from "@/features/nodes-map/place";
import { backlogOf, bugHref, bugNode, bugNodes, bugsNode, isUrgentBug, mayChangeSeveral, membersOf, projectMemberNode, sprintNode, sprintOf, sprintsInOrder, tasksFor, toolOf } from "@/features/nodes-map/project-things";
import type { Project, Sprint } from "@/features/projects";
import type { Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { makeFmt } from "@/shared/lib/format";

const en = makeFmt("en");
const TODAY = "2026-12-23";

describe("what an address of a project opens", () => {
  it.each([
    ["/projects/1", null],
    ["/projects/1?track=2", null],
    ["/projects/1?show=late", null],
    ["/projects/1?open=about", "about"],
    ["/projects/1?open=info", "info"],
    ["/projects/1?open=members&person=4", "members"],
    ["/projects/1?open=nonsense", "about"],
    ["/projects/1/files", "files"],
    ["/projects/1/bugs?show=closed", "bugs"],
    ["/projects/1/settings?part=phases", "settings"],
    ["/bugs/3", "bugs"],
    ["/bugs/3?project=1", "bugs"],
    ["/projects/1?view=timeline", "timeline"],
    ["/projects/1?open=tasks", "tasks"],
    ["/projects/1?view=sprint", "sprints"],
    ["/projects/1?view=backlog", "sprints"],
    ["/projects/1?sprint=2", "sprints"],
    // The old board's other views are the project itself here.
    ["/projects/1?view=kanban", null],
  ])("%s", (address, tool) => expect(toolOf(hereOf(address))).toBe(tool));
});

const project = {
  id: 1,
  pm_id: 2,
  member_ids: [2, 4, 5, 6],
  statuses: [
    { key: "new", name: "جديدة", name_en: "New", tone: "todo" },
    { key: "ok", name: "مكتملة", name_en: "Done", tone: "done" },
  ],
} as unknown as Project;
const task = (id: number, more: Partial<Task> = {}) => ({ id, project_id: 1, code: `TSK-${id}`, status: "new", assignee_id: 5, sprint_id: null, due: null, ...more }) as Task;
const person = (id: number, name: string, more: Partial<User> = {}) => ({ id, name, name_en: name, role: "employee", ...more }) as User;
const bug = (id: number, more: Partial<Bug> = {}) => ({ id, project_id: 1, code: `BUG-${id}`, title: `Bug ${id}`, status: "reported", severity: "medium", assignee_id: null, due: null, ...more }) as Bug;

describe("bugs", () => {
  const people = new Map([[5, person(5, "Sara")]]);

  it("are red when they are open and serious, or past their day", () => {
    expect(isUrgentBug(bug(1), TODAY)).toBe(false);
    expect(isUrgentBug(bug(1, { severity: "high" }), TODAY)).toBe(true);
    expect(isUrgentBug(bug(1, { severity: "critical", status: "closed" }), TODAY)).toBe(false);
    expect(isUrgentBug(bug(1, { severity: "low", due: "2026-12-21" }), TODAY)).toBe(true);
  });

  it("say where they stand, or how late they are", () => {
    expect(bugNode(bug(1, { status: "testing" }), people, en, TODAY).note).toBe("Testing");
    expect(bugNode(bug(1, { due: "2026-12-21" }), people, en, TODAY)).toMatchObject({ note: en.due(-2), alert: true });
  });

  it("wear the face of who fixes them, and stand back once closed", () => {
    expect(bugNode(bug(1, { assignee_id: 5 }), people, en, TODAY)).toMatchObject({ photo: true, look: undefined });
    expect(bugNode(bug(1, { assignee_id: 5, status: "closed" }), people, en, TODAY)).toMatchObject({ photo: false, look: "done", alert: false });
  });

  it("carry their project in the address, so they hang under it at once", () => {
    expect(bugHref(bug(7))).toBe("/bugs/7?project=1");
  });

  it("come with the open ones first and the most severe on top", () => {
    const list = [bug(1, { status: "closed", severity: "critical" }), bug(2, { severity: "low" }), bug(3, { severity: "critical" })];
    expect(bugNodes(list, people, en, TODAY).map((n) => n.key)).toEqual(["b3", "b2", "b1"]);
  });

  it("are one node on the project, that counts the open ones", () => {
    expect(bugsNode(1, [bug(1), bug(2, { status: "closed" })], en, TODAY)).toMatchObject({ href: "/projects/1/bugs", face: "1", note: "1 open bug", alert: false, hint: undefined, keep: true });
    expect(bugsNode(1, [bug(2, { status: "closed" })], en, TODAY)).toMatchObject({ note: "None open", alert: false });
  });

  it("make that node red only for late or serious ones, and it says which", () => {
    const [serious, late] = [bug(1, { severity: "high" }), bug(2, { due: "2026-12-21" })];
    expect(bugsNode(1, [serious, bug(3)], en, TODAY)).toMatchObject({ note: "1 urgent bug", alert: true, hint: "2 open bugs" });
    expect(bugsNode(1, [serious, late, bug(3)], en, TODAY)).toMatchObject({ note: "1 late bug", alert: true, hint: "3 open bugs" });
  });

  it("that could not be loaded don't look like good news", () => {
    expect(bugsNode(1, null, en, TODAY)).toMatchObject({ note: "Could not be loaded" });
  });
});

describe("sprints", () => {
  const sprint = (id: number, start: string, end: string, more: Partial<Sprint> = {}) => ({ id, project_id: 1, name: `S${id}`, start, end, closed_at: null, ...more }) as unknown as Sprint;
  const running = sprint(1, "2026-12-15", "2026-12-28");
  const ended = sprint(2, "2026-12-01", "2026-12-14", { closed_at: "2026-12-14T09:00:00Z", closed_by: 2, result: { done: 1, planned: 2 } } as unknown as Partial<Sprint>);
  const coming = sprint(3, "2026-12-29", "2027-01-11");

  it("stand with the running one first, then the coming, then the ended", () => {
    expect(sprintsInOrder([ended, coming, running], TODAY).map((s) => s.id)).toEqual([1, 3, 2]);
  });

  it("are opened by their number, or the running one", () => {
    const all = [ended, coming, running];
    expect(sprintOf(hereOf("/projects/1?view=sprint&sprint=3"), all, TODAY)?.id).toBe(3);
    expect(sprintOf(hereOf("/projects/1?view=sprint"), all, TODAY)?.id).toBe(1);
    expect(sprintOf(hereOf("/projects/1?open=sprints"), all, TODAY)).toBeUndefined();
    expect(sprintOf(hereOf("/projects/1?sprint=99"), all, TODAY)).toBeUndefined();
  });

  it("show what is done in them, and ask to be ended when their days are over", () => {
    const tasks = [task(1, { sprint_id: 1 }), task(2, { sprint_id: 1, status: "ok" })];
    expect(sprintNode(project, running, tasks, en, TODAY)).toMatchObject({ face: "1/2", ring: 0.5, alert: false });
    expect(sprintNode(project, coming, [], en, TODAY).ring).toBeUndefined();
    expect(sprintNode(project, running, tasks, en, "2026-12-30")).toMatchObject({ note: "Waiting to be ended", alert: true });
    expect(sprintNode(project, ended, [], en, TODAY)).toMatchObject({ look: "done", alert: false });
  });

  it("leave the unfinished tasks that are in none of them waiting", () => {
    expect(backlogOf(project, [task(1), task(2, { sprint_id: 1 }), task(3, { status: "ok" })]).map((t) => t.id)).toEqual([1]);
  });
});

describe("people", () => {
  const users = [person(5, "Sara"), person(2, "Ahmed"), person(4, "Mustafa"), person(6, "Gone", { deleted_at: "2026-12-01" } as Partial<User>), person(9, "Other")];
  const tasks = [task(1), task(2, { status: "ok" }), task(3, { assignee_id: 9, helper_ids: [5] }), task(4, { assignee_id: 4 })];

  it("are the leader, then who has the most open work; no deleted account, nobody from outside", () => {
    expect(membersOf(project, users, tasks).map((m) => [m.user.id, m.open])).toEqual([[2, 0], [5, 2], [4, 1]]);
  });

  it("change several tasks at once when at least two are theirs to change, while the project runs", () => {
    const [leader, employee] = [person(2, "Ahmed", { role: "pm" }), users[0]];
    expect(mayChangeSeveral(leader, project, tasks)).toBe(true);
    expect(mayChangeSeveral(leader, project, tasks.slice(0, 1))).toBe(false);
    expect(mayChangeSeveral(leader, { ...project, state: "done" }, tasks)).toBe(false);
    expect(mayChangeSeveral(employee, project, tasks)).toBe(false);
    expect(mayChangeSeveral(employee, project, [task(1, { created_by: 5 }), task(2, { created_by: 5 })])).toBe(true);
  });

  it("have the tasks they do and the ones they take part in", () => {
    expect(tasksFor(project, tasks, 5).map((t) => t.id)).toEqual([1, 3]);
  });

  it("are photos that say what they have", () => {
    expect(projectMemberNode(project, { user: users[1], open: 0 }, en)).toMatchObject({ note: "Leader", photo: true, href: "/projects/1?open=members&person=2" });
    expect(projectMemberNode(project, { user: users[0], open: 2 }, en).note).toBe("2 open");
    expect(projectMemberNode(project, { user: users[1], open: 1 }, en).hint).toContain("1 open");
    expect(projectMemberNode(project, { user: users[2], open: 0 }, en).note).toBe("No open tasks");
  });
});
