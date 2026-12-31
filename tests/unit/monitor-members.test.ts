// The monitor changes who works on a project she doesn't run (Yasser, 31 December 2026), and nothing else with it: the
// rest of its setup stays with whoever runs it and the CEO (docs/backend.md section 6).
import { beforeEach, describe, expect, it } from "vitest";
import { canChangeMembers } from "@/features/projects/rules";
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

// The demo people: 1 CEO, 2 PM (runs project 1), 3 monitor, 5 employee, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const project1 = () => getDb().projects.find((p) => p.id === 1)!;
/** Someone who could work on it and doesn't yet. */
const outsider = () => getDb().users.find((u) => u.active && !u.deleted_at && ["employee", "lead"].includes(u.role) && !project1().member_ids.includes(u.id))!;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("who works on a project", () => {
  it("is changed by its manager, the CEO and the monitor, on any project; not by an employee, the admin or another manager", () => {
    const p = { pm_id: 2 };
    expect(canChangeMembers({ id: 3, role: "monitor" }, p)).toBe(true);
    expect(canChangeMembers({ id: 2, role: "pm" }, p)).toBe(true);
    expect(canChangeMembers({ id: 1, role: "ceo" }, p)).toBe(true);
    for (const [id, role] of [[5, "employee"], [4, "lead"], [8, "admin"], [9, "pm"], [9, "viewer"]] as const) expect(canChangeMembers({ id, role }, p)).toBe(false);
  });

  it("the monitor adds someone: they are told, its history names her, and its manager stays", async () => {
    if (!outsider()) project1().member_ids = [2, 4];
    const who = outsider(), pm = project1().pm_id;
    as(3);
    await api.updateProject(1, { member_ids: [...project1().member_ids, who.id] });
    expect(project1().member_ids).toEqual(expect.arrayContaining([pm, who.id]));
    expect(project1().pm_id).toBe(pm);
    expect(getDb().project_events.at(-1)).toMatchObject({ project_id: 1, actor_id: 3, kind: "member_added", to: String(who.id) });
    expect(getDb().notifications.some((n) => n.user_id === who.id && n.kind === "project_added" && n.project_id === 1)).toBe(true);
  });

  it("someone with open tasks there can't be taken out by her either (409), and its manager is put back in", async () => {
    as(3);
    expect((await fails(api.updateProject(1, { member_ids: [2] })))?.status).toBe(409);
    await api.updateProject(1, { member_ids: project1().member_ids.filter((id) => id !== 2) });
    expect(project1().member_ids).toContain(2);
  });

  it("only the people: with anything else beside them it is refused (403); an employee changes nobody", async () => {
    const all = [...project1().member_ids];
    as(3);
    expect((await fails(api.updateProject(1, { member_ids: all, description: "y" })))?.status).toBe(403);
    expect((await fails(api.updateProject(1, { member_ids: all, end: "2027-12-01" })))?.status).toBe(403);
    as(5);
    expect((await fails(api.updateProject(1, { member_ids: all })))?.status).toBe(403);
  });
});
