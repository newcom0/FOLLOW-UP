// A finished task's sub-tasks (Yasser, 19 December 2026: a task showed "complete" with 1 of 4 steps done): finishing
// a task finishes its steps, and a finished or cancelled task's steps are locked until it is opened again.
import { beforeEach, describe, expect, it } from "vitest";
import { stepsClosed } from "@/features/tasks/rules";
import type { ApiError } from "@/shared/api/errors";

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
const openTask = () => getDb().tasks.find((t) => t.subtasks_total > t.subtasks_done && !stepsClosed(getDb().projects.find((p) => p.id === t.project_id)!, t))!;
const doneKey = (projectId: number) => getDb().projects.find((p) => p.id === projectId)!.statuses.find((s) => s.tone === "done")!.key;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("a closed task's steps", () => {
  it("are closed when the task is done or cancelled, and open otherwise", () => {
    const project = { statuses: [{ key: "todo", tone: "todo" }, { key: "done", tone: "done" }, { key: "x", tone: "cancelled" }] } as never;
    expect(stepsClosed(project, { status: "done" })).toBe(true);
    expect(stepsClosed(project, { status: "x" })).toBe(true);
    expect(stepsClosed(project, { status: "todo" })).toBe(false);
  });

  it("are all finished when the project manager moves the task to done, then locked", async () => {
    const task = openTask();
    as(getDb().projects.find((p) => p.id === task.project_id)!.pm_id);
    await api.moveTask(task.id, { status: doneKey(task.project_id) });
    const steps = await api.subtasks(task.id);
    expect(steps.every((s) => s.done)).toBe(true);
    expect((await api.task(task.id)).subtasks_done).toBe(steps.length);
    expect((await fails(api.updateSubtask(steps[0].id, { done: false })))?.status).toBe(409);
    expect((await fails(api.addSubtask(task.id, { title: "خطوة" })))?.status).toBe(409);
    expect((await fails(api.deleteSubtask(steps[0].id)))?.status).toBe(409);
  });

  it("are settled when read, for demo data saved before the rule (a finished task with open steps)", async () => {
    const task = openTask();
    as(getDb().projects.find((p) => p.id === task.project_id)!.pm_id);
    task.status = doneKey(task.project_id);
    const steps = await api.subtasks(task.id);
    expect(steps.every((s) => s.done)).toBe(true);
  });
});
