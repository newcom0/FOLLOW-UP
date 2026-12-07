// The monitor opens a completed project again (the client, 7 December 2026): it goes back to "active", back in the
// lists of projects at work, and its tasks work as before (docs/backend.md, POST /projects/:id/reopen).
import { beforeEach, describe, expect, it } from "vitest";
import { canReopenProject } from "@/features/projects/rules";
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

// The demo people: 1 CEO, 2 PM, 3 monitor, 6 employee (in project 4). Project 4 is completed (run by 2); project 1 is at work.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const project = (id: number) => getDb().projects.find((p) => p.id === id)!;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("opening a completed project again", () => {
  it("who: the monitor, the CEO and whoever runs it; only a completed project", () => {
    const done = { pm_id: 2, state: "done" };
    expect(canReopenProject({ id: 3, role: "monitor" }, done)).toBe(true);
    expect(canReopenProject({ id: 1, role: "ceo" }, done)).toBe(true);
    expect(canReopenProject({ id: 2, role: "pm" }, done)).toBe(true);
    expect(canReopenProject({ id: 5, role: "employee" }, done)).toBe(false);
    expect(canReopenProject({ id: 3, role: "monitor" }, { pm_id: 2, state: "active" })).toBe(false);
  });

  it("the monitor opens it: it is active again, with her reason in its history", async () => {
    expect(project(4).state).toBe("done");
    as(3);
    await api.reopenProject(4, "  طلب العميل تعديلات إضافية ");
    expect(project(4).state).toBe("active");
    expect(getDb().project_events.at(-1)).toMatchObject({ project_id: 4, actor_id: 3, kind: "state", from: "done", to: "active", note: "طلب العميل تعديلات إضافية" });
    // Back in the lists of projects at work.
    expect((await api.projects()).find((p) => p.id === 4)?.state).toBe("active");
  });

  it("a project at work can't be opened again (409); an employee can't (403); a long reason (422)", async () => {
    as(3);
    expect((await fails(api.reopenProject(1)))?.status).toBe(409);
    expect(Object.keys((await fails(api.reopenProject(4, "x".repeat(301))))?.errors ?? {})).toEqual(["note"]);
    as(6); // an employee in project 4
    expect((await fails(api.reopenProject(4)))?.status).toBe(403);
    expect(project(4).state).toBe("done");
  });
});
