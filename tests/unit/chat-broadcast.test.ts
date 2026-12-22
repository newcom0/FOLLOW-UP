// Broadcast channels (docs/backend.md section 11f), like Telegram's: the owner and the admins they pick post, everyone
// who joins reads and reacts. The rules, and the demo backend as different people: the same rules the real backend keeps.
import { beforeEach, describe, expect, it } from "vitest";
import { BROADCAST_LIMITS, canCreateBroadcast, canDeleteForEveryone, canManageBroadcast, canPostInBroadcast, canUseBroadcasts, chatKey, keepBroadcastAdmins, parseKey } from "@/features/chat/rules";
import { ApiError } from "@/shared/api/errors";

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

const { chatMock: api } = await import("@/features/chat/mock");
const { attachmentsMock } = await import("@/features/attachments/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM Ahmed, 3 monitor Huda, 4 lead Mustafa, 5 Sara, 6 Ali, 7 Zainab, 8 admin.
// Seeded: b-1 "Company news" (owner the CEO, admin Huda, members Ahmed and Mustafa); b-2 "Design tips" (Mustafa alone).
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("rules", () => {
  const sara = { id: 5, role: "employee" as const };
  const ali = { id: 6, role: "employee" as const };
  const ceo = { id: 1, role: "ceo" as const };
  const channel = { created_by: 4, admin_ids: [6] };

  it("keys: b-4 is a broadcast channel", () => {
    expect(chatKey("broadcast", 4)).toBe("b-4");
    expect(parseKey("b-4")).toEqual({ kind: "broadcast", id: 4 });
    expect(parseKey("b-x")).toBeNull();
  });

  it("the owner and the admins post; the other members only read and react; the CEO may do what anyone may", () => {
    expect(canPostInBroadcast({ id: 4, role: "lead" }, channel)).toBe(true);
    expect(canPostInBroadcast(ali, channel)).toBe(true);
    expect(canPostInBroadcast(sara, channel)).toBe(false);
    expect(canPostInBroadcast(ceo, channel)).toBe(true);
  });

  it("only the owner (and the CEO) manages it, and deletes messages for everyone", () => {
    expect(canManageBroadcast({ id: 4, role: "lead" }, channel)).toBe(true);
    expect(canManageBroadcast(ali, channel)).toBe(false); // an admin posts, but doesn't manage
    expect(canManageBroadcast(ceo, channel)).toBe(true);
    expect(canDeleteForEveryone({ id: 4, role: "lead" }, { kind: "broadcast", created_by: 4 })).toBe(true);
    expect(canDeleteForEveryone(ali, { kind: "broadcast", created_by: 4 })).toBe(false);
  });

  it("everyone signed in uses broadcast channels, except the system admin", () => {
    expect(canUseBroadcasts(sara)).toBe(true);
    expect(canUseBroadcasts(ceo)).toBe(true);
    expect(canUseBroadcasts({ role: "admin" })).toBe(false);
  });

  it("the view-only employee finds and joins channels, but makes none", () => {
    expect(canUseBroadcasts({ role: "viewer" })).toBe(true);
    expect(canCreateBroadcast({ role: "viewer" })).toBe(false);
    expect(canCreateBroadcast({ role: "admin" })).toBe(false);
    for (const role of ["ceo", "pm", "monitor", "lead", "employee"] as const) expect(canCreateBroadcast({ role })).toBe(true);
  });

  it("admins are members only, each once, never the owner; the name is as long as a group's", () => {
    expect(keepBroadcastAdmins([6, 6, 4, 9], [4, 5, 6], 4)).toEqual([6]);
    expect(keepBroadcastAdmins(undefined, [4], 4)).toEqual([]);
    expect(BROADCAST_LIMITS.name).toBe(60);
  });
});

describe("the demo backend", () => {
  it("anyone makes a channel: a name is needed, a long one is refused, and the maker owns it", async () => {
    as(5);
    expect((await fails(api.createBroadcast({ name: "  " })))?.errors?.name).toBeTruthy();
    expect((await fails(api.createBroadcast({ name: "x".repeat(61) })))?.status).toBe(422);
    expect((await fails(api.createBroadcast({ name: "قناة", description: "و".repeat(301) })))?.errors?.description).toBeTruthy();
    const c = await api.createBroadcast({ name: " نشرة التصميم ", description: "  " });
    expect(c).toMatchObject({ kind: "broadcast", title: "نشرة التصميم", created_by: 5, member_ids: [5], admin_ids: [], unread: 0 });
    expect(c.description).toBeUndefined();
    expect((await api.conversations()).map((x) => x.key)).toContain(c.key);
    // The system admin can't make, find or join them.
    as(8);
    expect((await fails(api.createBroadcast({ name: "قناة" })))?.status).toBe(403);
    expect((await fails(api.discoverBroadcasts()))?.status).toBe(403);
    expect((await fails(api.joinBroadcast(1)))?.status).toBe(403);
  });

  it("Sara finds the channels she isn't in, joins one and sees it in her chats, with nothing old unread", async () => {
    as(5);
    const found = await api.discoverBroadcasts();
    expect(found.map((b) => b.key)).toEqual(["b-1", "b-2"]); // the busiest first
    expect(found[0]).toMatchObject({ name: "أخبار الشركة", owner_id: 1, member_count: 4 });
    // Not a member yet: like a chat that doesn't exist.
    expect((await fails(api.messages("b-1")))?.status).toBe(404);
    const c = await api.joinBroadcast(1);
    expect(c).toMatchObject({ key: "b-1", kind: "broadcast", created_by: 1, admin_ids: [3], unread: 0 });
    expect(c.member_ids).toContain(5);
    expect((await api.conversations()).find((x) => x.key === "b-1")?.unread).toBe(0);
    expect((await api.discoverBroadcasts()).map((b) => b.key)).toEqual(["b-2"]);
    expect((await api.messages("b-1")).length).toBe(2);
    expect((await fails(api.joinBroadcast(99)))?.status).toBe(404);
  });

  it("a member's message is refused with 403 (and a reply too), but she reacts; the posts count as unread for her", async () => {
    as(5);
    await api.joinBroadcast(1);
    const e = await fails(api.send("b-1", { body: "شكراً" }));
    expect(e?.status).toBe(403);
    expect(e?.code).toBe("FORBIDDEN");
    expect(e?.message).toMatch(/صاحبها ومشرفوها|owner and admins/);
    const [first] = await api.messages("b-1");
    expect((await fails(api.send("b-1", { body: "رد", reply_to: first.id })))?.status).toBe(403);
    const reacted = await api.react(first.id, "❤️");
    expect(reacted.reactions).toEqual([{ emoji: "❤️", user_ids: [5] }]);
    // The CEO posts: it is new for Sara.
    as(1);
    const post = await api.send("b-1", { body: "اجتماع عام يوم الأحد." });
    as(5);
    expect((await api.conversations()).find((x) => x.key === "b-1")?.unread).toBe(1);
    await api.markRead("b-1");
    expect((await api.conversations()).find((x) => x.key === "b-1")?.unread).toBe(0);
    // She can mute it, and she can't attach files to someone else's post.
    expect((await api.mute("b-1", "always")).muted).toBeTruthy();
    expect((await fails(attachmentsMock.upload({ type: "message", id: post.id }, new File(["x"], "a.txt", { type: "text/plain" }))))?.status).toBe(403);
  });

  it("the seeded admin posts and replies; the owner adds an admin, who then posts, and takes them away again", async () => {
    as(3); // Huda, admin of b-1
    const [first] = await api.messages("b-1");
    expect(await api.send("b-1", { body: "تذكير بالاجتماع", reply_to: first.id })).toMatchObject({ chat: "b-1", author_id: 3, reply_to: first.id });
    // Ahmed is a member, not an admin: refused.
    as(2);
    expect((await fails(api.send("b-1", { body: "مرحباً" })))?.status).toBe(403);
    // Only the owner changes the admins (an admin can't, a member can't).
    as(3);
    expect((await fails(api.updateBroadcast(1, { admin_ids: [3, 2] })))?.status).toBe(403);
    as(1);
    // Admins are picked from the members: someone outside is refused.
    expect((await fails(api.updateBroadcast(1, { admin_ids: [3, 6] })))?.errors?.admin_ids).toBeTruthy();
    expect((await api.updateBroadcast(1, { admin_ids: [3, 2, 1] })).admin_ids).toEqual([3, 2]); // the owner is never listed
    as(2);
    expect(await api.send("b-1", { body: "الجدول الجديد مرفق." })).toMatchObject({ author_id: 2 });
    as(1);
    await api.updateBroadcast(1, { admin_ids: [3] });
    as(2);
    expect((await fails(api.send("b-1", { body: "مرة أخرى" })))?.status).toBe(403);
  });

  it("the owner renames it and changes its description; members can't", async () => {
    as(4);
    expect(await api.updateBroadcast(2, { name: "نصائح الواجهات", description: "كل أسبوع نصيحة." })).toMatchObject({ title: "نصائح الواجهات", description: "كل أسبوع نصيحة." });
    expect((await fails(api.updateBroadcast(2, { name: "" })))?.status).toBe(422);
    as(6);
    expect((await fails(api.updateBroadcast(2, { name: "x" })))?.status).toBe(404); // not a member: like it doesn't exist
    await api.joinBroadcast(2);
    expect((await fails(api.updateBroadcast(2, { name: "x" })))?.status).toBe(403);
    expect((await fails(api.deleteBroadcast(2)))?.status).toBe(403);
  });

  it("a member leaves (and stops seeing it); the owner can't leave, only delete", async () => {
    as(2);
    await api.leaveBroadcast(1);
    expect((await api.conversations()).map((c) => c.key)).not.toContain("b-1");
    expect((await fails(api.messages("b-1")))?.status).toBe(404);
    expect((await fails(api.leaveBroadcast(1)))?.status).toBe(404);
    // An admin who leaves is no longer one.
    as(3);
    await api.leaveBroadcast(1);
    expect(getDb().broadcasts.find((b) => b.id === 1)?.admin_ids).toEqual([]);
    as(1);
    const e = await fails(api.leaveBroadcast(1));
    expect(e?.status).toBe(422);
  });

  it("the owner deletes it with its messages; members and admins can't; posts can be deleted for everyone by the owner", async () => {
    as(3);
    const [first] = await api.messages("b-1");
    expect((await fails(api.deleteBroadcast(1)))?.status).toBe(403);
    as(2);
    expect((await fails(api.deleteMessage(first.id)))?.status).toBe(403);
    as(1);
    expect((await api.deleteMessage(first.id)).deleted).toBe(true);
    await api.deleteBroadcast(1);
    expect(getDb().broadcasts.some((b) => b.id === 1)).toBe(false);
    expect(getDb().messages.some((m) => m.chat === "b-1")).toBe(false);
    expect(getDb().chat_reads.some((r) => r.chat === "b-1")).toBe(false);
    expect((await fails(api.messages("b-1")))?.status).toBe(404);
    as(2);
    expect((await api.conversations()).map((c) => c.key)).not.toContain("b-1");
  });

  it("the owner adds people and takes them out; one taken out stops being an admin; members can't (15 December 2026)", async () => {
    as(4); // channel 2 has only its owner
    const added = await api.updateBroadcast(2, { member_ids: [5, 6] });
    expect(added.member_ids).toEqual([4, 5, 6]);
    as(6);
    expect((await api.conversations()).map((c) => c.key)).toContain("b-2"); // it shows in their list at once
    expect((await fails(api.updateBroadcast(2, { member_ids: [5, 6, 7] })))?.status).toBe(403);
    as(4);
    await api.updateBroadcast(2, { admin_ids: [5] });
    const less = await api.updateBroadcast(2, { member_ids: [6] });
    expect(less.member_ids).toEqual([4, 6]);
    expect(less.admin_ids).toEqual([]);
    // Only active staff: never the system admin (8).
    expect((await fails(api.updateBroadcast(2, { member_ids: [6, 8] })))?.errors?.member_ids).toBeTruthy();
    // The owner always stays, even when left out of the list.
    expect((await api.updateBroadcast(2, { member_ids: [] })).member_ids).toEqual([4]);
  });
});
