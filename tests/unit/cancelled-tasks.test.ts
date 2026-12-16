// Cancelled tasks (15 December 2026): a «ملغاة» column; a team leader (or anyone who manages the project's tasks)
// cancels a task or brings it back; a cancelled task stays in the project but counts nowhere. On the rules and on the
// demo backend (the real backend must keep the same behaviour, see docs/backend.md).
import { beforeEach, describe, expect, it } from "vitest";
import { countTasks, isCancelled, isFinished, lateDays } from "@/features/projects/counts";
import { sprintNumbers } from "@/features/projects/sprints";
import type { Project, Sprint } from "@/features/projects/types";
import { myNumbers } from "@/features/tasks/my-summary";
import { openDependencies, planMove } from "@/features/tasks/rules";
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
const idOf = (code: string) => getDb().tasks.find((t) => t.code === code)!.id;
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

const project = { id: 1, pm_id: 2, member_ids: [2, 4, 5], statuses: DEFAULT_STATUSES } as unknown as Project;
const task = (over: Partial<Task>): Task =>
  ({ id: 1, code: "TSK-1", project_id: 1, title: "t", description: "", priority: "medium", status: "new", subtasks_done: 0, subtasks_total: 0, updated_at: "2026-12-01T00:00:00Z", ...over }) as Task;
const user = (id: number, role: User["role"]) => ({ id, role }) as User;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rules", () => {
  it("every project has a «ملغاة» status of the cancelled family", () => {
    expect(DEFAULT_STATUSES.at(-1)).toMatchObject({ key: "cancelled", name: "ملغاة", tone: "cancelled" });
  });

  it("a cancelled task is finished but not done, and never late", () => {
    const t = task({ status: "cancelled", due: "2026-11-01" });
    expect(isCancelled(project, t)).toBe(true);
    expect(isFinished(project, t)).toBe(true);
    expect(lateDays(project, t, "2026-12-15")).toBe(0);
  });

  it("counts leave cancelled tasks out of the total, so they don't lower the progress", () => {
    const tasks = [task({ id: 1, status: "completed" }), task({ id: 2, status: "new" }), task({ id: 3, status: "cancelled", due: "2026-11-01" })];
    expect(countTasks(project, tasks, "2026-12-15")).toMatchObject({ total: 2, done: 1, cancelled: 1, late: 0, ratio: 0.5 });
  });

  it("a person's numbers and a sprint's plan leave them out too", () => {
    const mine = [task({ id: 1, status: "completed" }), task({ id: 2, status: "cancelled" })];
    expect(myNumbers(mine, [project], "2026-12-15")).toMatchObject({ total: 1, open: 0, done: 1, ratio: 1 });
    const sprint = { id: 9 } as Sprint;
    expect(sprintNumbers(project, sprint, [{ sprint_id: 9, status: "new" }, { sprint_id: 9, status: "cancelled" }])).toMatchObject({ planned: 1, done: 0 });
  });

  it("a cancelled task no longer holds up the tasks that wait for it", () => {
    const all = [task({ id: 1, status: "cancelled" }), task({ id: 2, status: "new" })];
    expect(openDependencies(project, { depends_on: [1, 2] }, all).map((t) => t.id)).toEqual([2]);
  });

  it("only the people who manage the tasks cancel one or bring it back", () => {
    const mine = task({ status: "in_progress", assignee_id: 5 });
    expect(planMove(user(5, "employee"), project, mine, "cancelled")).toBe("managers_only");
    expect(planMove(user(4, "lead"), project, mine, "cancelled", "العميل ألغى الميزة")).toBe("move");
    expect(planMove(user(2, "pm"), project, mine, "cancelled", "العميل ألغى الميزة")).toBe("move");
    const gone = task({ status: "cancelled", assignee_id: 5 });
    expect(planMove(user(5, "employee"), project, gone, "new")).toBe("managers_only");
    expect(planMove(user(4, "lead"), project, gone, "new")).toBe("move");
  });

  it("cancelling asks for a reason first, like blocking (16 December 2026)", () => {
    const mine = task({ status: "in_progress", assignee_id: 5 });
    expect(planMove(user(4, "lead"), project, mine, "cancelled")).toBe("needs_reason");
    expect(planMove(user(4, "lead"), project, mine, "cancelled", "   ")).toBe("needs_reason");
    // Bringing it back needs no reason.
    expect(planMove(user(4, "lead"), project, task({ status: "cancelled" }), "new")).toBe("move");
  });
});

describe("the demo backend", () => {
  it("a team leader cancels a task and brings it back, each with a history line", async () => {
    as(4);
    const id = idOf("TSK-118");
    const { task: cancelled } = await api.moveTask(id, { status: "cancelled", cancel_reason: "  العميل ألغى الميزة " });
    expect(cancelled).toMatchObject({ status: "cancelled", cancel_reason: "العميل ألغى الميزة" });
    expect((await api.history(id)).at(-1)).toMatchObject({ kind: "status", to: "cancelled", actor_id: 4, note: "العميل ألغى الميزة" });
    const { task: back } = await api.moveTask(id, { status: "new" });
    expect(back.status).toBe("new");
    expect(back.cancel_reason).toBeUndefined();
  });

  it("the person on the task can't cancel it (403), nor bring it back", async () => {
    as(5);
    const id = idOf("TSK-118");
    expect((await fails(api.moveTask(id, { status: "cancelled", cancel_reason: "لا حاجة لها" })))?.status).toBe(403);
    as(2);
    await api.moveTask(id, { status: "cancelled", cancel_reason: "لا حاجة لها" });
    as(5);
    expect((await fails(api.moveTask(id, { status: "new" })))?.status).toBe(403);
  });

  it("cancelling without a reason is refused (422 on cancel_reason); the blocked reason doesn't count", async () => {
    as(4);
    const id = idOf("TSK-118");
    const e = await fails(api.moveTask(id, { status: "cancelled" }));
    expect(e?.status).toBe(422);
    expect((e as { errors?: Record<string, string> })?.errors?.cancel_reason).toBe("اكتب سبب إلغاء المهمة.");
    expect((await fails(api.moveTask(id, { status: "cancelled", blocked_reason: "سبب" })))?.status).toBe(422);
  });

  it("a new task can't start cancelled (422)", async () => {
    as(2);
    const e = await fails(api.createTask(1, { title: "مهمة", description: "", priority: "medium", status: "cancelled" }));
    expect(e?.status).toBe(422);
  });
});
