// A server's settings (docs/backend.md section 11c): permissions, roles, members, access, requests, bans, audit log.
import { beforeEach, describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, canAppointAdmins, canOpenServerSettings, isAdminRole, isServerAdmin, memberColor, permissionsOf, ROLE_COLORS, serverCan } from "@/features/chat/rules";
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

// Server 1: owner Ahmed (2); Mustafa (4) is "مشرف", an admin role (he runs the server); Sara (5) "المصممون", Ali (6)
// "المطورون" (labels: no powers); Zainab (7) no role. It takes requests; Huda (3) asked.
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

describe("permission rules (14 December 2026: only admins run a server)", () => {
  // Role 1 is an admin role, role 2 a label; role 3 is an old role that still lists one of the old permissions.
  const server = { owner_id: 2, roles: [{ id: 1, permissions: ["administrator"] }, { id: 2, permissions: [] }, { id: 3, permissions: ["kick_members"] }], member_roles: { 5: [1], 6: [2], 8: [3] } };
  it("the owner, the CEO and the admins have every permission", () => {
    expect(permissionsOf({ id: 2, role: "pm" } as User, server)).toEqual(ALL_PERMISSIONS);
    expect(permissionsOf({ id: 1, role: "ceo" } as User, server)).toEqual(ALL_PERMISSIONS);
    expect(permissionsOf({ id: 5, role: "employee" } as User, server)).toEqual(ALL_PERMISSIONS);
    expect(isServerAdmin(5, server)).toBe(true);
  });
  it("a label role, an old role's other keys, and no role give nothing", () => {
    expect(permissionsOf({ id: 6, role: "employee" } as User, server)).toEqual([]);
    expect(permissionsOf({ id: 8, role: "employee" } as User, server)).toEqual([]);
    expect(permissionsOf({ id: 7, role: "lead" } as User, server)).toEqual([]);
    expect(isServerAdmin(6, server)).toBe(false);
  });
  it("only the owner and the CEO appoint admins", () => {
    expect(canAppointAdmins({ id: 2, role: "pm" }, server)).toBe(true);
    expect(canAppointAdmins({ id: 1, role: "ceo" }, server)).toBe(true);
    expect(canAppointAdmins({ id: 5, role: "employee" }, server)).toBe(false);
    expect(isAdminRole({ permissions: ["administrator"] })).toBe(true);
    expect(isAdminRole({ permissions: [] })).toBe(false);
  });
  it("opens the settings only with a permission beyond channels and messages", () => {
    expect(canOpenServerSettings({ my_permissions: [] })).toBe(false);
    expect(canOpenServerSettings({ my_permissions: ALL_PERMISSIONS })).toBe(true);
    expect(serverCan({ my_permissions: ["ban_members"] }, "ban_members")).toBe(true);
  });
  it("a member's colour is their top role's", () => {
    const roles = [{ id: 1, color: "teal" as const }, { id: 2, color: "pink" as const }];
    expect(memberColor(roles, [2, 1])).toBe(ROLE_COLORS.teal);
    expect(memberColor(roles, [2])).toBe(ROLE_COLORS.pink);
    expect(memberColor(roles, [])).toBeUndefined();
  });
});

