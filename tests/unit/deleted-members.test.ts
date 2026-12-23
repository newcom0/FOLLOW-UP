// A deleted account is nobody's member any more (TSK-1240): it leaves the chats', the servers' and their channels'
// member lists, and stays only where its name is needed (a private chat, old messages).
import { describe, expect, it } from "vitest";
import { serverWithoutDeleted, withoutDeleted } from "@/features/chat/rules";
import type { Channel, Conversation, Server } from "@/features/chat/types";

const chat = (c: Partial<Conversation>): Conversation => ({ key: "g-1", kind: "group", title: "x", member_ids: [1, 2, 7], unread: 0, ...c });
const deleted = new Set([7]);

describe("a deleted account in the member lists", () => {
  it("leaves every kind of chat but a private one, which is named after the other person", () => {
    for (const kind of ["project", "team", "group", "channel", "broadcast"] as const) {
      expect(withoutDeleted(chat({ kind }), deleted).member_ids).toEqual([1, 2]);
    }
    expect(withoutDeleted(chat({ kind: "direct", member_ids: [1, 7] }), deleted).member_ids).toEqual([1, 7]);
  });

  it("is not one of a broadcast channel's admins, and a chat with no admins gets none", () => {
    expect(withoutDeleted(chat({ kind: "broadcast", admin_ids: [2, 7] }), deleted).admin_ids).toEqual([2]);
    expect(withoutDeleted(chat({}), deleted)).not.toHaveProperty("admin_ids");
  });

  it("leaves a server and its private channels", () => {
    const server = { member_ids: [2, 4, 7], channels: [{ id: 1, member_ids: [4, 7] }, { id: 2, member_ids: [] }] as unknown as Channel[] } as Server;
    const now = serverWithoutDeleted(server, deleted);
    expect(now.member_ids).toEqual([2, 4]);
    expect(now.channels.map((c) => c.member_ids)).toEqual([[4], []]);
    expect(server.member_ids).toEqual([2, 4, 7]); // the loaded data itself is not changed
  });

  it("changes nothing while nobody is deleted", () => {
    const c = chat({});
    expect(withoutDeleted(c, new Set())).toBe(c);
  });
});
