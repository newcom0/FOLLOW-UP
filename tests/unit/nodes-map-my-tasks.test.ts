// "My tasks" on the Nodes map: which ones show, in what order, and what each says.
import { describe, expect, it } from "vitest";
import { addsIn, approvesIn, fromSeveral, myTaskNode, splitMine, waitsForApproval } from "@/features/nodes-map/my-tasks";
import type { Project } from "@/features/projects";
import type { Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { makeFmt } from "@/shared/lib/format";

const en = makeFmt("en");
const TODAY = "2026-12-23";
const statuses = [
  { key: "new", name: "جديدة", name_en: "New", tone: "todo" },
  { key: "ok", name: "مكتملة", name_en: "Done", tone: "done" },
];
const project = (id: number, more: Partial<Project> = {}) => ({ id, name: `م${id}`, name_en: `Project ${id}`, state: "active", pm_id: 2, member_ids: [2, 5], statuses, ...more }) as unknown as Project;
const task = (id: number, more: Partial<Task> = {}) => ({ id, project_id: 1, code: `TSK-${id}`, title: `Task ${id}`, status: "new", priority: "medium", assignee_id: 5, due: null, updated_at: "2026-12-20T08:00:00Z", ...more }) as Task;
const user = (id: number, role: User["role"]) => ({ id, role, name: "x" }) as User;

describe("my tasks", () => {
  it("come by their day: the latest first, those with no day last", () => {
    const { open } = splitMine([task(1), task(2, { due: "2026-12-30" }), task(3, { due: "2026-12-20" })], [project(1)]);
    expect(open.map((m) => m.task.id)).toEqual([3, 2, 1]);
  });

  it("keep the finished ones apart, the newest first", () => {
    const { open, done } = splitMine([task(1, { status: "ok" }), task(2, { status: "ok", updated_at: "2026-12-22T08:00:00Z" }), task(3)], [project(1)]);
    expect(open.map((m) => m.task.id)).toEqual([3]);
    expect(done.map((m) => m.task.id)).toEqual([2, 1]);
  });

  it("leave out finished projects, and projects that are not here", () => {
    const { open, done } = splitMine([task(1), task(2, { project_id: 2 }), task(3, { project_id: 3 })], [project(1), project(2, { state: "done" })]);
    expect([...open, ...done].map((m) => m.task.id)).toEqual([1]);
  });

  it("say when they are due and in which project, and keep hanging here when opened", () => {
    const node = myTaskNode({ task: task(1, { due: "2026-12-27" }), project: project(1) }, en, TODAY);
    expect(node).toMatchObject({ href: "/tasks/1?in=my-tasks", note: en.due(4) });
    expect(node.more?.[0]).toEqual({ label: "Project", value: "Project 1" });
    expect(node.hint).toBe("New, TSK-1, Project 1");
    expect(myTaskNode({ task: task(2, { due: "2026-12-21" }), project: project(1) }, en, TODAY).alert).toBe(true);
  });

  it("name their project under the circle only when they are from several", () => {
    const [one, two] = [task(1, { due: "2026-12-27" }), task(2, { project_id: 2 })];
    expect(fromSeveral([one, task(3)])).toBe(false);
    expect(fromSeveral([one, two])).toBe(true);
    const node = myTaskNode({ task: one, project: project(1) }, en, TODAY, { named: true });
    expect(node.note).toBe(`${en.due(4)}, Project 1`);
    expect(node.hint).not.toContain("Project 1");
  });
});

describe("what else a person may do from there", () => {
  const projects = [project(1), project(2, { state: "done" }), project(3, { pm_id: 9, member_ids: [9] })];

  it("a finished project asks for nobody's word, and takes no task", () => {
    expect(approvesIn(user(2, "pm"), projects).map((p) => p.id)).toEqual([1]);
    expect(addsIn(user(2, "pm"), projects).map((p) => p.id)).toEqual([1]);
  });

  it("a developer approves nothing", () => {
    expect(approvesIn(user(5, "employee"), projects)).toEqual([]);
  });

  it("only a pending approval waits", () => {
    expect(waitsForApproval(task(1, { approval: { state: "pending" } } as Partial<Task>))).toBe(true);
    expect(waitsForApproval(task(1))).toBe(false);
  });
});
