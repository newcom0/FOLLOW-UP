// The monitor changes a project's name whenever she wants (the client, 7 December 2026), and only its name: the rest
// of its setup stays with whoever runs it and the CEO (docs/backend.md section 6).
import { beforeEach, describe, expect, it } from "vitest";
import { canRenameProject } from "@/features/projects/rules";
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

// The demo people: 1 CEO, 2 PM (runs project 1), 3 monitor, 4 team leader, 5 employee, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const project1 = () => getDb().projects.find((p) => p.id === 1)!;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("renaming a project", () => {
  it("who: its manager, the CEO and the monitor, on any project; not an employee or the admin", () => {
    const p = { pm_id: 2 };
    expect(canRenameProject({ id: 3, role: "monitor" }, p)).toBe(true);
    expect(canRenameProject({ id: 2, role: "pm" }, p)).toBe(true);
    expect(canRenameProject({ id: 1, role: "ceo" }, p)).toBe(true);
    expect(canRenameProject({ id: 5, role: "employee" }, p)).toBe(false);
    expect(canRenameProject({ id: 8, role: "admin" }, p)).toBe(false);
    expect(canRenameProject({ id: 9, role: "pm" }, p)).toBe(false); // another project's manager
  });

  it("the monitor renames it: the rest stays, the project's history names her", async () => {
    as(3);
    const before = { ...project1() };
    await api.updateProject(1, { name: "  بوابة الحجز ", name_en: "Booking portal" });
    expect(project1()).toMatchObject({ name: "بوابة الحجز", name_en: "Booking portal", pm_id: before.pm_id, description: before.description, member_ids: before.member_ids });
    expect(getDb().project_events.at(-1)).toMatchObject({ project_id: 1, actor_id: 3, kind: "details", to: "name,name_en" });
  });

  it("the same checks as the settings: an empty name or one too long (422)", async () => {
    as(3);
    expect(Object.keys((await fails(api.updateProject(1, { name: " " })))?.errors ?? {})).toEqual(["name"]);
    expect(Object.keys((await fails(api.updateProject(1, { name: "x".repeat(121) })))?.errors ?? {})).toEqual(["name"]);
  });

  it("the monitor can't change anything else (403); an employee can't rename (403)", async () => {
    as(3);
    expect((await fails(api.updateProject(1, { name: "x", description: "y" })))?.status).toBe(403);
    expect((await fails(api.updateProject(1, { member_ids: [2], state: "paused" })))?.status).toBe(403);
    as(5);
    expect((await fails(api.updateProject(1, { name: "x" })))?.status).toBe(403);
    expect(project1().name).not.toBe("x");
  });
});
