// The Nodes design's chat: chats, servers and channels as nodes, and what a chat address opens.
import { describe, expect, it } from "vitest";
import type { Channel, Conversation, Message, Server } from "@/features/chat";
import { channelNode, channelNodes, chatNode, chatPlace, serverNode, talkNode, talkNodes, talkOf } from "@/features/nodes-map/chat";
import { hereOf } from "@/features/nodes-map/place";
import type { User } from "@/shared/api/types";
import { makeFmt } from "@/shared/lib/format";

const en = makeFmt("en");
const ar = makeFmt("ar");
const ME = 1;
const people = new Map([
  [1, { id: 1, name: "أحمد كريم", name_en: "Ahmed Kareem" }],
  [2, { id: 2, name: "سارة علي", name_en: "Sara Ali" }],
] as unknown as [number, User][]);

const said = (author_id: number, body: string): Message => ({ id: 1, chat: "g-1", author_id, body, mentions: [], created_at: new Date(Date.now() - 2 * 3600_000).toISOString(), files: [] });
const chat = (key: string, more: Partial<Conversation> = {}): Conversation => ({ key, kind: "group", title: key, member_ids: [1, 2], unread: 0, ...more });
const channel = (id: number, more: Partial<Channel> = {}): Channel => ({ id, server_id: 3, category_id: 1, name: `room-${id}`, kind: "text", private: false, member_ids: [], unread: 0, key: `c-${id}`, ...more });
const server = (more: Partial<Server> = {}): Server => ({
  id: 3, name: "Booking Studio", banner: "rose", owner_id: 1, member_ids: [1, 2], created_at: "2026-12-01T09:00:00Z", categories: [{ id: 1, name: "Text" }], channels: [channel(1), channel(2)],
  access: "invite", rules: [], roles: [], everyone: [], my_permissions: [], member_roles: {}, requests: 0, emoji: [], ...more,
});

describe("what a chat address opens", () => {
  it.each([
    ["/chat", null, null],
    ["/chat?open=servers", null, "servers"],
    ["/chat/p-1", "p-1", null],
    ["/chat/s-3?open=roles", "s-3", "roles"],
  ])("%s", (address, key, open) => expect(chatPlace(hereOf(address))).toEqual({ key, open }));
});

describe("a chat's node", () => {
  it("a private chat has the other person's name and picture", () => {
    const n = chatNode(chat("d-7", { kind: "direct", title: "" }), people, ME, en);
    expect(n).toMatchObject({ key: "d-7", label: "Sara Ali", href: "/chat/d-7", photo: true, note: "No messages yet" });
    expect(chatNode(chat("d-7", { kind: "direct", title: "" }), people, ME, ar).label).toBe("سارة علي");
  });

  it("shows how many messages wait, who wrote last and what", () => {
    const n = chatNode(chat("g-1", { unread: 3, last_message: said(2, "Good.  Send me the summary before the meeting on Sunday, please.") }), people, ME, en);
    expect(n.badge).toBe(3);
    expect(n.more?.[0].label).toBe("Sara:");
    expect([...n.more![0].value].length).toBeLessThanOrEqual(20);
    expect(n.more![0].value.endsWith("…")).toBe(true);
    expect(n.hint).toContain("3 unread messages");
    expect(chatNode(chat("g-1", { last_message: said(ME, "Ok") }), people, ME, en).more).toEqual([{ label: "You:", value: "Ok" }]);
  });

  it("a muted chat keeps quiet, and a mute that ended does not", () => {
    expect(chatNode(chat("g-1", { unread: 3, muted: {} }), people, ME, en)).toMatchObject({ badge: undefined, note: "Muted" });
    expect(chatNode(chat("g-1", { unread: 3, muted: { until: "2020-01-01T00:00:00Z" } }), people, ME, en).badge).toBe(3);
  });
});

describe("servers and their channels", () => {
  it("a server says what it is, and adds up its channels' new messages", () => {
    const n = serverNode(server({ channels: [channel(1, { unread: 2 }), channel(2, { unread: 1 })] }), en);
    expect(n).toMatchObject({ key: "s-3", href: "/chat/s-3", note: "Server, 2 people", face: "BS", badge: 3, photo: false });
    expect(serverNode(server(), en).badge).toBeUndefined();
    expect(serverNode(server({ icon_url: "data:x" }), en).photo).toBe(true);
  });

  it("a channel says what it is for when that is short, else where it is", () => {
    expect(channelNode(channel(1, { topic: "Launch dates" }), server(), en).note).toBe("Launch dates");
    expect(channelNode(channel(1, { topic: "Everything about the platform and its launch" }), server(), en).note).toBe("Text");
    expect(channelNode(channel(1, { private: true }), server(), en).note).toBe("Private");
    expect(channelNode(channel(1, { category_id: null }), server(), en).note).toBeUndefined();
  });

  it("channels with new messages come first, the others keep the server's order", () => {
    expect(channelNodes(server({ channels: [channel(1), channel(2), channel(3, { unread: 1 })] }), en).map((n) => n.key)).toEqual(["c-3", "c-1", "c-2"]);
  });
});

describe("the circles of the chats", () => {
  const chats = [chat("g-1"), chat("g-2", { unread: 1 }), chat("g-3", { unread: 5, muted: {} }), chat("d-7", { kind: "direct" }), chat("t-1", { kind: "team" }), chat("p-1", { kind: "project" }), chat("p-2", { unread: 2, kind: "project" }), chat("b-1", { kind: "broadcast" })];
  const servers = [server({ id: 4 }), server({ id: 5, channels: [channel(9, { unread: 1 })] })];
  const inside = (talk: Parameters<typeof talkNodes>[0]) => talkNodes(talk, chats, servers, people, ME, en);

  it("each kind is behind its own circle, what waits to be read first", () => {
    expect(inside("people").map((n) => n.key)).toEqual(["g-2", "g-1", "g-3", "d-7"]);
    expect(inside("teams").map((n) => n.key)).toEqual(["t-1"]);
    expect(inside("projects").map((n) => n.key)).toEqual(["p-2", "p-1"]);
    expect(inside("servers").map((n) => n.key)).toEqual(["s-5", "s-4"]);
    expect(inside("channels").map((n) => n.key)).toEqual(["b-1"]);
  });

  it("a chat opened from a link stands behind the circle of its kind", () => {
    expect((["direct", "team", "group", "project", "broadcast"] as const).map(talkOf)).toEqual(["people", "teams", "people", "projects", "channels"]);
  });

  it("a circle says how many it holds, and in how many of them something is new", () => {
    expect(talkNode("people", inside("people"), en)).toMatchObject({ key: "talk-people", href: "/chat?open=people", note: "4 chats", badge: 1, hint: "1 with new messages" });
    expect(talkNode("servers", inside("servers"), ar)).toMatchObject({ label: "الخوادم", note: "خادمان", badge: 1 });
    expect(talkNode("channels", [], en)).toMatchObject({ note: "Nothing yet", badge: undefined, hint: undefined });
  });
});
