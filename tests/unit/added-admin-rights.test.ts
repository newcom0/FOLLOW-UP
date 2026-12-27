// The system admin's rights added to someone's own job (Yasser, 27 December 2026: "add on them system admin, not make
// them; whatever they had, add on it the system admin permissions"): nothing of the job is lost, everything the system
// admin has is added, and only whoever may change accounts gives it.
import { beforeEach, describe, expect, it } from "vitest";
import { canAddUsers, canAdminister, canChangeAccount, canManageSessions, canManageTeams, canSeeAudit, canStopUser, rolesToGive } from "@/features/admin/rules";
import { canEditRoles } from "@/features/advanced/rules";
import { canManageAnnouncement, canPostAnnouncements } from "@/features/announcements/rules";
import { mayJoinGroup } from "@/features/chat/rules";
import { canRemovePicture } from "@/features/profile/rules";
import { canAddTasks, canManageTasks } from "@/features/tasks/rules";
import { ApiError } from "@/shared/api/errors";
import type { Role, User } from "@/shared/api/types";
import { canSeeBirthDate, canSeeProject, canSeeTeam, canTakePart, menuOf, NAV, navFor, takesWork } from "@/shared/lib/access";
import { ALL_FEATURES_ON, hiddenNavKeys, readOnlyPage, type CustomRole } from "@/shared/lib/site";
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

const { adminMock: api } = await import("@/features/admin/mock");
const { advancedMock } = await import("@/features/advanced/mock");
const { announcementsMock } = await import("@/features/announcements/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const person = (role: Role, admin_rights?: boolean): User => ({ id: 50, name: "P", email: "p@x.test", role, title: "", team_id: 1, active: true, admin_rights });
const keys = (u: User) => menuOf(u).map((n) => n.key);
/** A project the person is in, and one they aren't. */
const mine = { id: 1, pm_id: 2, member_ids: [2, 50], statuses: DEFAULT_STATUSES };
const other = { id: 2, pm_id: 2, member_ids: [2], statuses: DEFAULT_STATUSES };

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("what is added", () => {
  for (const role of ["pm", "lead", "employee"] as const) {
    it(`a ${role} keeps every page and gets every page of the system admin`, () => {
      expect(keys(person(role))).toEqual(navFor(role).map((n) => n.key));
      const all = new Set([...navFor(role), ...navFor("admin")]);
      expect(keys(person(role, true))).toEqual(NAV.filter((n) => all.has(n)).map((n) => n.key));
      expect(keys(person(role, true))).toEqual(expect.arrayContaining(["projects", "chat", "my-tasks", "admin", "audit", "permissions"]));
    });
  }

  it("every power of the system admin, and all the powers of the job stay", () => {
    const plain = person("lead");
    const both = person("lead", true);
    const admin = person("admin");
    const ceo = { id: 1, role: "ceo" as const };
    for (const rule of [canAdminister, canAddUsers, canManageTeams, canSeeAudit, canManageSessions, canEditRoles, canPostAnnouncements]) {
      expect(rule(admin)).toBe(true);
      expect(rule(both)).toBe(true);
      expect(rule(plain)).toBe(false);
    }
    expect(rolesToGive(both)).toEqual(rolesToGive(admin));
    expect(canChangeAccount(both, ceo)).toBe(canChangeAccount(admin, ceo));
    expect(canStopUser(both, { id: 7, role: "employee" })).toBe(true);
    expect(canManageAnnouncement(both, { author_id: 9 })).toBe(true);
    expect(canRemovePicture(both, { id: 9 })).toBe(true);
    expect(canSeeBirthDate(both, { id: 9 })).toBe(true);
    expect(canSeeTeam(both, { id: 99 })).toBe(true);
    expect(canSeeProject(both, other)).toBe(true);
    // A real system admin loses these; someone with the rights added doesn't.
    expect([takesWork(both), canTakePart(both, mine), canAddTasks(both, mine), canManageTasks(both, mine), mayJoinGroup(both)]).toEqual([true, true, true, true, true]);
    expect([takesWork(admin), canTakePart(admin, mine), canAddTasks(admin, mine), mayJoinGroup(admin)]).toEqual([false, false, false, false]);
    // Seeing a project is not working in it.
    expect([canTakePart(both, other), canManageTasks(both, other)]).toEqual([false, false]);
  });

  it("nothing for the view-only employee, and nothing changes for the CEO, the monitor and the system admin", () => {
    expect(canAdminister(person("viewer", true))).toBe(false);
    for (const role of ["viewer", "ceo", "monitor", "admin"] as const) expect(keys(person(role, true))).toEqual(navFor(role).map((n) => n.key));
    expect(rolesToGive(person("monitor", true))).not.toContain("ceo");
  });

  it("a custom role can't take the added pages away, or make them read only", () => {
    const role: CustomRole = { key: "r1", name: "دور", name_en: "Role", color: "todo", base: "lead", actions: [], pages: ["projects", "announcements"], read_pages: ["projects", "announcements"] };
    const live = { features: ALL_FEATURES_ON, roles: [role] };
    const hidden = (u: User) => hiddenNavKeys(live, { ...u, custom_role: "r1" });
    expect(hidden(person("lead", true))).toEqual(expect.arrayContaining(["chat", "my-tasks"]));
    for (const key of ["admin", "audit", "permissions", "announcements", "projects"]) expect(hidden(person("lead", true))).not.toContain(key);
    expect(readOnlyPage(live, { ...person("lead"), custom_role: "r1" }, "/announcements")).toBe("announcements");
    expect(readOnlyPage(live, { ...person("lead", true), custom_role: "r1" }, "/announcements")).toBeNull();
    expect(readOnlyPage(live, { ...person("lead", true), custom_role: "r1" }, "/projects/1")).toBe("projects");
  });
});

describe("the demo backend", () => {
  it("the system admin adds the rights: the person administers and keeps their job; taken back, it is refused again", async () => {
    as(8);
    expect((await api.users()).every((u) => typeof u.admin_rights === "boolean")).toBe(true);
    const changed = await api.updateUser(5, { admin_rights: true });
    expect([changed.role, changed.admin_rights]).toEqual(["employee", true]);
    expect(getDb().audit.at(-1)?.changes).toContainEqual({ field: "admin_rights", to: "yes" });
    as(5);
    expect(await api.settings()).toBeDefined();
    expect((await api.audit({})).length).toBeGreaterThan(0);
    expect(Array.isArray(await api.sessions())).toBe(true);
    expect(await advancedMock.roles()).toBeDefined();
    expect((await advancedMock.live()).me).toMatchObject({ role: "employee", admin_rights: true });
    expect((await announcementsMock.create({ title: "صيانة", body: "", important: false })).author_id).toBe(5);
    as(8);
    await api.updateUser(5, { admin_rights: false });
    as(5);
    expect((await fails(api.settings()))?.status).toBe(403);
  });

  it("nobody gives the rights to themselves, takes their own away, or gives them without having them", async () => {
    as(5);
    expect((await fails(api.updateUser(5, { admin_rights: true })))?.status).toBe(403);
    expect((await fails(api.updateUser(6, { admin_rights: true })))?.status).toBe(403);
    as(8);
    await api.updateUser(5, { admin_rights: true });
    as(5);
    expect((await fails(api.updateUser(5, { admin_rights: false })))?.status).toBe(409);
  });
});
