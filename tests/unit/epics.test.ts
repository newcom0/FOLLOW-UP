// Tracks (محاور, the epics) and sub-tasks (Yasser, 19 December 2026: track → task → sub-task). The counting and the
// layout (features/tasks/epics.ts), and the demo backend's rules, which the real backend must keep (docs/backend.md):
// who may change tracks and sub-tasks, a task's counts following its ticks, a removed track keeping its tasks.
import { beforeEach, describe, expect, it } from "vitest";
import { epicStats, leadsKept, leadsOf, leadsPatch, NO_EPIC, planetSize, ratioArc, ringSpots, stepsOf, tasksOf } from "@/features/tasks/epics";
import type { Subtask, Task } from "@/features/tasks/types";
import { ApiError } from "@/shared/api/errors";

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
const byCode = (code: string) => getDb().tasks.find((t) => t.code === code)!;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

type T = Pick<Task, "epic_id" | "due" | "subtasks_done" | "subtasks_total" | "assignee_id" | "helper_ids"> & { done?: boolean };
const t = (over: Partial<T>): T => ({ subtasks_done: 0, subtasks_total: 0, ...over });

describe("counting a track", () => {
  it("sorts tasks into their track, and the ones in none (or in a removed one) into 'no track'", () => {
    const list = [t({ epic_id: 1 }), t({ epic_id: 2 }), t({}), t({ epic_id: 9 })];
    expect(tasksOf(1, list, [{ id: 1 }, { id: 2 }])).toHaveLength(1);
    expect(tasksOf(NO_EPIC, list, [{ id: 1 }, { id: 2 }])).toEqual([list[2], list[3]]);
  });

  it("counts done, late (open only), the share, the sub-tasks and the people on open work", () => {
    const list = [
      t({ done: true, due: "2026-12-01", subtasks_done: 2, subtasks_total: 2, assignee_id: 4 }),
      t({ due: "2026-12-10", subtasks_done: 1, subtasks_total: 3, assignee_id: 5, helper_ids: [6, 5] }),
      t({ due: "2026-12-30", assignee_id: 6 }),
    ];
    const s = epicStats(list, (x) => !!x.done, "2026-12-19");
    expect(s).toMatchObject({ total: 3, done: 1, open: 2, late: 1, subDone: 3, subTotal: 5, people: [5, 6] });
    expect(s.ratio).toBeCloseTo(1 / 3);
    expect(epicStats([], () => false, "2026-12-19").ratio).toBe(0);
  });

  it("orders a task's steps by their place", () => {
    const steps = [
      { id: 1, task_id: 7, position: 2 },
      { id: 2, task_id: 7, position: 1 },
      { id: 3, task_id: 8, position: 1 },
    ] as Subtask[];
    expect(stepsOf(7, steps).map((s) => s.id)).toEqual([2, 1]);
  });
});

describe("the planets' places", () => {
  it("spreads planets evenly round the ellipse, the first at the top", () => {
    const s = ringSpots(4, 300, 200);
    expect(s[0]).toEqual({ x: 0, y: -200 });
    expect(s[1]).toEqual({ x: 300, y: 0 });
    expect(s[2]).toEqual({ x: 0, y: 200 });
    expect(ringSpots(0, 10, 10)).toEqual([]);
  });

  it("grows a planet with its work, within its bounds", () => {
    expect(planetSize(0)).toBe(58);
    expect(planetSize(50)).toBe(92);
    expect(planetSize(6)).toBeGreaterThan(58);
  });

  it("draws the done share as an arc, a whole circle when all is done", () => {
    expect(ratioArc(32, 27, 0.25)).toBe("M32 5 A27 27 0 0 1 59.00 32.00");
    expect(ratioArc(32, 27, 0.75)).toContain(" 0 1 1 ");
    expect(ratioArc(32, 27, 1)).toContain("a27 27 0 1 1 0 54");
  });
});

