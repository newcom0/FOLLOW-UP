import { describe, expect, it } from "vitest";
import { messageSummary, nudgeOf, nudgeRings, nudgeWord, withoutMark, type Conversation, type Message } from "@/features/chat";
import { NUDGE_EVERY_MS, NUDGE_FRESH_MS, NUDGE_MARK, nudgeBody, NUDGES } from "@/features/chat/nudge";
import { peopleToWrite } from "@/features/chat/rules";
import { chimeFor, DEFAULT_DEVICE_PREFS, newAlerts, seenNow } from "@/features/notifications/alerts";
import type { Role, User } from "@/shared/api/types";

const ar = (a: string) => a;
const en = (_: string, e: string) => e;
const NOW = new Date("2026-12-29T12:00:00Z").getTime();
const ME = 5, AHMED = 2;
const message = (body: string, more: Partial<Message> = {}): Message => ({ id: 9, chat: "d-1", author_id: AHMED, body, mentions: [], created_at: new Date(NOW - 2000).toISOString(), files: [], ...more });
const chat = (last: Message, more: Partial<Conversation> = {}): Conversation => ({ key: last.chat, kind: last.chat.startsWith("d-") ? "direct" : "project", title: "", member_ids: [AHMED, ME], unread: 1, last_message: last, ...more });

describe("what a nudge is", () => {
  it("one emoji and the unseen mark, in a private chat", () => {
    for (const { emoji } of NUDGES) expect(nudgeOf(message(nudgeBody(emoji)))).toBe(emoji);
    expect(nudgeOf(message(nudgeBody("🦊")))).toBe("🦊");
  });
  it("not an emoji someone typed, words, one passed on or deleted, nor in a chat of several people", () => {
    expect(nudgeOf(message("👋"))).toBeUndefined();
    expect(nudgeOf(message(`مرحباً${NUDGE_MARK}`))).toBeUndefined();
    expect(nudgeOf(message(NUDGE_MARK))).toBeUndefined();
    expect(nudgeOf(message(nudgeBody("👋"), { deleted: true }))).toBeUndefined();
    expect(nudgeOf(message(nudgeBody("👋"), { forwarded: { author_id: 6 } }))).toBeUndefined();
    expect(nudgeOf(message(nudgeBody("👋"), { chat: "p-1" }))).toBeUndefined();
  });
  it("it is read by its word, and the mark is in nothing people read", () => {
    expect([nudgeWord("⚠️", ar), nudgeWord("⚠️", en), nudgeWord("🦊", ar)]).toEqual(["انتباه", "Attention", "تنبيه"]);
    expect(messageSummary(message(nudgeBody("⚠️")), en)).toBe("Nudge ⚠️");
    expect(messageSummary(message(nudgeBody("⚠️"), { chat: "p-1" }), en)).toBe("⚠️");
    expect(withoutMark(nudgeBody("⚠️"))).toBe("⚠️");
  });
  it("rings while it is fresh, and not right after another", () => {
    const m = message(nudgeBody("⚠️"));
    expect(nudgeRings(m, NOW)).toBe(true);
    expect(nudgeRings(m, NOW, NOW - NUDGE_EVERY_MS + 1)).toBe(false);
    expect(nudgeRings(m, NOW, NOW - NUDGE_EVERY_MS)).toBe(true);
    expect(nudgeRings(m, NOW + NUDGE_FRESH_MS)).toBe(false);
  });
});

describe("whom it shakes", () => {
  const before = seenNow(null, [], [chat(message("مرحباً", { id: 1 }))]);
  const ctx = { me: ME, viewing: null, prefs: {}, device: DEFAULT_DEVICE_PREFS, rings: (m: Message) => nudgeRings(m, NOW) };
  const nudge = chat(message(nudgeBody("⚠️")));
  const kinds = (c: Conversation, more: Partial<typeof ctx> = {}) => newAlerts(before, null, [c], { ...ctx, ...more }).map((a) => a.type);

  it("the other person, also in the chat they are looking at, where it is read at once", () => {
    expect(newAlerts(before, null, [nudge], ctx)).toMatchObject([{ type: "nudge", tag: "chat-d-1", emoji: "⚠️" }]);
    expect(newAlerts(before, null, [{ ...nudge, unread: 0 }], { ...ctx, viewing: "d-1" })).toMatchObject([{ type: "nudge" }]);
  });
  it("not the one who sent it, nor in a muted chat, nor with chat messages off", () => {
    expect(kinds(nudge, { me: AHMED })).toEqual([]);
    expect(kinds({ ...nudge, muted: {} })).toEqual([]);
    expect(kinds(nudge, { device: { ...DEFAULT_DEVICE_PREFS, chat: false } })).toEqual([]);
    expect(kinds(nudge, { device: { ...DEFAULT_DEVICE_PREFS, on: false } })).toEqual([]);
  });
  it("one read on another device doesn't ring here, and one that comes late or too soon is a message like the others", () => {
    expect(kinds({ ...nudge, unread: 0 })).toEqual([]);
    expect(kinds(nudge, { rings: () => false })).toEqual(["chat"]);
  });
  it("has a sound of its own, unless sounds are off", () => {
    const alerts = newAlerts(before, null, [nudge], ctx);
    expect(chimeFor(alerts, DEFAULT_DEVICE_PREFS)).toBe("nudge");
    expect(chimeFor(alerts, { ...DEFAULT_DEVICE_PREFS, sound: false })).toBeNull();
    expect(chimeFor(alerts, { ...DEFAULT_DEVICE_PREFS, chatSound: false })).toBeNull();
  });
});

describe("the people a chat search offers", () => {
  const user = (id: number, name: string, role: Role = "employee", more: Partial<User> = {}): User => ({ id, name, name_en: `Person ${id}`, email: "", role, title: "", active: true, ...more });
  const people = new Map([user(ME, "سارة علي"), user(AHMED, "أحمد كريم", "pm"), user(1, "مريم", "ceo"), user(6, "علي حسين"), user(7, "علي سعيد", "employee", { active: false })].map((u) => [u.id, u]));
  const found = (q: string, me = ME, list: Conversation[] = []) => peopleToWrite(q, list, people, me).map((u) => u.id);
  it("whoever has that name, except oneself, a stopped account and someone with a chat already", () => {
    expect(found("علي")).toEqual([6]);
    expect(found("")).toEqual([]);
    expect(found("كريم")).toEqual([AHMED]);
    expect(found("كريم", ME, [chat(message("مرحباً"))])).toEqual([]);
  });
  it("the CEO only for who may write to them first", () => {
    expect(found("مريم")).toEqual([]);
    expect(found("سارة", 1)).toEqual([ME]);
  });
});
