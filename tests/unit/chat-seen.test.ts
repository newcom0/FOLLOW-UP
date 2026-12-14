// Who has seen a special member's messages (docs/backend.md section 11e).
import { beforeEach, describe, expect, it } from "vitest";
import { seenBy } from "@/features/chat/rules";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const { setDbForTests, getDb } = await import("@/mock/db");
const { seed } = await import("@/mock/seed");
const { chatMock } = await import("@/features/chat/mock");
const signIn = (id: number) => store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user: getDb().users.find((u) => u.id === id) }));

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("seenBy", () => {
  it("a member has seen a message when the last one they read is it or a newer one", () => {
    const reads = [
      { user_id: 2, last_id: 17 },
      { user_id: 4, last_id: 12 },
      { user_id: 7, last_id: 0 },
    ];
    expect(seenBy(reads, 12)).toEqual({ seen: [2, 4], waiting: [7] });
    expect(seenBy(reads, 13)).toEqual({ seen: [2], waiting: [4, 7] });
    expect(seenBy([], 13)).toEqual({ seen: [], waiting: [] });
  });
});

describe("GET /chats/:key/reads (the demo backend)", () => {
  it("Sara (a special member) gets every other member of #general, without the CEO who isn't in the server", async () => {
    signIn(5);
    const reads = await chatMock.reads("c-1");
    expect(reads.map((r) => r.user_id).sort()).toEqual([2, 4, 6, 7]);
    expect(reads.find((r) => r.user_id === 7)?.last_id).toBe(0);
    expect(reads.find((r) => r.user_id === 2)?.last_id).toBe(17);
  });

  it("opening the chat moves your mark: Zainab reads it, then Sara sees her as having seen it", async () => {
    signIn(7);
    await chatMock.markRead("c-1");
    signIn(5);
    expect((await chatMock.reads("c-1")).find((r) => r.user_id === 7)?.last_id).toBe(17);
  });

  it("Zainab is not a special member: 403; and nobody gets a chat they aren't in (404)", async () => {
    signIn(7);
    await expect(chatMock.reads("c-1")).rejects.toMatchObject({ status: 403 });
    signIn(5);
    await expect(chatMock.reads("g-1")).rejects.toMatchObject({ status: 404 });
  });
});
