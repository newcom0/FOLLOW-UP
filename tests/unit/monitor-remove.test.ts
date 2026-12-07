// The monitor removes people from the platform (stops their accounts) and brings them back (the client, 7 December
// 2026): every job she can give, never the CEO, the system admin or herself, and only the "active" switch.
import { beforeEach, describe, expect, it } from "vitest";
import { canStopUser } from "@/features/admin/rules";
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

// The demo people: 1 CEO, 2 PM (projects 1–3), 3 monitor, 4 team leader, 5 employee, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("canStopUser", () => {
  const monitor = { id: 3, role: "monitor" as const };
  it("the monitor: every job she can give, not the CEO, not the admin, not herself", () => {
    expect(canStopUser(monitor, { id: 5, role: "employee" })).toBe(true);
    expect(canStopUser(monitor, { id: 4, role: "lead" })).toBe(true);
    expect(canStopUser(monitor, { id: 2, role: "pm" })).toBe(true);
    expect(canStopUser(monitor, { id: 9, role: "monitor" })).toBe(true);
    expect(canStopUser(monitor, { id: 1, role: "ceo" })).toBe(false);
    expect(canStopUser(monitor, { id: 8, role: "admin" })).toBe(false);
    expect(canStopUser(monitor, monitor)).toBe(false);
  });
  it("the admin and the CEO: anyone but themselves; other jobs: nobody", () => {
    expect(canStopUser({ id: 8, role: "admin" }, { id: 1, role: "ceo" })).toBe(true);
    expect(canStopUser({ id: 1, role: "ceo" }, { id: 8, role: "admin" })).toBe(true);
    expect(canStopUser({ id: 8, role: "admin" }, { id: 8, role: "admin" })).toBe(false);
    expect(canStopUser({ id: 2, role: "pm" }, { id: 5, role: "employee" })).toBe(false);
    expect(canStopUser({ id: 4, role: "lead" }, { id: 5, role: "employee" })).toBe(false);
  });
});

describe("the monitor removes and brings back", () => {
  it("stops an employee: signed out, can't sign in, the audit log names the monitor; then brings her back", async () => {
    as(3);
    await api.updateUser(5, { active: false });
    expect(getDb().users.find((u) => u.id === 5)?.active).toBe(false);
    expect(getDb().audit.at(-1)).toMatchObject({ action: "user_stopped", actor_id: 3, target: { id: 5 } });
    expect((await fails(authMock.login("employee@demo.test", DEMO_PASSWORD)))?.status).toBe(403);
    as(3);
    await api.updateUser(5, { active: true });
    expect(getDb().audit.at(-1)).toMatchObject({ action: "user_restarted", actor_id: 3 });
    expect((await authMock.login("employee@demo.test", DEMO_PASSWORD)).user.id).toBe(5);
  });

  it("can't touch the CEO or the system admin (403), nor stop herself (409)", async () => {
    as(3);
    expect((await fails(api.updateUser(1, { active: false })))?.status).toBe(403);
    expect((await fails(api.updateUser(8, { active: false })))?.status).toBe(403);
    expect((await fails(api.updateUser(3, { active: false })))?.status).toBe(409);
    expect(getDb().users.filter((u) => [1, 3, 8].includes(u.id)).every((u) => u.active)).toBe(true);
  });

  it("only the on/off switch: changing anything else stays the admin's (403)", async () => {
    as(3);
    expect((await fails(api.updateUser(5, { title: "x" })))?.status).toBe(403);
    expect((await fails(api.updateUser(5, { active: false, role: "lead" })))?.status).toBe(403);
    expect((await fails(api.updateUser(5, { unlock: true })))?.status).toBe(403);
    expect(getDb().users.find((u) => u.id === 5)).toMatchObject({ active: true, role: "employee", title: "مطورة واجهات" });
  });

  it("the same guards as the admin's: a PM who runs unfinished projects stays (409)", async () => {
    as(3);
    expect((await fails(api.updateUser(2, { active: false })))?.status).toBe(409);
  });

  it("other jobs still can't stop anyone (403)", async () => {
    as(4);
    expect((await fails(api.updateUser(5, { active: false })))?.status).toBe(403);
    as(5);
    expect((await fails(api.updateUser(6, { active: false })))?.status).toBe(403);
  });
});
