// The monitor changes the leader (المسؤول) of a project she created, whenever she wants (the client, 8 December 2026).
// Projects she didn't create stay as before: only the CEO changes their leader (docs/backend.md section 6).
import { beforeEach, describe, expect, it } from "vitest";
import { canChangeLeader } from "@/features/projects/rules";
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

// The demo people: 1 CEO, 2 PM, 3 monitor, 4 team leader, 5 employee. Project 3 was created by the monitor; project 1
// by the CEO. Both are run by 2.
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

describe("the monitor changes the leader of a project she created", () => {
  it("who: the CEO on any project; the monitor on hers only", () => {
    expect(canChangeLeader({ id: 3, role: "monitor" }, { created_by: 3 })).toBe(true);
    expect(canChangeLeader({ id: 3, role: "monitor" }, { created_by: 1 })).toBe(false);
    expect(canChangeLeader({ id: 3, role: "monitor" }, {})).toBe(false); // an older project with no creator
    expect(canChangeLeader({ id: 1, role: "ceo" }, { created_by: 3 })).toBe(true);
    expect(canChangeLeader({ id: 2, role: "pm" }, { created_by: 2 })).toBe(false);
  });

  it("a new project remembers who created it", async () => {
    as(3);
    const made = await api.createProject({ name: "مشروع جديد", description: "", pm_id: 4, member_ids: [], start: "2026-12-01", end: "2027-01-01", priority: "medium", uses_sprints: false });
    expect(made.created_by).toBe(3);
  });

  it("she gives it to a team leader, then to the CEO; the old leader stays a member and the history has the reason", async () => {
    as(3);
    await api.updateProject(3, { pm_id: 4, note: "  قائد الفريق أقرب إلى العمل " });
    expect(project(3).pm_id).toBe(4);
    expect(project(3).member_ids).toEqual(expect.arrayContaining([2, 4]));
    expect(getDb().project_events.at(-1)).toMatchObject({ project_id: 3, actor_id: 3, kind: "pm", from: "2", to: "4", note: "قائد الفريق أقرب إلى العمل" });
    await api.updateProject(3, { pm_id: 1 });
    expect(project(3).pm_id).toBe(1);
  });

  it("refuses an employee as leader (422), a project she didn't create (403), and other fields with it (403)", async () => {
    as(3);
    expect(Object.keys((await fails(api.updateProject(3, { pm_id: 5 })))?.errors ?? {})).toEqual(["pm_id"]);
    expect((await fails(api.updateProject(1, { pm_id: 4 })))?.status).toBe(403);
    expect((await fails(api.updateProject(3, { pm_id: 4, description: "x" })))?.status).toBe(403);
    expect(project(1).pm_id).toBe(2);
    expect(project(3).pm_id).toBe(2);
  });
});
