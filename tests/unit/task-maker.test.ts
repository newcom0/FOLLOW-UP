// The person who made a task owns it (Yasser, 16 December 2026: "if someone made a task he should be able to move or
// edit it as he wants"): they move it (Done with no approval), cancel it and edit it, while they work in the project.
// On the rules and on the demo backend (the real backend must keep the same rules, see docs/backend.md section 4).
import { beforeEach, describe, expect, it } from "vitest";
import type { Project } from "@/features/projects/types";
import { canCancelTask, canEditTask, canMoveTask, planMove } from "@/features/tasks/rules";
import type { Task } from "@/features/tasks/types";
import { ApiError } from "@/shared/api/errors";
import type { User } from "@/shared/api/types";
import { DEFAULT_STATUSES } from "@/shared/lib/statuses";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { tasksMock: api } = await import("@/features/tasks/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

const project = { id: 1, pm_id: 2, member_ids: [2, 4, 5, 6], statuses: DEFAULT_STATUSES } as unknown as Project;
const task = (over: Partial<Task>): Task =>
  ({ id: 1, code: "TSK-1", project_id: 1, title: "t", description: "", priority: "medium", status: "in_progress", subtasks_done: 0, subtasks_total: 0, created_by: 5, assignee_id: 6, updated_at: "2026-12-01T00:00:00Z", ...over }) as Task;
const employee = (id: number) => ({ id, role: "employee" }) as User;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rules", () => {
  it("the maker moves, cancels and edits their task even when it is given to someone else", () => {
    const t = task({});
    expect(canMoveTask(employee(5), project, t)).toBe(true);
    expect(canEditTask(employee(5), project, t)).toBe(true);
    expect(canCancelTask(employee(5), project, t)).toBe(true);
    // Done with no approval, and cancelled (with a reason) like a manager.
    expect(planMove(employee(5), project, t, "completed")).toBe("move");
    expect(planMove(employee(5), project, t, "cancelled", "لم نعد نحتاجها")).toBe("move");
    expect(planMove(employee(5), project, task({ status: "cancelled" }), "new")).toBe("move");
  });

  it("someone else in the project who didn't make it doesn't get that", () => {
    const t = task({ assignee_id: null as unknown as number });
    expect(canMoveTask(employee(4), { ...project, member_ids: [2, 4, 5, 6] }, t)).toBe(false);
    expect(canEditTask(employee(6), project, t)).toBe(false);
    expect(canCancelTask(employee(6), project, t)).toBe(false);
    expect(canCancelTask(employee(6), project)).toBe(false);
  });

  it("the maker loses it once they leave the project", () => {
    const gone = { ...project, member_ids: [2, 4, 6] };
    expect(canEditTask(employee(5), gone, task({}))).toBe(false);
    expect(canMoveTask(employee(5), gone, task({}))).toBe(false);
  });
});

describe("the demo backend", () => {
  it("an employee makes a task for a colleague, then edits it and marks it done with no approval", async () => {
    as(5);
    const made = await api.createTask(1, { title: "مراجعة النصوص", description: "", priority: "medium", assignee_id: 6 });
    const edited = await api.updateTask(made.id, { title: "مراجعة نصوص الصفحة الرئيسية", priority: "high" });
    expect(edited).toMatchObject({ title: "مراجعة نصوص الصفحة الرئيسية", priority: "high" });
    const { task: done, outcome } = await api.moveTask(made.id, { status: "completed" });
    expect(outcome).toBe("moved");
    expect(done.status).toBe("completed");
  });

  it("the maker can't put someone from outside the project on it (422); someone else can't edit it (403)", async () => {
    as(5);
    const made = await api.createTask(1, { title: "مهمة", description: "", priority: "low" });
    expect((await fails(api.updateTask(made.id, { assignee_id: 3 })))?.status).toBe(422);
    as(7);
    expect((await fails(api.updateTask(made.id, { title: "تغيير" })))?.status).toBe(403);
  });
});
