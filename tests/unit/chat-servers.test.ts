// Servers and channels in the chat (like Discord): the rules and the demo backend.
import { beforeEach, describe, expect, it } from "vitest";
import { canCreateServer, canManageServer, channelName, parseKey, serverInitials, serverOf, sameRun } from "@/features/chat/rules";
import { ApiError } from "@/shared/api/errors";
import type { User } from "@/shared/api/types";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { chatMock: api } = await import("@/features/chat/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin.
// Server 1 "استوديو منصة الحجز": owner 2, members 2, 4, 5, 6, 7. Channel 4 is private (only 4, with the owner).
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const person = (role: User["role"], id = 50) => ({ id, role }) as User;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("server rules", () => {
  it("team leaders and above, and the monitoring officer, make servers; employees and the admin don't", () => {
    expect(["lead", "pm", "monitor", "ceo"].map((r) => canCreateServer(person(r as User["role"])))).toEqual([true, true, true, true]);
    expect(canCreateServer(person("employee"))).toBe(false);
    expect(canCreateServer(person("admin"))).toBe(false);
  });

  it("only the owner (and the CEO) manages a server", () => {
    const server = { owner_id: 4 };
    expect(canManageServer(person("lead", 4), server)).toBe(true);
    expect(canManageServer(person("pm", 2), server)).toBe(false);
    expect(canManageServer(person("ceo", 1), server)).toBe(true);
  });

  it("writes a channel's name the channel way", () => {
    expect(channelName("  Launch Plan  ")).toBe("launch-plan");
    expect(channelName("خطة الإطلاق")).toBe("خطة-الإطلاق");
    expect(channelName("a!!b??c")).toBe("abc");
    expect(channelName("--hi--")).toBe("hi");
    expect(channelName("!!!")).toBe("");
    expect(channelName("x".repeat(150))).toHaveLength(100);
  });

  it("makes initials, skipping ال and keeping Arabic letters apart", () => {
    expect(serverInitials("Booking Studio")).toBe("BS");
    expect(serverInitials("استوديو منصة الحجز")).toBe("ا م ح");
    expect(serverInitials("one two three four")).toBe("ott");
  });

  it("finds the server of a channel or a server page", () => {
    const servers = [
      { id: 1, channels: [{ key: "c-1" }, { key: "c-2" }] },
      { id: 2, channels: [{ key: "c-5" }] },
    ];
    expect(serverOf(servers, "c-5")?.id).toBe(2);
    expect(serverOf(servers, "s-1")?.id).toBe(1);
    expect(serverOf(servers, "p-1")).toBeUndefined();
    expect(parseKey("c-12")).toEqual({ kind: "channel", id: 12 });
  });

  it("groups messages from the same person within five minutes", () => {
    const m = (author_id: number, at: string) => ({ author_id, created_at: at, deleted: false }) as never;
    expect(sameRun(m(2, "2026-12-14T09:00:00Z"), m(2, "2026-12-14T09:04:00Z"))).toBe(true);
    expect(sameRun(m(2, "2026-12-14T09:00:00Z"), m(2, "2026-12-14T09:06:00Z"))).toBe(false);
    expect(sameRun(m(2, "2026-12-14T09:00:00Z"), m(5, "2026-12-14T09:01:00Z"))).toBe(false);
    expect(sameRun(undefined, m(5, "2026-12-14T09:01:00Z"))).toBe(false);
  });
});

describe("servers in the demo backend", () => {
  it("a member sees the server, but not the private channel they aren't in", async () => {
    as(5);
    const [server] = await api.servers();
    expect(server.name).toBe("استوديو منصة الحجز");
    expect(server.channels.map((c) => c.id)).toEqual([1, 2, 3]);
    expect((await fails(api.messages("c-4")))?.status).toBe(404);
    expect(await api.send("c-1", { body: "صباح الخير" })).toMatchObject({ chat: "c-1", author_id: 5 });
  });

  it("the private channel's member and the owner see it; someone outside the server sees nothing", async () => {
    as(4);
    expect((await api.servers())[0].channels.map((c) => c.id)).toContain(4);
    as(2);
    expect((await api.servers())[0].channels.map((c) => c.id)).toContain(4);
    as(3); // the monitoring officer is not added to servers by herself
    expect(await api.servers()).toEqual([]);
    expect((await fails(api.messages("c-1")))?.status).toBe(404);
  });

  it("the CEO sees every server and channel", async () => {
    as(1);
    const [server] = await api.servers();
    expect(server.channels.map((c) => c.id)).toEqual([1, 2, 3, 4]);
  });

  it("a team leader makes a server: it starts with a category and #general, and only they are in it", async () => {
    as(4);
    const made = await api.createServer({ name: "  فريق التطوير  " });
    expect(made).toMatchObject({ name: "فريق التطوير", owner_id: 4, member_ids: [4], banner: "night" });
    expect(made.categories).toHaveLength(1);
    expect(made.channels.map((c) => c.name)).toEqual(["عام"]);
    as(5);
    expect((await api.servers()).map((s) => s.id)).not.toContain(made.id);
  });

  it("an employee can't make a server, and a name is required", async () => {
    as(5);
    expect((await fails(api.createServer({ name: "خادمي" })))?.status).toBe(403);
    as(4);
    const e = await fails(api.createServer({ name: "   " }));
    expect(e?.status).toBe(422);
    expect(e?.errors?.name).toBeTruthy();
  });

  it("the owner adds people, makes categories and channels; others can't change the server", async () => {
    as(2);
    await api.addServerMembers(1, [3]);
    const category = await api.createCategory(1, "التصميم");
    const channel = await api.createChannel(1, { name: "Design Reviews", kind: "text", category_id: category.id, private: true, member_ids: [5, 99] });
    expect(channel).toMatchObject({ name: "design-reviews", private: true, member_ids: [5] });
    expect((await fails(api.createChannel(1, { name: "voice", kind: "voice", category_id: null })))?.status).toBe(422);
    as(5);
    expect((await fails(api.createChannel(1, { name: "x", kind: "text", category_id: null })))?.status).toBe(403);
    expect((await fails(api.updateServer(1, { name: "x" })))?.status).toBe(403);
    expect((await api.servers())[0].channels.map((c) => c.name)).toContain("design-reviews");
    as(3);
    expect((await api.servers())[0].channels.map((c) => c.name)).not.toContain("design-reviews");
  });

  it("deleting a category keeps its channels; deleting a channel takes its messages", async () => {
    as(2);
    await api.deleteCategory(2);
    const server = (await api.servers())[0];
    expect(server.categories.map((c) => c.id)).toEqual([1]);
    expect(server.channels.find((c) => c.id === 3)?.category_id).toBeNull();
    await api.deleteChannel(1);
    expect(getDb().messages.some((m) => m.chat === "c-1")).toBe(false);
    expect((await fails(api.messages("c-1")))?.status).toBe(404);
  });

  it("a member leaves; the owner can't leave but deletes the server with everything in it", async () => {
    as(6);
    await api.leaveServer(1);
    expect((await api.servers()).map((s) => s.id)).toEqual([2]);
    as(2);
    expect((await fails(api.leaveServer(1)))?.status).toBe(422);
    await api.deleteServer(1);
    expect(await api.servers()).toEqual([]);
    expect(getDb().channels.map((c) => c.server_id)).toEqual([2]);
    expect(getDb().messages.some((m) => ["c-1", "c-3"].includes(m.chat))).toBe(false);
    expect(getDb().server_roles.some((r) => r.server_id === 1)).toBe(false);
  });

  it("the server's owner deletes any channel message for everyone; a member only for themself", async () => {
    as(5);
    const mine = await api.send("c-1", { body: "رسالة" });
    as(6);
    expect((await fails(api.deleteMessage(mine.id)))?.status).toBe(403);
    as(2);
    await api.deleteMessage(mine.id);
    expect(getDb().messages.find((m) => m.id === mine.id)?.deleted).toBe(true);
  });
});
