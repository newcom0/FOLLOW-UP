// The monitor has the system admin's rights (Yasser, 21 December 2026: "make the monitor see and do what the system
// admin sees and does"): the administration pages and the audit log, every account change and every job but the
// CEO's; the CEO's own account stays the CEO's and the admin's.
import { beforeEach, describe, expect, it } from "vitest";
import { canAdminister, canChangeAccount, canManageSessions, canSeeAudit, rolesToGive } from "@/features/admin/rules";
import { ApiError } from "@/shared/api/errors";
import { hasAdminRights, inAccountMenu, navFor } from "@/shared/lib/access";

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
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const monitor = { id: 3, role: "monitor" as const };

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("the rules", () => {
  it("the monitor administers like the system admin; other jobs don't", () => {
    for (const rule of [canAdminister, canSeeAudit, canManageSessions, hasAdminRights]) expect(rule(monitor)).toBe(true);
    for (const role of ["pm", "lead", "employee"] as const) expect(canAdminister({ role })).toBe(false);
  });

  it("every job but the CEO's; every account but the CEO's", () => {
    expect(rolesToGive(monitor)).toEqual(["pm", "monitor", "lead", "employee", "viewer", "admin"]);
    expect(rolesToGive({ role: "admin" })).toContain("ceo");
    expect(canChangeAccount(monitor, { role: "admin" })).toBe(true);
    expect(canChangeAccount(monitor, { role: "ceo" })).toBe(false);
    expect(canChangeAccount({ role: "admin" }, { role: "ceo" })).toBe(true);
  });

  it("her menu: the administration and the audit log from the account menu; the admin's own rail is unchanged", () => {
    const mine = navFor("monitor");
    for (const key of ["admin", "audit"]) {
      const item = mine.find((n) => n.key === key)!;
      expect(item).toBeDefined();
      expect(inAccountMenu(item, "monitor")).toBe(true);
      expect(inAccountMenu(item, "admin")).toBe(false);
    }
  });
});

describe("the demo backend", () => {
  it("the monitor reads the settings, the health, the audit log and the sessions", async () => {
    as(3);
    expect(await api.settings()).toBeDefined();
    expect(await api.health()).toBeDefined();
    expect((await api.audit({})).length).toBeGreaterThan(0);
    expect(Array.isArray(await api.sessions())).toBe(true);
    as(5);
    expect((await fails(api.settings()))?.status).toBe(403);
  });

  it("she makes someone a system admin, changes a name, never makes a CEO, never touches the CEO's account", async () => {
    as(3);
    expect((await api.updateUser(6, { role: "admin" })).role).toBe("admin");
    expect((await api.updateUser(7, { name: "زينب فاضل علي" })).name).toBe("زينب فاضل علي");
    expect((await fails(api.updateUser(5, { role: "ceo" })))?.errors).toHaveProperty("role");
    expect((await fails(api.updateUser(1, { name: "x" })))?.status).toBe(403);
    expect(getDb().users.find((u) => u.id === 1)?.name).not.toBe("x");
  });
});
