// The task list's quick tools (Yasser, 19 December 2026: "Yes, add them"): a field changes in the row exactly when the
// task's edit card would allow it, and a change made to many ticked tasks touches only those this person may change,
// counting each one left out by its reason.
import { describe, expect, it } from "vitest";
import type { Project } from "@/features/projects/types";
import { listTools, planBulkEdit, planBulkMove } from "@/features/tasks/rules";
import type { Task } from "@/features/tasks/types";
import type { User } from "@/shared/api/types";
import { DEFAULT_STATUSES } from "@/shared/lib/statuses";

// PM 2, members 4 (a team leader), 5 and 6 (employees); 9 works elsewhere.
const project = { id: 1, pm_id: 2, member_ids: [2, 4, 5, 6], statuses: DEFAULT_STATUSES, phases: [] } as unknown as Project;
const task = (over: Partial<Task>): Task =>
  ({ id: 1, code: "TSK-1", project_id: 1, title: "t", description: "", priority: "medium", status: "in_progress", subtasks_done: 0, subtasks_total: 0, created_by: 2, assignee_id: 6, updated_at: "2026-12-01T00:00:00Z", ...over }) as Task;
const pm = { id: 2, role: "pm" } as User;
const lead = { id: 4, role: "lead" } as User;
const employee = (id: number) => ({ id, role: "employee" }) as User;
const ceo = { id: 1, role: "ceo" } as User;
const admin = { id: 3, role: "admin" } as User;

describe("listTools: the same rights as the edit card", () => {
  it("the managers change every field of any task", () => {
    for (const u of [pm, lead, ceo]) expect(listTools(u, project, task({}))).toEqual({ priority: true, due: true, assignee: true, phase: true, status: true });
  });

  it("the person who made a task changes it as they want", () => {
    const t = task({ created_by: 5, assignee_id: 6 });
    expect(listTools(employee(5), project, t)).toEqual({ priority: true, due: true, assignee: true, phase: true, status: true });
  });

  it("the person doing a task moves it, but its fields stay read-only (as on the edit card)", () => {
    const t = task({ created_by: 2, assignee_id: 6 });
    expect(listTools(employee(6), project, t)).toEqual({ priority: false, due: false, assignee: false, phase: false, status: true });
  });

  it("a participant moves it too, an outsider to the task changes nothing", () => {
    const t = task({ created_by: 2, assignee_id: 6, helper_ids: [5] });
    expect(listTools(employee(5), project, t).status).toBe(true);
    expect(listTools(employee(5), project, task({ created_by: 2, assignee_id: 6 }))).toEqual({ priority: false, due: false, assignee: false, phase: false, status: false });
  });

  it("someone who made the task but left the project, and the system admin, change nothing", () => {
    expect(listTools(employee(9), project, task({ created_by: 9 })).priority).toBe(false);
    expect(listTools(admin, project, task({ created_by: 3 })).priority).toBe(false);
  });
});

describe("planBulkMove: each ticked task follows its own move", () => {
  it("moves what may move and counts the others with their reason", () => {
    const mine = task({ id: 1, created_by: 2, assignee_id: 6 });
    const already = task({ id: 2, created_by: 2, assignee_id: 6, status: "in_review" });
    const notMine = task({ id: 3, created_by: 2, assignee_id: 5 });
    const plan = planBulkMove(employee(6), project, [mine, already, notMine], "in_review");
    expect(plan.move.map((t) => t.id)).toEqual([1]);
    expect(plan.approval).toEqual([]);
    expect(plan.skipped).toEqual({ no_change: 1, not_allowed: 1 });
  });

  it("done by a participant becomes an approval request; by the assignee or a manager it just moves", () => {
    const t = task({ id: 1, created_by: 2, assignee_id: 6, helper_ids: [5] });
    expect(planBulkMove(employee(5), project, [t], "completed").approval.map((x) => x.id)).toEqual([1]);
    expect(planBulkMove(employee(6), project, [t], "completed").move.map((x) => x.id)).toEqual([1]);
    expect(planBulkMove(pm, project, [t], "completed").move.map((x) => x.id)).toEqual([1]);
  });

  it("blocked and cancelled are never moved in bulk: each needs its own reason", () => {
    const list = [task({ id: 1 }), task({ id: 2 })];
    expect(planBulkMove(pm, project, list, "blocked")).toEqual({ move: [], approval: [], skipped: { needs_reason: 2 } });
    expect(planBulkMove(pm, project, list, "cancelled").skipped).toEqual({ needs_reason: 2 });
  });

  it("cancelling is for the managers and the task's maker", () => {
    const t = task({ id: 1, created_by: 2, assignee_id: 6 });
    expect(planBulkMove(employee(6), project, [t], "cancelled").skipped).toEqual({ managers_only: 1 });
  });

  it("a status the project doesn't have is left out", () => {
    expect(planBulkMove(pm, project, [task({})], "nowhere").skipped).toEqual({ unknown: 1 });
  });
});

describe("planBulkEdit: only the tasks this person may edit, and only real changes", () => {
  it("the maker edits their own, not the others'", () => {
    const own = task({ id: 1, created_by: 5, priority: "low" });
    const others = task({ id: 2, created_by: 2, priority: "low" });
    const same = task({ id: 3, created_by: 5, priority: "high" });
    const plan = planBulkEdit(employee(5), project, [own, others, same], (t) => (t.priority === "high" ? null : { priority: "high" as const }));
    expect(plan.edit).toEqual([{ task: own, patch: { priority: "high" } }]);
    expect(plan.skipped).toEqual({ not_allowed: 1, no_change: 1 });
  });

  it("a manager edits them all", () => {
    const list = [task({ id: 1, created_by: 5 }), task({ id: 2, created_by: 6 })];
    const plan = planBulkEdit(lead, project, list, () => ({ assignee_id: 4 }));
    expect(plan.edit.map((e) => e.task.id)).toEqual([1, 2]);
    expect(plan.skipped).toEqual({});
  });
});
