// Deleting accounts (the monitor, 15 December 2026: "able to delete users"), on the demo backend: only a stopped account,
// by whoever may stop it; it leaves the lists, can't sign in or come back, and its email is free again.
import { beforeEach, describe, expect, it } from "vitest";
import { canDeleteUser } from "@/features/admin/rules";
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

const { adminMock: api } = await import("@/features/admin/mock");
const { authMock } = await import("@/features/auth/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed, DEMO_PASSWORD } = await import("@/mock/seed");

// 1 CEO, 3 monitor, 5 employee, 7 Zainab (employee), 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("deleting accounts", () => {
  it("the rule: a stopped account, by whoever may stop it, never yourself", () => {
    const monitor = { id: 3, role: "monitor" as const };
    expect(canDeleteUser(monitor, { id: 7, role: "employee", active: false })).toBe(true);
    expect(canDeleteUser(monitor, { id: 7, role: "employee", active: true })).toBe(false); // stop first
    expect(canDeleteUser(monitor, { id: 8, role: "admin", active: false })).toBe(true); // the admin's rights (21 December 2026)
    expect(canDeleteUser(monitor, { id: 1, role: "ceo", active: false })).toBe(false); // never the CEO
    expect(canDeleteUser({ id: 8, role: "admin" }, { id: 8, role: "admin", active: false })).toBe(false);
    expect(canDeleteUser({ id: 5, role: "employee" }, { id: 7, role: "employee", active: false })).toBe(false);
  });

  it("the monitor stops Zainab, then deletes her: she leaves the list, the log has it, she can't sign in or come back", async () => {
    as(3);
    expect((await fails(api.deleteUser(7)))?.status).toBe(422); // still active
    await api.updateUser(7, { active: false });
    await api.deleteUser(7);
    expect(getDb().audit.at(-1)).toMatchObject({ actor_id: 3, action: "user_deleted", target: { type: "user", id: 7 } });
    expect((await api.users()).map((u) => u.id)).not.toContain(7);
    expect(getDb().users.find((u) => u.id === 7)?.name).toBe("زينب فاضل"); // the name stays on her old work
    expect((await fails(api.updateUser(7, { active: true })))?.status).toBe(404);
    expect((await fails(api.deleteUser(7)))?.status).toBe(404);
    store.clear();
    expect(await fails(authMock.login("zainab@demo.test", DEMO_PASSWORD))).toBeTruthy();
  });

  it("her email is free for a new account, who signs in with it", async () => {
    as(8);
    await api.updateUser(7, { active: false });
    await api.deleteUser(7);
    const again = await api.createUser({ name: "زينب فاضل", email: "zainab@demo.test", role: "employee", title: "مختبِرة", password: "Start-Pass-1" });
    expect(again.id).not.toBe(7);
    store.clear();
    expect((await authMock.login("zainab@demo.test", "Start-Pass-1")).user.id).toBe(again.id);
  });

  it("an employee can't delete anyone (403)", async () => {
    as(8);
    await api.updateUser(7, { active: false });
    as(5);
    expect((await fails(api.deleteUser(7)))?.status).toBe(403);
  });
});
