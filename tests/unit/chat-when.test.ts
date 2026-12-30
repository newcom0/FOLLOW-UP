// How the chat writes times, like Telegram (27 December 2026): the day over a day's first message, the short time in
// the list of chats, the first unread message, and the chats put on top.
import { describe, expect, it } from "vitest";
import { canForwardTo, firstUnread, onTop, oursWith } from "@/features/chat/rules";
import type { Conversation } from "@/features/chat";
import { dayName, listTime } from "@/features/chat/when";
import type { User } from "@/shared/api/types";

const now = new Date("2026-12-27T15:00:00");
const at = (local: string) => new Date(local).toISOString();

describe("dayName", () => {
  it("says today and yesterday, by the calendar and not by 24 hours", () => {
    expect(dayName(at("2026-12-27T00:05:00"), "ar", now)).toBe("اليوم");
    expect(dayName(at("2026-12-26T23:55:00"), "ar", now)).toBe("أمس");
    expect(dayName(at("2026-12-26T23:55:00"), "en", now)).toBe("Yesterday");
  });
  it("the date before that, with the year only when it is another one", () => {
    expect(dayName(at("2026-11-03T10:00:00"), "en", now)).toBe("3 November");
    expect(dayName(at("2025-11-03T10:00:00"), "en", now)).toBe("3 November 2025");
  });
});

describe("listTime", () => {
  it("the clock today, then yesterday, the day's name, and the date after a week", () => {
    expect(listTime(at("2026-12-27T09:07:00"), "en", now)).toBe("09:07");
    expect(listTime(at("2026-12-26T09:07:00"), "ar", now)).toBe("أمس");
    expect(listTime(at("2026-12-23T09:07:00"), "en", now)).toBe("Wednesday");
    expect(listTime(at("2026-12-20T09:07:00"), "en", now)).toBe("20/12/26");
  });
});

describe("firstUnread", () => {
  const m = (id: number, author_id: number, notice = false) => ({ id, author_id, notice: notice ? ({ kind: "pin", message_id: 1 } as const) : undefined });
  const list = [m(1, 2), m(2, 1), m(3, 2), m(4, 3, true), m(5, 3)];
  it("counts the others' messages from the end, without the lines about pins", () => {
    expect(firstUnread(list, 1, 1)).toBe(5);
    expect(firstUnread(list, 2, 1)).toBe(3);
  });
  it("none when all is read, nor when more wait than are loaded: the first of them isn't here", () => {
    expect(firstUnread(list, 0, 1)).toBeUndefined();
    expect(firstUnread(list, 40, 1)).toBeUndefined();
  });
});

describe("onTop", () => {
  const list = ["p-1", "d-1", "g-1"].map((key) => ({ key }));
  it("the chats put on top come first, in their order; one that is gone is skipped", () => {
    expect(onTop(list, ["g-1", "t-9", "d-1"]).map((c) => c.key)).toEqual(["g-1", "d-1", "p-1"]);
    expect(onTop(list, [])).toBe(list);
  });
});

describe("canForwardTo", () => {
  const people = new Map([{ id: 1, role: "employee" }, { id: 2, role: "employee" }, { id: 9, role: "ceo" }].map((u) => [u.id, u as User]));
  const chat = (o: Partial<Conversation>) => ({ key: "d-1", kind: "direct", title: "", member_ids: [1, 2], unread: 0, ...o }) as Conversation;
  const me = people.get(1)!;
  it("not to the CEO before the CEO wrote, nor to a channel one only reads", () => {
    expect(canForwardTo(me, chat({}), people)).toBe(true);
    expect(canForwardTo(me, chat({ member_ids: [1, 9] }), people)).toBe(false);
    expect(canForwardTo(me, chat({ kind: "broadcast", created_by: 2, admin_ids: [] }), people)).toBe(false);
    expect(canForwardTo(me, chat({ kind: "broadcast", created_by: 2, admin_ids: [1] }), people)).toBe(true);
  });
});

describe("oursWith", () => {
  const chat = (o: Partial<Conversation>) => ({ key: "d-1", kind: "direct", title: "", member_ids: [1, 9], unread: 0, last_message: {}, ...o }) as Conversation;
  it("finds the private chat with someone, once something is written in it", () => {
    const group = chat({ key: "g-1", kind: "group" }), other = chat({ key: "d-2", member_ids: [1, 2] });
    expect(oursWith([group, other, chat({})], 9)?.key).toBe("d-1");
    expect(oursWith([group, other], 9)).toBeUndefined();
    expect(oursWith([chat({ last_message: undefined })], 9)).toBeUndefined();
  });
});
