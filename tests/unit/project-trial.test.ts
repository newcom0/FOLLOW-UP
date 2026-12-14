// The trial mark («تجريبي») on projects: the monitor and the CEO set it when they make a project, or later; anyone else
// who sends it gets 403 (Yasser for the client, 14 December 2026; docs/backend.md section 24).
import { beforeEach, describe, expect, it } from "vitest";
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

const { projectsMock: api } = await import("@/features/projects/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 monitor, 4 team leader, 5 employee, 8 admin. Project 1 is run by 2.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const project = (id: number) => getDb().projects.find((p) => p.id === id)!;
const input = { name: "مشروع تجريبي", description: "", pm_id: 2, member_ids: [], start: "2026-12-01", priority: "medium" as const, uses_sprints: false };

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the trial mark on projects", () => {
  it("the monitor makes a trial project; the list carries the mark", async () => {
    as(3);
    const made = await api.createProject({ ...input, trial: true });
    expect(project(made.id).trial).toBe(true);
    expect((await api.projects()).find((p) => p.id === made.id)?.trial).toBe(true);
  });

  it("the CEO takes it off, and the monitor puts it back on a project she doesn't run; the history has both", async () => {
    as(1);
    await api.updateProject(1, { trial: true });
    expect(project(1).trial).toBe(true);
    as(3);
    await api.updateProject(1, { trial: false });
    expect(project(1).trial).toBeUndefined();
    expect(getDb().project_events.filter((e) => e.project_id === 1 && e.kind === "details" && e.to === "trial").map((e) => e.actor_id)).toEqual([1, 3]);
  });

  it("403 for anyone else who sends it, the project's own manager too; without it they work as before", async () => {
    as(2);
    expect((await fails(api.createProject({ ...input, trial: true })))?.status).toBe(403);
    expect((await fails(api.updateProject(1, { trial: false })))?.status).toBe(403);
    expect((await fails(api.updateProject(1, { name: "x", trial: true })))?.status).toBe(403);
    await api.updateProject(1, { priority: "high" });
    expect(project(1)).toMatchObject({ priority: "high" });
    expect(project(1).trial).toBeUndefined();
    for (const id of [4, 5, 8]) {
      as(id);
      expect((await fails(api.updateProject(1, { trial: true })))?.status).toBe(403);
    }
  });
});
