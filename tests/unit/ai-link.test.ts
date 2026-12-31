// The AI link (TSK-1546): who may use and manage it, what a key may be, and what the demo server keeps and refuses.
import { beforeEach, describe, expect, it } from "vitest";
import { canManageAi, commandFor, fileFor, KEYS_MAX, keyProblems, mayUseAi, notThereYet, SCOPES, stateOf } from "@/features/integrations/rules";
import { ApiError } from "@/shared/api/errors";
import { NAV, navFor } from "@/shared/lib/access";

// The demo backend reads the session from localStorage: a small in-memory one for Node.
const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { aiLinkMock } = await import("@/features/integrations/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

const as = (id: number) => store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user: getDb().users.find((u) => u.id === id) }));
const input = { name: "Claude Code", scopes: ["tasks:read" as const], expires_in_days: 90 };

describe("the rules", () => {
  it("is managed by the CEO and whoever has the system admin's rights", () => {
    expect(canManageAi({ role: "ceo" })).toBe(true);
    expect(canManageAi({ role: "admin" })).toBe(true);
    expect(canManageAi({ role: "monitor" })).toBe(true);
    expect(canManageAi({ role: "employee" })).toBe(false);
    expect(canManageAi({ role: "employee", admin_rights: true })).toBe(true);
  });

  it("works only while it is on, and for the jobs chosen", () => {
    expect(mayUseAi({ enabled: true, roles: ["lead"] }, { role: "lead" })).toBe(true);
    expect(mayUseAi({ enabled: true, roles: ["lead"] }, { role: "employee" })).toBe(false);
    expect(mayUseAi({ enabled: false, roles: ["lead"] }, { role: "lead" })).toBe(false);
  });

  it("knows when a key ends", () => {
    const now = Date.parse("2026-12-31T09:00:00Z");
    expect(stateOf({}, now)).toBe("works");
    expect(stateOf({ expires_at: "2027-02-01T09:00:00Z" }, now)).toBe("works");
    expect(stateOf({ expires_at: "2027-01-03T09:00:00Z" }, now)).toBe("ends-soon");
    expect(stateOf({ expires_at: "2026-12-31T08:59:00Z" }, now)).toBe("ended");
  });

  it("asks for a name and at least one permission", () => {
    expect(keyProblems(input)).toEqual({});
    expect(Object.keys(keyProblems({ ...input, name: "  ", scopes: [] }))).toEqual(["name", "scopes"]);
    expect(Object.keys(keyProblems({ ...input, name: "x".repeat(41) }))).toEqual(["name"]);
  });

  it("writes what is pasted into an assistant", () => {
    expect(commandFor("https://api.example.com/mcp", "fup_1")).toBe('claude mcp add --transport http followup https://api.example.com/mcp --header "Authorization: Bearer fup_1"');
    expect(JSON.parse(fileFor("https://api.example.com/mcp", "fup_1"))).toEqual({ mcpServers: { followup: { type: "http", url: "https://api.example.com/mcp", headers: { Authorization: "Bearer fup_1" } } } });
  });

  it("tells a server that has no such call yet from one that failed", () => {
    expect(notThereYet(new ApiError(404, "no"))).toBe(true);
    expect(notThereYet(new ApiError(500, "no"))).toBe(false);
    expect(notThereYet(new Error("no"))).toBe(false);
  });

  it("is in the menu of everyone who changes things, not of the view-only employee", () => {
    const has = (role: Parameters<typeof navFor>[0]) => navFor(role).some((n) => n.key === "integrations");
    expect((["ceo", "pm", "monitor", "lead", "employee", "admin"] as const).every(has)).toBe(true);
    expect(has("viewer")).toBe(false);
    expect(NAV.find((n) => n.key === "integrations")?.inAccountMenu).toBe(true);
  });
});

describe("the demo server", () => {
  beforeEach(() => setDbForTests(seed()));

  it("shows the secret once, and keeps only its end", async () => {
    as(5);
    const { key, secret } = await aiLinkMock.create({ ...input, name: "  Claude Code " });
    expect(secret).toMatch(/^fup_[0-9a-f]{40}$/);
    expect(key).toMatchObject({ user_id: 5, name: "Claude Code", hint: secret.slice(-4), scopes: ["tasks:read"] });
    expect(Math.round((Date.parse(key.expires_at!) - Date.now()) / 86_400_000)).toBe(90);
    expect(JSON.stringify(getDb())).not.toContain(secret);
    expect((await aiLinkMock.mine())[0].id).toBe(key.id);
    expect(getDb().audit.at(-1)).toMatchObject({ actor_id: 5, action: "ai_key_created", target: { type: "ai_key", id: key.id } });
  });

  it("makes a key that never ends, and refuses a length that isn't offered", async () => {
    as(5);
    expect((await aiLinkMock.create({ ...input, expires_in_days: null })).key.expires_at).toBeUndefined();
    await expect(aiLinkMock.create({ ...input, expires_in_days: 5000 })).rejects.toMatchObject({ status: 422 });
    await expect(aiLinkMock.create({ ...input, scopes: [] })).rejects.toMatchObject({ status: 422, errors: { scopes: expect.any(String) } });
  });

  it("shows everyone their own keys, and everyone's only to who manages the link", async () => {
    as(5);
    expect((await aiLinkMock.mine()).every((k) => k.user_id === 5)).toBe(true);
    await expect(aiLinkMock.all()).rejects.toMatchObject({ status: 403 });
    as(8);
    expect(new Set((await aiLinkMock.all()).map((k) => k.user_id)).size).toBeGreaterThan(1);
  });

  it("lets a person revoke their own key only, and a manager anyone's", async () => {
    const sara = getDb().ai_keys.find((k) => k.user_id === 5)!.id;
    as(6);
    await expect(aiLinkMock.revoke(sara)).rejects.toMatchObject({ status: 404 });
    as(3);
    await aiLinkMock.revoke(sara);
    expect(getDb().ai_keys.some((k) => k.id === sara)).toBe(false);
    expect(getDb().audit.at(-1)).toMatchObject({ actor_id: 3, action: "ai_key_revoked", changes: [{ field: "owner" }] });
  });

  it("makes no keys while the link is off, or off for the job", async () => {
    as(5);
    await expect(aiLinkMock.saveSettings({ enabled: false })).rejects.toMatchObject({ status: 403 });
    as(1);
    expect(await aiLinkMock.saveSettings({ roles: ["lead", "ceo"] })).toMatchObject({ enabled: true, roles: ["ceo", "lead"] });
    as(5);
    await expect(aiLinkMock.create(input)).rejects.toMatchObject({ status: 403 });
    as(4);
    await expect(aiLinkMock.create(input)).resolves.toBeTruthy();
    as(1);
    await aiLinkMock.saveSettings({ enabled: false });
    as(4);
    await expect(aiLinkMock.create(input)).rejects.toMatchObject({ status: 403 });
  });

  it(`stops at ${KEYS_MAX} working keys`, async () => {
    as(6);
    for (let i = 0; i < KEYS_MAX; i++) await aiLinkMock.create({ ...input, scopes: SCOPES.map((s) => s.key) });
    await expect(aiLinkMock.create(input)).rejects.toMatchObject({ status: 409 });
  });
});
