// Pinned messages in the chat, like Discord (TSK-1241): who may pin, the list, the line in the chat, and the limit.
import { beforeEach, describe, expect, it } from "vitest";
import { canPinMessages, CHAT_LIMITS } from "@/features/chat/rules";
import { channelChat } from "@/features/chat/servers";
import type { Channel, Server } from "@/features/chat/types";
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

const { chatMock: api } = await import("@/features/chat/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin, 9 viewer. Group 1: 3, 1, 2, 4 (messages
// 7–10). Server 1: owner 2, admin 4, members 5, 6, 7. Broadcast 1: owner 1, admin 3, members 2, 4.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const chat = async (key: string) => (await api.conversations()).find((c) => c.key === key)!;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("who may pin", () => {
  const sara = { id: 5, role: "employee" as const };
  it("any member of a project, team, private or group chat", () => {
    for (const kind of ["project", "team", "direct", "group"] as const) expect(canPinMessages(sara, { kind, created_by: 3 })).toBe(true);
  });
  it("in a broadcast channel only whoever posts; in a server's channel only its owner (and its admins, by permission)", () => {
    expect(canPinMessages(sara, { kind: "broadcast", created_by: 1, admin_ids: [3] })).toBe(false);
    expect(canPinMessages(sara, { kind: "broadcast", created_by: 1, admin_ids: [5] })).toBe(true);
    expect(canPinMessages(sara, { kind: "channel", created_by: 2 })).toBe(false);
    expect(canPinMessages(sara, { kind: "channel", created_by: 5 })).toBe(true);
  });
});

describe("pinning in the demo backend", () => {
  it("pins a message, lists the last pinned first, counts them, and unpins", async () => {
    as(4);
    expect((await chat("g-1")).pins).toBe(0);
    expect((await api.pin(8)).pinned?.by).toBe(4);
    await new Promise((done) => setTimeout(done, 5)); // the next pin is a moment later
    as(3);
    await api.pin(7);
    expect((await api.pins("g-1")).map((m) => m.id)).toEqual([7, 8]);
    expect((await chat("g-1")).pins).toBe(2);
    expect((await api.unpin(8)).pinned).toBeUndefined();
    expect((await api.pins("g-1")).map((m) => m.id)).toEqual([7]);
  });

  it("adds a line saying who pinned it, once, that is not unread and not the last message", async () => {
    as(1);
    const before = await chat("g-1");
    as(4);
    await api.pin(8);
    await api.pin(8);
    const lines = (await api.messages("g-1")).filter((m) => m.notice);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ author_id: 4, body: "", notice: { kind: "pin", message_id: 8 } });
    as(1);
    const after = await chat("g-1");
    expect(after.unread).toBe(before.unread);
    expect(after.last_message?.id).toBe(before.last_message?.id);
    expect((await fails(api.pin(lines[0].id)))?.status).toBe(422);
    expect((await fails(api.react(lines[0].id, "👍")))?.status).toBe(422);
  });

  it("refuses someone outside the chat (404), a channel's plain member and a broadcast's reader (403)", async () => {
    as(5);
    expect((await fails(api.pin(8)))?.status).toBe(404);
    expect((await fails(api.pins("g-1")))?.status).toBe(404);
    expect((await fails(api.pin(11)))?.status).toBe(403);
    as(4);
    expect((await api.pin(11)).pinned?.by).toBe(4); // an admin of the server
    const post = getDb().messages.find((m) => m.chat === "b-1")!.id;
    expect((await fails(api.pin(post)))?.status).toBe(403);
    as(3);
    expect((await api.pin(post)).pinned?.by).toBe(3);
  });

  it("deleting a message for everyone unpins it; one hidden for me leaves only my list", async () => {
    as(3);
    await api.pin(9);
    await api.pin(10);
    await api.deleteMessage(9);
    expect((await api.pins("g-1")).map((m) => m.id)).toEqual([10]);
    expect((await fails(api.pin(9)))?.status).toBe(422);
    await api.hideMessage(10);
    expect(await api.pins("g-1")).toEqual([]);
    expect((await chat("g-1")).pins).toBe(0);
    as(4);
    expect((await api.pins("g-1")).map((m) => m.id)).toEqual([10]);
  });

  it("takes 50 at most", async () => {
    as(3);
    const db = getDb();
    for (let i = 0; i < CHAT_LIMITS.pins; i++)
      db.messages.push({ id: ++db.seq.message, chat: "g-1", author_id: 3, body: `${i}`, mentions: [], created_at: "2026-12-01T08:00:00Z", pinned: { by: 3, at: "2026-12-01T08:00:00Z" } });
    expect((await fails(api.pin(7)))?.status).toBe(422);
    await api.unpin(db.messages.at(-1)!.id);
    expect((await api.pin(7)).pinned?.by).toBe(3);
  });

  it("a server's channel sends its count, and a server that can't pin yet sends none", async () => {
    as(5);
    const server = (await api.servers()).find((s) => s.id === 1)!;
    expect(channelChat(server, server.channels.find((c) => c.key === "c-1")!).pins).toBe(1);
    const old = { key: "c-1", name: "x", member_ids: [], unread: 0 } as unknown as Channel;
    expect(channelChat({ member_ids: [], owner_id: 2 } as unknown as Server, old).pins).toBeUndefined();
  });
});
