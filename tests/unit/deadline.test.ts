// The deadline is optional on tasks and projects (the client, 14 December 2026: a tick box next to the date): on the
// demo backend and the numbers built on it (the same behaviour the real backend must keep, see docs/backend.md).
import { beforeEach, describe, expect, it } from "vitest";
import { plannedRatio } from "@/features/projects/counts";
import { projectRow } from "@/features/reports/compute";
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

const { projectsMock: projects } = await import("@/features/projects/mock");
const { tasksMock: tasks } = await import("@/features/tasks/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const base = { name: "مشروع بلا موعد", description: "", pm_id: 2, member_ids: [] as number[], start: "2026-12-01", priority: "medium" as const, uses_sprints: false };

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("a project without a deadline", () => {
  it("can be created, and keeps no end", async () => {
    as(2);
    const p = await projects.createProject(base);
    expect(p.end).toBeUndefined();
  });

  it("a deadline that is given is still checked (not before the start)", async () => {
    as(2);
    expect((await fails(projects.createProject({ ...base, end: "2026-11-01" })))?.errors).toHaveProperty("end");
    expect((await projects.createProject({ ...base, end: "2027-01-01" })).end).toBe("2027-01-01");
  });

  it("'' on a change takes the deadline away, and the history says so", async () => {
    as(2);
    const before = getDb().projects.find((p) => p.id === 1)!;
    const start = before.start;
    const p = await projects.updateProject(1, { end: "", note: "بلا موعد حالياً" });
    expect(p.end).toBeUndefined();
    const line = getDb().project_events.filter((e) => e.project_id === 1).at(-1)!;
    expect(line).toMatchObject({ kind: "dates", to: `${start} → -` });
  });

  it("is never overdue, and plans nothing by a day", () => {
    expect(plannedRatio("2026-12-01", undefined, "2027-06-01")).toBe(0);
    const project = { ...getDb().projects[0], end: undefined, state: "active" as const };
    const row = projectRow(project, [], "2099-01-01");
    expect(row.overdue).toBe(false);
    expect(row.behind).toBe(false);
  });
});

describe("a task without a due day", () => {
  it("'' takes the due day away, and the history says so", async () => {
    as(2);
    const id = getDb().tasks.find((t) => t.code === "TSK-118")!.id;
    const t = await tasks.updateTask(id, { due: "" });
    expect(t.due).toBeUndefined();
    expect((await tasks.history(id)).at(-1)).toMatchObject({ kind: "due", to: undefined });
  });
});