describe("admins and labels in the demo backend", () => {
  it("the admin runs the server; a label or no role changes nothing", async () => {
    as(4);
    const s = await server1();
    expect(s.my_permissions).toEqual(ALL_PERMISSIONS);
    expect(s.requests).toBe(1);
    expect(await api.createChannel(1, { name: "مراجعات", kind: "text", category_id: 1 })).toMatchObject({ name: "مراجعات" });
    expect((await api.updateServer(1, { name: "استوديو الحجز" })).name).toBe("استوديو الحجز");
    expect(await api.createRole(1, { name: " واجهات ", color: "blue", permissions: [] })).toMatchObject({ name: "واجهات", permissions: [] });
    for (const id of [5, 7]) {
      as(id);
      expect((await server1()).my_permissions).toEqual([]);
      expect((await server1()).requests).toBe(0); // only the people who may invite see and decide requests
      expect((await fails(api.joinRequests(1)))?.status).toBe(403);
      expect((await fails(api.addServerMembers(1, [3])))?.status).toBe(403);
      expect((await fails(api.kickMember(1, 6)))?.status).toBe(403);
      expect((await fails(api.updateServer(1, { name: "x" })))?.status).toBe(403);
      expect((await fails(api.createRole(1, { name: "x", color: "red", permissions: [] })))?.status).toBe(403);
    }
  });

  it("the owner makes an admin role and gives it to Sara: she runs the server, until it is taken back", async () => {
    as(2);
    const role = await api.createRole(1, { name: "  الخلفية ", color: "violet", permissions: ["administrator"] });
    expect(role).toMatchObject({ name: "الخلفية", color: "violet", permissions: ["administrator"] });
    expect((await api.setMemberRoles(1, 5, [2, role.id, 99])).role_ids).toEqual([2, role.id]);
    as(5);
    expect((await server1()).my_permissions).toEqual(ALL_PERMISSIONS);
    expect((await api.updateServer(1, { name: "استوديو الحجز" })).name).toBe("استوديو الحجز");
    as(2);
    await api.deleteRole(role.id);
    expect(getDb().servers[0].member_roles[5]).toEqual([2]);
    as(5);
    expect((await fails(api.updateServer(1, { name: "x" })))?.status).toBe(403);
  });

  it("an admin can't make, change or remove admins, nor kick or ban one; the owner and the CEO can", async () => {
    as(2);
    const second = await api.createRole(1, { name: "مشرفو المحتوى", color: "red", permissions: ["administrator"] });
    await api.setMemberRoles(1, 6, [second.id]);
    as(4);
    expect((await fails(api.createRole(1, { name: "x", color: "red", permissions: ["administrator"] })))?.status).toBe(403);
    expect((await fails(api.updateRole(3, { permissions: ["administrator"] })))?.status).toBe(403);
    expect((await fails(api.updateRole(second.id, { name: "y" })))?.status).toBe(403);
    expect((await fails(api.deleteRole(second.id)))?.status).toBe(403);
    expect((await fails(api.setMemberRoles(1, 5, [1])))?.status).toBe(403); // giving an admin role
    expect((await fails(api.setMemberRoles(1, 6, [])))?.status).toBe(403); // taking one
    expect((await fails(api.kickMember(1, 6)))?.status).toBe(403);
    expect((await fails(api.ban(1, 6)))?.status).toBe(403);
    // Labels are the admin's to manage: he gives Sara the developers' label too.
    expect((await api.setMemberRoles(1, 5, [2, 3])).role_ids).toEqual([2, 3]);
    expect(await api.updateRole(3, { name: "الواجهات", color: "green" })).toMatchObject({ name: "الواجهات", permissions: [] });
    as(1);
    await api.setMemberRoles(1, 6, []);
    await api.kickMember(1, 6);
    expect((await api.serverMembers(1)).map((m) => m.user_id)).not.toContain(6);
  });

  it("with no role at all, a member still reads, writes, replies, reacts, sends files and leaves", async () => {
    as(7);
    const s1 = await server1();
    expect(s1.my_permissions).toEqual([]);
    expect(s1.channels.map((c) => c.id)).toContain(1);
    expect((await api.messages("c-1")).length).toBeGreaterThan(0);
    const m = await api.send("c-1", { body: "سلام" });
    const reply = await api.send("c-1", { body: "رد", reply_to: m.id });
    expect(reply.reply_to).toBe(m.id);
    expect((await api.react(m.id, "👍")).reactions?.length).toBeGreaterThan(0);
    expect((await api.editMessage(m.id, "سلام عليكم")).body).toBe("سلام عليكم");
    await api.leaveServer(1);
    expect((await api.servers()).map((s) => s.id)).not.toContain(1);
  });

  it("roles never touch the creator: an admin can't change the owner's roles, and the owner keeps every power", async () => {
    as(4);
    expect((await fails(api.setMemberRoles(1, 2, [2])))?.status).toBe(403);
    as(2);
    expect((await api.setMemberRoles(1, 2, [2])).role_ids).toEqual([2]); // a label on themself changes nothing
    expect((await server1()).my_permissions).toEqual(ALL_PERMISSIONS);
  });

  it("the roles' order decides the top role: the colour and the group follow the first one", async () => {
    as(4);
    expect((await server1()).roles.map((r) => r.id)).toEqual([1, 2, 3]);
    await api.setMemberRoles(1, 5, [2, 3]);
    expect(memberColor((await server1()).roles, [2, 3])).toBe(ROLE_COLORS.pink);
    expect((await api.orderRoles(1, [3, 1, 2])).map((r) => r.id)).toEqual([3, 1, 2]);
    const s1 = await server1();
    expect(s1.roles.map((r) => r.id)).toEqual([3, 1, 2]);
    expect(memberColor(s1.roles, [2, 3])).toBe(ROLE_COLORS.blue);
    expect((await fails(api.orderRoles(1, [3, 1])))?.status).toBe(422); // every role, each once
    as(5);
    expect((await fails(api.orderRoles(1, [1, 2, 3])))?.status).toBe(403);
  });

  it("a role takes any colour from the wheel as #rrggbb; anything else is refused", async () => {
    as(2);
    expect((await api.createRole(1, { name: "الواجهات", color: "#FF8800", permissions: [] })).color).toBe("#ff8800");
    expect((await api.updateRole(2, { color: "#00aa55" })).color).toBe("#00aa55");
    expect((await fails(api.createRole(1, { name: "x", color: "#f80" as "red", permissions: [] })))?.status).toBe(422);
    expect((await fails(api.updateRole(2, { color: "purple" as "red" })))?.status).toBe(422);
  });

  it("@everyone gives no powers: a list with any is refused", async () => {
    as(2);
    expect((await fails(api.updateServer(1, { everyone: ["manage_channels"] })))?.status).toBe(422);
    expect((await api.updateServer(1, { everyone: [] })).everyone).toEqual([]);
  });

  it("an admin deletes others' messages in the channels; a label can't", async () => {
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

  it("access and rules: only an admin, the owner or the CEO; at most 10 rules", async () => {
    as(5);
    expect((await fails(api.updateServer(1, { access: "open" })))?.status).toBe(403);
    as(2);
    const s = await api.updateServer(1, { access: "open", rules: [" قاعدة ", "", "أخرى"] });
    expect([s.access, s.rules]).toEqual(["open", ["قاعدة", "أخرى"]]);
    expect((await fails(api.updateServer(1, { rules: Array(11).fill("x") })))?.status).toBe(422);
  });
});

describe("the audit log", () => {
  it("records changes with who did them, newest first; a label can't read it", async () => {
    as(4);
    await api.createChannel(1, { name: "جديدة", kind: "text", category_id: null });
    await api.kickMember(1, 7);
    as(5);
    expect((await fails(api.serverAudit(1)))?.status).toBe(403);
    as(2);
    const log = await api.serverAudit(1);
    expect(log.slice(0, 2).map((e) => [e.action, e.actor_id, e.target ?? e.user_id])).toEqual([
      ["member_kicked", 4, 7],
      ["channel_created", 4, "#جديدة"],
    ]);
  });
});
