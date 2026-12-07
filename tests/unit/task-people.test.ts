// Several people on a task (the client, 7 December 2026): one main person and participants. The pure rules, the board's
// person filter, and the demo backend as different people.
import { beforeEach, describe, expect, it } from "vitest";
import { fitsFilter, NO_FILTER } from "@/features/tasks/board-filter";
import { canMoveTask, cleanHelpers, isOnTask, LIMITS, peopleOn } from "@/features/tasks/rules";
import type { Task } from "@/features/tasks/types";
import { ApiError } from "@/shared/api/errors";
import type { User } from "@/shared/api/types";
import { DEFAULT_STATUSES } from "@/shared/lib/statuses";

// The demo backend reads the session from localStorage: a small in-memory one for Node.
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

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin. TSK-109 is Sara's (5), in project 1.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const task = (code: string) => getDb().tasks.find((t) => t.code === code)!;
const toldOf = (userId: number, kind: string, taskId: number) => getDb().notifications.filter((n) => n.user_id === userId && n.kind === kind && n.task_id === taskId);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rules", () => {
  const t = { assignee_id: 5, helper_ids: [6, 7] };

  it("the main person comes first, then the participants, each once", () => {
    expect(peopleOn(t)).toEqual([5, 6, 7]);
    expect(peopleOn({ assignee_id: 5, helper_ids: [5, 6] })).toEqual([5, 6]);
    expect(peopleOn({ helper_ids: [6] })).toEqual([6]);
    expect(peopleOn({})).toEqual([]);
  });

  it("a participant is on the task, like the main person", () => {
    expect(isOnTask(6, t)).toBe(true);
    expect(isOnTask(5, t)).toBe(true);
    expect(isOnTask(9, t)).toBe(false);
  });

  it("the kept list drops repeats, the main person and anyone refused", () => {
    expect(cleanHelpers([6, 6, 5, 7, 8], 5, (id) => id !== 8)).toEqual([6, 7]);
  });

  it("a participant who is in the project may move the task", () => {
    const project = { pm_id: 2, member_ids: [5, 6], statuses: DEFAULT_STATUSES };
    const six = { id: 6, role: "employee", active: true } as User;
    expect(canMoveTask(six, project, t)).toBe(true);
    expect(canMoveTask(six, project, { assignee_id: 5 })).toBe(false);
  });

  it("the board's person filter shows the tasks they take part in", () => {
    const one = { id: 1, status: "todo", ...t } as unknown as Task;
    const project = { statuses: DEFAULT_STATUSES };
    expect(fitsFilter(project, one, { ...NO_FILTER, assignee: 7 }, "2026-12-07")).toBe(true);
    expect(fitsFilter(project, one, { ...NO_FILTER, assignee: 4 }, "2026-12-07")).toBe(false);
  });
});

describe("the demo backend", () => {
  it("the PM adds participants: they are told, it shows in their tasks and the history, and they can move it", async () => {
    as(2);
    const id = task("TSK-109").id;
    const saved = await api.updateTask(id, { helper_ids: [6, 7] });
    expect(saved.helper_ids).toEqual([6, 7]);
    expect(toldOf(6, "task_assigned", id)).toHaveLength(1);
    expect(toldOf(7, "task_assigned", id)).toHaveLength(1);
    const line = (await api.history(id)).at(-1)!;
    expect(line).toMatchObject({ kind: "helpers", to: "6,7" });
    expect(line.from).toBeUndefined();

    as(6);
    expect((await api.myTasks()).map((t) => t.id)).toContain(id);
    const moved = await api.moveTask(id, { status: "in_review" });
    expect(moved.task.status).toBe("in_review");
    // The main person hears of the move, the other participant too.
    expect(toldOf(5, "task_status", id).length).toBeGreaterThan(0);
    expect(toldOf(7, "task_status", id).length).toBeGreaterThan(0);
  });

  it("taking one off tells nobody new and writes who left; sending the same list writes nothing", async () => {
    as(2);
    const id = task("TSK-109").id;
    await api.updateTask(id, { helper_ids: [6, 7] });
    await api.updateTask(id, { helper_ids: [7] });
    expect((await api.history(id)).at(-1)).toMatchObject({ kind: "helpers", from: "6,7", to: "7" });
    expect(toldOf(7, "task_assigned", id)).toHaveLength(1);
    const before = (await api.history(id)).length;
    await api.updateTask(id, { helper_ids: [7] });
    expect(await api.history(id)).toHaveLength(before);
  });

  it("a participant who becomes the main person leaves the participants", async () => {
    as(2);
    const id = task("TSK-109").id;
    await api.updateTask(id, { helper_ids: [6, 7] });
    const saved = await api.updateTask(id, { assignee_id: 6 });
    expect(saved.assignee_id).toBe(6);
    expect(saved.helper_ids).toEqual([7]);
  });

  it("a new task can have participants from the start; someone outside the project joins it", async () => {
    as(2);
    const project = getDb().projects.find((p) => p.id === 1)!;
    const outsider = getDb().users.find((u) => u.active && u.role === "employee" && !project.member_ids.includes(u.id) && u.id !== project.pm_id);
    const helpers = [6, ...(outsider ? [outsider.id] : [])];
    const made = await api.createTask(1, { title: "مراجعة التصميم مع الفريق", priority: "medium", assignee_id: 5, helper_ids: [...helpers, 5] });
    expect(made.helper_ids).toEqual(helpers);
    for (const h of helpers) expect(toldOf(h, "task_assigned", made.id)).toHaveLength(1);
    if (outsider) expect(getDb().projects.find((p) => p.id === 1)!.member_ids).toContain(outsider.id);
  });

  it("refuses the system admin, too many people, and someone who may not edit the task", async () => {
    as(2);
    const id = task("TSK-109").id;
    expect((await fails(api.updateTask(id, { helper_ids: [8] })))?.errors?.helper_ids).toBeTruthy();
    const many = getDb().users.filter((u) => u.active && u.role !== "admin").map((u) => u.id).slice(0, LIMITS.helpers + 1);
    if (many.length > LIMITS.helpers) expect((await fails(api.updateTask(id, { helper_ids: many })))?.errors?.helper_ids).toBeTruthy();
    as(5);
    expect((await fails(api.updateTask(id, { helper_ids: [6] })))?.status).toBe(403);
  });
});
