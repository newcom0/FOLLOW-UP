// The Nodes design's chat: chats, servers and channels as nodes, and what a chat address opens.
import { describe, expect, it } from "vitest";
import type { Channel, Conversation, Message, Server } from "@/features/chat";
import { channelNode, channelNodes, chatNode, chatPlace, serverNode, talkNodes } from "@/features/nodes-map/chat";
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
    ["/chat?open=new", null, "new"],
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

it("what waits to be read is first, then the servers, then the other chats", () => {
  const chats = [chat("g-1"), chat("g-2", { unread: 1 }), chat("g-3", { unread: 5, muted: {} }), chat("p-1", { unread: 2, kind: "project" })];
  const quiet = server({ id: 4 });
  const busy = server({ id: 5, channels: [channel(9, { unread: 1 })] });
  expect(talkNodes(chats, [quiet, busy], people, ME, en).map((n) => n.key)).toEqual(["g-2", "p-1", "s-5", "s-4", "g-1", "g-3"]);
});
