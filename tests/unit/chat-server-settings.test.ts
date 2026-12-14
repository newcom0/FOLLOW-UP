// A server's settings (docs/backend.md section 11c): permissions, roles, members, access, requests, bans, audit log.
import { beforeEach, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, canOpenServerSettings, memberColor, permissionsOf, ROLE_COLORS, serverCan } from "@/features/chat/rules";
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

// Server 1: owner Ahmed (2); Mustafa (4) is "مشرف" (channels, invite, kick, messages); Sara (5) "المصممون", Ali (6)
// "المطورون" (no permissions); Zainab (7) no role. @everyone has no permissions. It takes requests; Huda (3) asked.
// Server 2: Mustafa's, open to everyone; Ali is in it.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const server1 = async () => (await api.servers()).find((s) => s.id === 1)!;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("permission rules", () => {
  const server = { owner_id: 2, everyone: ["invite_members" as const], roles: [{ id: 1, permissions: ["kick_members" as const] }, { id: 2, permissions: ["manage_roles" as const] }], member_roles: { 5: [1] } };
  it("the owner and the CEO have every permission", () => {
    expect(permissionsOf({ id: 2, role: "pm" } as User, server)).toEqual(ALL_PERMISSIONS);
    expect(permissionsOf({ id: 1, role: "ceo" } as User, server)).toEqual(ALL_PERMISSIONS);
  });
  it("a member has @everyone's and their roles' permissions, in the settings order", () => {
    expect(permissionsOf({ id: 5, role: "employee" } as User, server)).toEqual(["invite_members", "kick_members"]);
    expect(permissionsOf({ id: 6, role: "employee" } as User, server)).toEqual(["invite_members"]);
  });
  it("opens the settings only with a permission beyond channels and messages", () => {
    expect(canOpenServerSettings({ my_permissions: ["manage_channels", "manage_messages"] })).toBe(false);
    expect(canOpenServerSettings({ my_permissions: ["invite_members"] })).toBe(true);
    expect(serverCan({ my_permissions: ["ban_members"] }, "ban_members")).toBe(true);
  });
  it("a member's colour is their top role's", () => {
    const roles = [{ id: 1, color: "teal" as const }, { id: 2, color: "pink" as const }];
    expect(memberColor(roles, [2, 1])).toBe(ROLE_COLORS.teal);
    expect(memberColor(roles, [2])).toBe(ROLE_COLORS.pink);
    expect(memberColor(roles, [])).toBeUndefined();
  });
});

describe("roles and permissions in the demo backend", () => {
  it("each person is told their permissions; the moderator may manage channels but not the server", async () => {
    as(4);
    const s = await server1();
    expect(s.my_permissions).toEqual(["manage_channels", "manage_emoji", "invite_members", "kick_members", "manage_messages"]);
    expect(s.requests).toBe(1);
    expect(await api.createChannel(1, { name: "مراجعات", kind: "text", category_id: 1 })).toMatchObject({ name: "مراجعات" });
    expect((await fails(api.updateServer(1, { name: "x" })))?.status).toBe(403);
    expect((await fails(api.createRole(1, { name: "x", color: "red", permissions: [] })))?.status).toBe(403);
    as(5);
    expect((await server1()).my_permissions).toEqual([]);
    expect((await server1()).requests).toBe(0); // only the people who may invite see and decide requests
    expect((await fails(api.joinRequests(1)))?.status).toBe(403);
  });

  it("the owner makes a role, gives it to Sara, and she can then change the server", async () => {
    as(2);
    const role = await api.createRole(1, { name: "  مديرو المحتوى ", color: "violet", permissions: ["manage_server", "manage_server"] });
    expect(role).toMatchObject({ name: "مديرو المحتوى", color: "violet", permissions: ["manage_server"] });
    expect((await api.setMemberRoles(1, 5, [2, role.id, 99])).role_ids).toEqual([2, role.id]);
    as(5);
    expect((await server1()).my_permissions).toContain("manage_server");
    expect((await api.updateServer(1, { name: "استوديو الحجز" })).name).toBe("استوديو الحجز");
    as(2);
    await api.deleteRole(role.id);
    expect(getDb().servers[0].member_roles[5]).toEqual([2]);
    as(5);
    expect((await fails(api.updateServer(1, { name: "x" })))?.status).toBe(403);
  });

  it("@everyone's permissions apply to every member, and need 'manage roles'", async () => {
    as(4);
    expect((await fails(api.updateServer(1, { everyone: ["manage_channels"] })))?.status).toBe(403);
    as(2);
    await api.updateServer(1, { everyone: ["manage_channels", "invite_members"] });
    as(7);
    expect((await server1()).my_permissions).toEqual(["manage_channels", "invite_members"]);
  });

  it("a role with 'manage messages' deletes others' messages in the channels", async () => {
    as(5);
    const m = await api.send("c-1", { body: "تجربة" });
    as(6);
    expect((await fails(api.deleteMessage(m.id)))?.status).toBe(403);
    as(4);
    await api.deleteMessage(m.id);
    expect(getDb().messages.find((x) => x.id === m.id)?.deleted).toBe(true);
  });
});

