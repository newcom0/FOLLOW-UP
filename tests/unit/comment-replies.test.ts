// Task comments: replies (one level), and edit or delete by the writer for one hour (shared/lib/edit-window.ts).
import { beforeEach, describe, expect, it } from "vitest";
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

const { tasksMock: tasks } = await import("@/features/tasks/mock");
const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");

// The demo people: 1 CEO, 2 PM, 3 M&E, 4 team leader, 5–7 employees, 8 admin.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const idOf = (code: string) => getDb().tasks.find((t) => t.code === code)!.id;
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
/** The kinds of the notifications made after the seed, for one person. */
const newFor = (userId: number, after = seedCount) => getDb().notifications.filter((n) => n.user_id === userId && n.id > after).map((n) => n.kind);
let seedCount = 0;

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
  seedCount = getDb().seq.notification;
});

const { withinEditWindow, editMinutesLeft } = await import("@/shared/lib/edit-window");
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

describe("the hour to change what you wrote", () => {
  it("is open for 60 minutes", () => {
    expect(withinEditWindow(minutesAgo(5))).toBe(true);
    expect(withinEditWindow(minutesAgo(59))).toBe(true);
    expect(withinEditWindow(minutesAgo(61))).toBe(false);
    expect(editMinutesLeft(minutesAgo(48))).toBe(12);
    expect(editMinutesLeft(minutesAgo(70))).toBe(0);
  });
});

describe("replies", () => {
  it("answer a comment of the same task, one level only, and the comment's writer hears it", async () => {
    as(5);
    const task = idOf("TSK-109");
    const first = await tasks.addComment(task, "سؤال عن التصميم");
    as(4);
    const reply = await tasks.addComment(task, "جوابي", [], first.id);
    expect(reply.parent_id).toBe(first.id);
    expect(newFor(5)).toContain("task_comment");
    expect((await fails(tasks.addComment(task, "رد على رد", [], reply.id)))?.status).toBe(422);
    expect((await fails(tasks.addComment(idOf("TSK-121"), "مهمة أخرى", [], first.id)))?.status).toBe(422);
  });
});

describe("edit and delete", () => {
  it("the writer edits within the hour; then it is marked edited", async () => {
    as(5);
    const c = await tasks.addComment(idOf("TSK-109"), "نص أول");
    const edited = await tasks.editComment(c.id, "نص معدّل");
    expect(edited.body).toBe("نص معدّل");
    expect(edited.edited_at).toBeTruthy();
  });

  it("nobody else may, and nobody after the hour", async () => {
    as(5);
    const c = await tasks.addComment(idOf("TSK-109"), "نص");
    as(2);
    expect((await fails(tasks.editComment(c.id, "تغيير")))?.status).toBe(403);
    expect((await fails(tasks.deleteComment(c.id)))?.status).toBe(403);
    as(5);
    getDb().comments.find((x) => x.id === c.id)!.created_at = minutesAgo(61);
    expect((await fails(tasks.editComment(c.id, "متأخر")))?.status).toBe(403);
    expect((await fails(tasks.deleteComment(c.id)))?.status).toBe(403);
  });

  it("a comment with no replies goes; one with replies stays as deleted so its replies keep their place", async () => {
    as(5);
    const lone = await tasks.addComment(idOf("TSK-109"), "وحيد");
    await tasks.deleteComment(lone.id);
    expect(getDb().comments.some((x) => x.id === lone.id)).toBe(false);
    const parent = await tasks.addComment(idOf("TSK-109"), "له رد");
    as(4);
    await tasks.addComment(idOf("TSK-109"), "رد", [], parent.id);
    as(5);
    await tasks.deleteComment(parent.id);
    expect(getDb().comments.find((x) => x.id === parent.id)).toMatchObject({ deleted: true, body: "" });
    expect((await fails(tasks.addComment(idOf("TSK-109"), "رد جديد", [], parent.id)))?.status).toBe(422);
    expect((await fails(tasks.editComment(parent.id, "عودة")))?.status).toBe(404);
  });
});

const { chatMock: chat } = await import("@/features/chat/mock");

describe("chat messages: the writer's hour", () => {
  it("the writer edits and deletes for everyone within the hour, in a project chat too", async () => {
    as(5);
    const m = await chat.send("p-1", { body: "نص أول" });
    const edited = await chat.editMessage(m.id, "نص معدّل");
    expect(edited).toMatchObject({ body: "نص معدّل" });
    expect(edited.edited_at).toBeTruthy();
    const gone = await chat.deleteMessage(m.id);
    expect(gone).toMatchObject({ deleted: true, body: "" });
  });

  it("not someone else's, and not after the hour", async () => {
    as(5);
    const m = await chat.send("p-1", { body: "رسالة" });
    as(4);
    expect((await fails(chat.editMessage(m.id, "تغيير")))?.status).toBe(403);
    expect((await fails(chat.deleteMessage(m.id)))?.status).toBe(403);
    as(5);
    getDb().messages.find((x) => x.id === m.id)!.created_at = minutesAgo(61);
    expect((await fails(chat.editMessage(m.id, "متأخر")))?.status).toBe(403);
    expect((await fails(chat.deleteMessage(m.id)))?.status).toBe(403);
  });
});
