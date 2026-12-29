// A circle let go on "Completed": who may do it, and what happens to what is in it.
import { describe, expect, it } from "vitest";
import { mayFinish, planTasks } from "@/features/nodes-map/finish";
import type { Project } from "@/features/projects";
import type { Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";

const project = {
  id: 1,
  name: "منصة",
  pm_id: 2,
  member_ids: [2, 5, 6],
  state: "active",
  statuses: [
    { key: "new", name: "جديدة", tone: "todo" },
    { key: "ok", name: "مكتملة", tone: "done" },
  ],
} as unknown as Project;
const user = (id: number, role: string) => ({ id, role, name: `U${id}` }) as User;
const pm = user(2, "project_manager"), sara = user(5, "employee"), ceo = user(1, "ceo");
const task = (id: number, more: Partial<Task> = {}): Task =>
  ({ id, project_id: 1, code: `TSK-${id}`, title: `Task ${id}`, status: "new", priority: "medium", created_by: 2, subtasks_done: 0, subtasks_total: 0, helper_ids: [], ...more }) as unknown as Task;

describe("completing by dragging", () => {
  it("whoever runs the project completes its tasks at once; the finished ones are left as they are", () => {
    const plan = planTasks(pm, project, [task(1, { assignee_id: 5 }), task(2, { status: "ok" }), task(3, { assignee_id: 6 })]);
    expect(plan).toMatchObject({ to: "ok", approval: [], left: 0, waiting: 0 });
    expect(plan.move.map((t) => t.id)).toEqual([1, 3]);
  });

  it("nobody completes the task of someone else", () => {
    const plan = planTasks(sara, project, [task(1, { assignee_id: 6 })]);
    expect(plan).toMatchObject({ move: [], approval: [], left: 1 });
    expect(mayFinish(sara, { what: "task", project, task: task(1, { assignee_id: 6 }) })).toBe(false);
  });

  it("the person on a task may finish it, now or with an OK, by the same rule as its own page", () => {
    const own = task(1, { assignee_id: 5 });
    const plan = planTasks(sara, project, [own]);
    expect(plan.move.length + plan.approval.length).toBe(1);
    expect(mayFinish(sara, { what: "task", project, task: own })).toBe(true);
  });

  it("a finished track has nothing left to complete", () => {
    expect(mayFinish(pm, { what: "track", project, name: "Login", tasks: [task(1, { status: "ok" })] })).toBe(false);
    expect(mayFinish(pm, { what: "track", project, name: "Login", tasks: [] })).toBe(false);
  });

  it("a project is ended by whoever may end it, and by nobody else", () => {
    expect(mayFinish(ceo, { what: "project", project })).toBe(true);
    expect(mayFinish(sara, { what: "project", project })).toBe(false);
  });
});
