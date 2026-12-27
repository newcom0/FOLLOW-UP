// Forwarding messages and searching in one chat, like Telegram (27 December 2026, TSK-1463; docs/backend.md 11h).
import { beforeEach, describe, expect, it } from "vitest";
import { CHAT_LIMITS } from "@/features/chat/rules";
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
const { attachmentsMock } = await import("@/features/attachments/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin, 9 viewer. Group 1: 3, 1, 2, 4.
// Broadcast 1: owner 1, admin 3, members 2, 4.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
/** A message with a file, as the site sends one: the message first, then its file. */
const sendFile = async (body: string, name: string) => {
  const m = await api.send("t-1", { body });
  const file = await attachmentsMock.upload({ type: "message", id: m.id }, new File(["x"], name, { type: "text/plain" }));
  return { ...m, files: [file] };
};
const inChat = async (key: string) => (await api.messages(key as never)).filter((m) => !m.notice);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("forwarding", () => {
  it("makes new messages by the person who forwards, with the first writer's name, in their first order", async () => {
    as(4);
    const from = (await inChat("g-1")).slice(0, 2);
    const made = await api.forward(from.map((m) => m.id).reverse(), "t-1");
    expect(made.map((m) => m.body)).toEqual(from.map((m) => m.body));
    expect(made.map((m) => m.author_id)).toEqual([4, 4]);
    expect(made.map((m) => m.forwarded)).toEqual(from.map((m) => ({ author_id: m.author_id })));
    expect(made.every((m) => !m.reactions && !m.reply_to && !m.mentions.length)).toBe(true);
    expect((await inChat("t-1")).slice(-2).map((m) => m.id)).toEqual(made.map((m) => m.id));
  });

  it("keeps the first writer when a forwarded message is forwarded again, and it can't be edited", async () => {
    as(4);
    const first = (await inChat("g-1")).find((m) => m.author_id !== 4)!;
    const [once] = await api.forward([first.id], "t-1");
    const [twice] = await api.forward([once.id], "p-1");
    expect(twice.forwarded).toEqual({ author_id: first.author_id });
    expect((await fails(api.editMessage(twice.id, "نص آخر")))?.status).toBe(403);
  });

  it("copies the files, so the copy stays whole", async () => {
    as(4);
    const sent = await sendFile("الملف", "خطة.txt");
    const [copy] = await api.forward([sent.id], "p-1");
    expect(copy.files.map((f) => f.name)).toEqual(["خطة.txt"]);
    expect(copy.files[0].id).not.toBe(sent.files[0].id);
  });

  it("is all or nothing, and needs the right to write there and to read each message", async () => {
    as(4);
    const mine = await api.send("t-1", { body: "أولى" });
    const gone = await api.send("t-1", { body: "ثانية" });
    await api.deleteMessage(gone.id);
    const before = (await inChat("p-1")).length;
    expect((await fails(api.forward([mine.id, gone.id], "p-1")))?.status).toBe(422);
    expect((await inChat("p-1")).length).toBe(before);
    expect((await fails(api.forward([], "p-1")))?.status).toBe(422);
    expect((await fails(api.forward(Array.from({ length: CHAT_LIMITS.forward + 1 }, (_, i) => i + 1), "p-1")))?.status).toBe(422);
    // A channel this person only reads.
    expect((await fails(api.forward([mine.id], "b-1")))?.status).toBe(403);
    // Sara isn't in group 1.
    const secret = (await inChat("g-1"))[0];
    as(5);
    expect((await fails(api.forward([secret.id], "p-1")))?.status).toBe(404);
  });
});

describe("searching in one chat", () => {
  it("finds the words in the messages and the files' names, newest first, whatever the Arabic letter forms", async () => {
    as(4);
    await api.send("t-1", { body: "أحمد يراجع التقرير" });
    await api.send("t-1", { body: "تم" });
    await sendFile("", "تقرير احمد.txt");
    const found = await api.search("t-1", "احمد");
    expect(found.map((m) => m.body)).toEqual(["", "أحمد يراجع التقرير"]);
    expect(await api.search("t-1", "  ")).toEqual([]);
    expect(await api.search("p-1", "يراجع التقرير")).toEqual([]);
  });

  it("not in a chat one isn't in, nor what was deleted", async () => {
    as(4);
    const m = await api.send("t-1", { body: "كلمة سرّية جداً" });
    await api.deleteMessage(m.id);
    expect(await api.search("t-1", "سرّية")).toEqual([]);
    as(5);
    expect((await fails(api.search("g-1", "أي")))?.status).toBe(404);
  });

  it("the site is told what the server can do, in chats and in servers' channels", async () => {
    as(4);
    expect((await api.conversations())[0].can).toEqual(["forward", "search"]);
    expect((await api.servers())[0].channels[0].can).toEqual(["forward", "search"]);
  });
});