describe("members, bans, access and requests", () => {
  it("kick: out of the server and its private channels; the owner can't be kicked", async () => {
    as(4);
    expect((await fails(api.kickMember(1, 2)))?.status).toBe(422);
    await api.kickMember(1, 6);
    expect((await api.serverMembers(1)).map((m) => m.user_id)).not.toContain(6);
    expect(getDb().servers[0].member_roles[6]).toBeUndefined();
  });

  it("ban: out, can't be added again or ask, until the ban is lifted", async () => {
    as(4);
    expect((await fails(api.ban(1, 7)))?.status).toBe(403); // the moderator may kick, not ban
    as(2);
    await api.ban(1, 7, "  كثرة الرسائل خارج الموضوع ");
    expect(await api.bans(1)).toEqual([expect.objectContaining({ user_id: 7, reason: "كثرة الرسائل خارج الموضوع", by: 2 })]);
    const e = await fails(api.addServerMembers(1, [7]));
    expect(e?.status).toBe(422);
    as(7);
    expect((await fails(api.joinServer(1)))?.status).toBe(403);
    expect((await api.discoverServers()).map((s) => s.id)).not.toContain(1);
    as(2);
    await api.unban(1, 7);
    await api.addServerMembers(1, [7]);
    expect((await api.serverMembers(1)).map((m) => m.user_id)).toContain(7);
  });

  it("Explore lists open and apply servers, never invite-only ones or one's own", async () => {
    as(3);
    const found = await api.discoverServers();
    expect(found.map((s) => [s.id, s.access, s.requested])).toEqual([
      [1, "apply", true],
      [2, "open", false],
    ]);
    expect(found[0].rules).toHaveLength(3);
    as(2);
    await api.updateServer(1, { access: "invite" });
    expect(getDb().server_requests).toEqual([]); // an invite-only server takes no requests
    as(3);
    expect((await api.discoverServers()).map((s) => s.id)).toEqual([2]);
    expect((await fails(api.joinServer(1)))?.status).toBe(404);
  });

  it("an open server: join at once; a server taking requests: ask, then be accepted", async () => {
    as(5);
    expect(await api.joinServer(2)).toEqual({ joined: true });
    expect((await api.servers()).map((s) => s.id)).toContain(2);
    as(3);
    expect(await api.joinServer(1)).toEqual({ joined: false }); // already asked: still one request
    expect(getDb().server_requests.filter((r) => r.user_id === 3)).toHaveLength(1);
    as(4);
    const [request] = await api.joinRequests(1);
    await api.decideRequest(request.id, true);
    as(3);
    expect((await api.servers()).map((s) => s.id)).toContain(1);
    expect((await fails(api.decideRequest(request.id, true)))?.status).toBe(404);
  });

  it("taking back one's own request", async () => {
    as(3);
    await api.cancelJoinRequest(1);
    expect((await api.discoverServers()).find((s) => s.id === 1)?.requested).toBe(false);
  });

  it("access and rules: only with 'manage server'; at most 10 rules", async () => {
    as(4);
    expect((await fails(api.updateServer(1, { access: "open" })))?.status).toBe(403);
    as(2);
    const s = await api.updateServer(1, { access: "open", rules: [" قاعدة ", "", "أخرى"] });
    expect([s.access, s.rules]).toEqual(["open", ["قاعدة", "أخرى"]]);
    expect((await fails(api.updateServer(1, { rules: Array(11).fill("x") })))?.status).toBe(422);
  });
});

describe("the audit log", () => {
  it("records changes with who did them, newest first; only 'manage server' reads it", async () => {
    as(4);
    await api.createChannel(1, { name: "جديدة", kind: "text", category_id: null });
    await api.kickMember(1, 7);
    expect((await fails(api.serverAudit(1)))?.status).toBe(403);
    as(2);
    const log = await api.serverAudit(1);
    expect(log.slice(0, 2).map((e) => [e.action, e.actor_id, e.target ?? e.user_id])).toEqual([
      ["member_kicked", 4, 7],
      ["channel_created", 4, "#جديدة"],
    ]);
  });
});
