// Overwatch: anyone who can see a project turns it on for themselves, and hears of every new and finished task (docs/backend.md 7.1).
import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api/errors";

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

const { tasksMock: tasks } = await import("@/features/tasks/mock");
const { projectsMock: projects } = await import("@/features/projects/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const idOf = (code: string) => getDb().tasks.find((t) => t.code === code)!.id;
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
/** The kinds of the notifications made after the seed, for one person. */
const newFor = (userId: number, after = seedCount) => getDb().notifications.filter((n) => n.user_id === userId && n.id > after).map((n) => n.kind);
let seedCount = 0;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
  seedCount = getDb().seq.notification;
});

describe("Overwatch", () => {
  it("is each person's own switch, and shows only to them", async () => {
    as(5);
    expect((await projects.project(1)).watching).toBe(false);
    expect((await projects.watch(1, true)).watching).toBe(true);
    expect((await projects.project(1)).watching).toBe(true);
    expect((await projects.projects()).find((p) => p.id === 1)!.watching).toBe(true);
    as(6);
    expect((await projects.project(1)).watching).toBe(false);
    as(5);
    expect((await projects.watch(1, false)).watching).toBe(false);
    expect(getDb().project_watchers.filter((w) => w.user_id === 5)).toEqual([]);
  });

  it("needs to see the project", async () => {
    as(5); // Sara is not in PRJ-2
    expect(await fails(projects.watch(2, true))).toBeInstanceOf(ApiError);
    expect(getDb().project_watchers.some((w) => w.user_id === 5)).toBe(false);
  });

  it("tells watchers of every new task and every finished one, never the one who did it", async () => {
    as(5);
    await projects.watch(1, true);
    as(2);
    await projects.watch(1, true);
    const task = await tasks.createTask(1, { title: "مهمة للمراقبة", priority: "low" });
    expect(newFor(5)).toEqual(["watch_task_created"]);
    expect(newFor(2)).toEqual([]); // the PM made it
    expect(newFor(3)).toEqual(["watch_task_created"]); // Huda watches PRJ-1 in the demo data
    const before = getDb().seq.notification;
    await tasks.moveTask(task.id, { status: "completed" }); // the PM may finish it at once
    expect(newFor(5, before)).toContain("watch_task_done");
    expect(newFor(3, before)).toContain("watch_task_done");
    expect(newFor(2, before)).toEqual([]);
  });

  it("an approved completion counts as finished; a move that isn't done doesn't", async () => {
    // A participant (not the person it is given to) still asks for approval (15 December 2026).
    Object.assign(getDb().tasks.find((t) => t.code === "TSK-109")!, { assignee_id: 6, helper_ids: [5] });
    as(6);
    await projects.watch(1, true);
    as(5);
    await tasks.moveTask(idOf("TSK-109"), { status: "in_review" });
    expect(newFor(6).filter((k) => k.startsWith("watch_"))).toEqual([]);
    await tasks.moveTask(idOf("TSK-109"), { status: "completed" }); // Sara asks: an approval request, not done yet
    expect(newFor(6).filter((k) => k.startsWith("watch_"))).toEqual([]);
    as(2);
    await tasks.decideCompletion(idOf("TSK-109"), { approve: true });
    expect(newFor(6).filter((k) => k.startsWith("watch_"))).toEqual(["watch_task_done"]);
  });

  it("a watcher who turned the kind off in their preferences isn't told", async () => {
    as(5);
    await projects.watch(1, true);
    getDb().notification_prefs[5] = { watch_task_created: false };
    as(2);
    await tasks.createTask(1, { title: "مهمة أخرى", priority: "low" });
    expect(newFor(5)).toEqual([]);
  });
});
