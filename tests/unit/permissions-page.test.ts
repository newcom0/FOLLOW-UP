// The permissions page (TSK-1181, 21 December 2026): the CEO, the system admin and the monitor edit the roles (pages
// hidden, read only, or read and write; actions; people), without touching the other settings; a page a role may only
// read refuses changes made from it; and what changed is known line by line (the «not saved yet» marks, BUG-2).
import { beforeEach, describe, expect, it } from "vitest";
import { baseChanges, canEditRoles, changedRules, checkRoles, DEFAULT_RULES, newRole, pageAccess, roleChanges, rolesDiff, withPageAccess } from "@/features/advanced/rules";
import type { CustomRole } from "@/features/advanced/types";
import { ApiError } from "@/shared/api/errors";
import { isOwnBookkeeping, readOnlyPage } from "@/shared/lib/site";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { advancedMock: api } = await import("@/features/advanced/mock");
const { adminMock } = await import("@/features/admin/mock");
const { bugsMock } = await import("@/features/bugs/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 monitor, 4 team leader, 5–7 employees, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

/** «زائر»: a role that starts like the view-only employee. */
const visitor = (): CustomRole => newRole("viewer", DEFAULT_RULES, { key: "role-visit", name: "زائر", name_en: "Visitor" });
/** «مدقق»: an employee who reads the bugs but changes nothing there. */
const auditor = (): CustomRole => withPageAccess(newRole("employee", DEFAULT_RULES, { key: "role-audit", name: "مدقق", name_en: "Auditor" }), "bugs", "read");

/** The page the demo is on (the read-only page guard reads the address). */
const at = (pathname: string) => {
  (globalThis as { window?: unknown }).window = { location: { pathname } };
};

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
  delete (globalThis as { window?: unknown }).window;
});

describe("who edits the roles", () => {
  it("the CEO, the system admin and the monitor; no one else", () => {
    expect(["ceo", "admin", "monitor"].every((role) => canEditRoles({ role } as never))).toBe(true);
    expect(["pm", "lead", "employee"].some((role) => canEditRoles({ role } as never))).toBe(false);
  });
});

describe("a role that starts like the view-only employee", () => {
  it("takes his pages, none of the actions, and is accepted", () => {
    const r = visitor();
    expect(r.actions).toEqual([]);
    expect(r.pages).toContain("chat");
    expect(r.pages).toContain("projects");
    expect(checkRoles([r])).toEqual({});
    expect(checkRoles([withPageAccess(r, "reports", "hidden")])).toEqual({});
  });
  it("never does more than he does: an action is refused", () => {
    expect(Object.keys(checkRoles([{ ...visitor(), actions: ["create_project"] }]))).toEqual(["roles.role-visit.actions"]);
  });
  it("writes in the chats only; the other jobs may change every page they see", () => {
    expect(baseChanges("viewer", "chat")).toBe(true);
    expect(baseChanges("viewer", "projects")).toBe(false);
    expect(baseChanges("employee", "projects")).toBe(true);
  });
});