describe("the demo backend", () => {
  it("lists a project's tracks, and its sub-tasks match each task's counts", async () => {
    as(2);
    const epics = await api.epics(1);
    expect(epics.map((e) => e.code)).toEqual(["TRK-1", "TRK-2", "TRK-3", "TRK-4"]);
    const steps = await api.projectSubtasks(1);
    const t104 = byCode("TSK-104");
    const mine = steps.filter((s) => s.task_id === t104.id);
    expect(mine).toHaveLength(t104.subtasks_total);
    expect(mine.filter((s) => s.done)).toHaveLength(t104.subtasks_done);
  });

  it("lets the project's manager add, change and remove a track; its tasks stay, in no track", async () => {
    as(2);
    const e = await api.createEpic(1, { title: "  الدفع  ", owner_id: 4 });
    expect(e).toMatchObject({ title: "الدفع", project_id: 1, owner_id: 4, code: `TRK-${e.id}` });
    await api.updateTask(byCode("TSK-115").id, { epic_id: e.id });
    expect(byCode("TSK-115").epic_id).toBe(e.id);
    const changed = await api.updateEpic(e.id, { title: "الدفع والفواتير", owner_id: null });
    expect(changed.title).toBe("الدفع والفواتير");
    expect(changed.owner_id).toBeUndefined();
    await api.deleteEpic(e.id);
    expect(byCode("TSK-115").epic_id).toBeUndefined();
    expect(getDb().tasks.some((x) => x.code === "TSK-115")).toBe(true);
  });

  it("keeps a second person who answers for a track, never one without a first or the same one twice", async () => {
    as(2);
    const e = await api.createEpic(1, { title: "الدفع", owner_id: 4, co_owner_id: 5 });
    expect(leadsOf(e)).toEqual([4, 5]);
    expect(leadsOf(await api.updateEpic(e.id, { title: "المال" }))).toEqual([4, 5]);
    // The first one leaves: the second takes their place.
    const left = await api.updateEpic(e.id, { owner_id: null });
    expect([left.owner_id, left.co_owner_id]).toEqual([5, undefined]);
    expect(leadsOf(await api.updateEpic(e.id, { co_owner_id: 5 }))).toEqual([5]);
    expect((await fails(api.updateEpic(e.id, { co_owner_id: 9 })))?.errors?.co_owner_id).toBeTruthy();
    expect(leadsOf(await api.updateEpic(e.id, { owner_id: null, co_owner_id: null }))).toEqual([]);
  });

  it("sends only what changed of the two, and knows when a server kept one of them", () => {
    const track = { owner_id: 4, co_owner_id: 5 };
    expect(leadsPatch([4, 5], track)).toEqual({});
    expect(leadsPatch([4, 6], track)).toEqual({ co_owner_id: 6 });
    expect(leadsPatch([5], track)).toEqual({ owner_id: 5, co_owner_id: null });
    expect(leadsPatch([], track)).toEqual({ owner_id: null, co_owner_id: null });
    expect(leadsPatch([4], { owner_id: 4 })).toEqual({});
    expect([leadsKept({ owner_id: 4 }, [4, 5]), leadsKept({ owner_id: 4 }, [4]), leadsKept({}, [])]).toEqual([false, true, true]);
  });

  it("refuses tracks from an employee, an empty name, an owner outside the project and a track of another project", async () => {
    as(5);
    expect((await fails(api.createEpic(1, { title: "x" })))?.status).toBe(403);
    as(2);
    expect((await fails(api.createEpic(1, { title: "  " })))?.errors?.title).toBeTruthy();
    expect((await fails(api.createEpic(2, { title: "x", owner_id: 5 })))?.errors?.owner_id).toBeTruthy();
    const other = (await api.epics(2))[0];
    expect((await fails(api.updateTask(byCode("TSK-118").id, { epic_id: other.id })))?.errors?.epic_id).toBeTruthy();
  });

  it("keeps a task's counts in step with its sub-tasks as the person on it adds, ticks and removes them", async () => {
    as(5); // Sara: TSK-118 is hers.
    const task = byCode("TSK-118");
    const before = task.subtasks_total;
    const s = await api.addSubtask(task.id, { title: "نسخة الوضع الليلي" });
    expect(byCode("TSK-118").subtasks_total).toBe(before + 1);
    await api.updateSubtask(s.id, { done: true });
    expect(byCode("TSK-118").subtasks_done).toBe(1);
    expect(getDb().subtasks.find((x) => x.id === s.id)).toMatchObject({ done: true, done_by: 5 });
    await api.updateSubtask(s.id, { done: false });
    expect(getDb().subtasks.find((x) => x.id === s.id)?.done_by).toBeUndefined();
    await api.deleteSubtask(s.id);
    expect(byCode("TSK-118").subtasks_total).toBe(before);
  });

  it("refuses sub-tasks from someone not on the task and not managing it, and an empty one", async () => {
    as(7); // Zainab: in the project, not on TSK-118, not its maker.
    expect((await fails(api.addSubtask(byCode("TSK-118").id, { title: "x" })))?.status).toBe(403);
    as(5);
    expect((await fails(api.addSubtask(byCode("TSK-118").id, { title: " " })))?.errors?.title).toBeTruthy();
  });
});