describe("page access", () => {
  it("hidden, read only, read and write; read only stays a part of the pages it sees", () => {
    const r = auditor();
    expect(pageAccess(r, "bugs")).toBe("read");
    expect(pageAccess(r, "chat")).toBe("write");
    const hidden = withPageAccess(r, "bugs", "hidden");
    expect(pageAccess(hidden, "bugs")).toBe("hidden");
    expect(hidden.read_pages).toBeUndefined();
    expect(withPageAccess(hidden, "bugs", "write").pages).toContain("bugs");
    expect(checkRoles([{ ...r, read_pages: ["admin"] }])).toHaveProperty("roles.role-audit.read_pages");
    expect(checkRoles([r])).toEqual({});
  });

  it("knows each changed line, a new role, and a removed one", () => {
    const saved = auditor();
    const draft = { ...withPageAccess(saved, "chat", "read"), name: "مدقق أول", actions: saved.actions.slice(1) };
    expect(roleChanges(saved, draft)).toEqual(["name", "page:chat", `action:${saved.actions[0]}`]);
    expect(roleChanges(undefined, draft)).toEqual(["new"]);
    expect(rolesDiff([saved], [])).toEqual({ changed: [], removed: ["role-audit"], count: 1 });
    expect(rolesDiff([saved], [saved]).count).toBe(0);
  });

  it("a read-only page is the role's own; never the CEO's", () => {
    const live = { roles: [auditor()] };
    expect(readOnlyPage(live, { role: "employee", custom_role: "role-audit" }, "/projects/3/bugs")).toBe("bugs");
    expect(readOnlyPage(live, { role: "employee", custom_role: "role-audit" }, "/projects/3")).toBeNull();
    expect(readOnlyPage(live, { role: "employee" }, "/bugs")).toBeNull();
    expect(readOnlyPage(live, { role: "ceo", custom_role: "role-audit" }, "/bugs")).toBeNull();
    expect(isOwnBookkeeping("/notifications/4/read")).toBe(true);
    expect(isOwnBookkeeping("/bugs")).toBe(false);
    // Their own folders and priorities (section 33), and not the project itself.
    expect(["/project-folders", "/project-folders/3", "/projects/3/folders", "/me/priority-projects"].map(isOwnBookkeeping)).toEqual([true, true, true, true]);
    expect(isOwnBookkeeping("/projects/3")).toBe(false);
  });
});

describe("the demo backend", () => {
  it("the monitor saves the roles, and only the roles change (a PM is refused)", async () => {
    as(1);
    await api.save(changedRules({ ...DEFAULT_RULES, features: { ...DEFAULT_RULES.features, voice_messages: false } }));
    as(2);
    expect((await fails(api.saveRoles([auditor()])))?.status).toBe(403);
    as(3);
    const out = await api.saveRoles([auditor()]);
    expect(out.roles.map((r) => r.key)).toEqual(["role-audit"]);
    expect(out.roles[0].read_pages).toEqual(["bugs"]);
    expect(out.updated_by?.id).toBe(3);
    as(1);
    expect((await api.get()).rules.features.voice_messages).toBe(false);
  });

  it("the admin saves them too, with the same checks", async () => {
    as(8);
    expect((await fails(api.saveRoles([{ ...auditor(), name: "" }])))?.status).toBe(422);
    expect((await api.roles()).roles).toEqual([]);
  });

  it("the monitor puts people in a role and takes them out; with the system admin's rights (21 December 2026) also from another job, never on the CEO", async () => {
    as(3);
    await api.saveRoles([auditor()]);
    expect(await adminMock.updateUser(5, { custom_role: "role-audit" })).toMatchObject({ role: "employee", custom_role: "role-audit" });
    expect((await adminMock.updateUser(5, { custom_role: null })).custom_role).toBeUndefined();
    // A role of another job changes the job too, as when the system admin does it.
    expect(await adminMock.updateUser(4, { custom_role: "role-audit" })).toMatchObject({ role: "employee", custom_role: "role-audit" });
    expect((await fails(adminMock.updateUser(1, { custom_role: "role-audit" })))?.status).toBe(403);
    expect(getDb().users.find((u) => u.id === 1)?.role).toBe("ceo");
  });

  it("a change made on a page the role only reads is refused, and nothing of it stays", async () => {
    as(3);
    await api.saveRoles([auditor()]);
    await adminMock.updateUser(7, { custom_role: "role-audit" });
    const bug = { title: "زر لا يعمل", description: "", severity: "low" as const, priority: "low" as const };
    const before = getDb().bugs.length;
    as(7);
    at("/projects/1/bugs");
    const e = await fails(bugsMock.report(1, bug));
    expect(e).toMatchObject({ status: 403, code: "READ_ONLY_PAGE" });
    expect(getDb().bugs.length).toBe(before);
    at("/projects/1"); // the same change from a page it may change
    expect((await bugsMock.report(1, bug)).code).toMatch(/^BUG-/);
  });
});
