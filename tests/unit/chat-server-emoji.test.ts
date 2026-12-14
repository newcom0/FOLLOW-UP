// A server's own emoji (docs/backend.md section 11d): names, ":name:" in messages and reactions, upload rules.
import { beforeEach, describe, expect, it } from "vitest";
import { customReaction, emojiChoices, emojiName, emojiQuery, onlyEmojiWith, SERVER_EMOJI, splitCustomEmoji } from "@/features/chat/rules";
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

// Server 1 has :تم:, :lgtm: and :قهوة:. Mustafa (4) is its moderator (may manage emoji); Sara (5) may not.
const as = (id: number) => {
  const user = getDb().users.find((u) => u.id === id)!;
  store.set("p3.session", JSON.stringify({ token: `demo-${id}`, user }));
};
const fails = (p: Promise<unknown>) => p.then(() => null, (e: ApiError) => e);
const png = (bytes = 10) => new Blob([new Uint8Array(bytes)], { type: "image/png" });
const names = new Set(["lgtm", "تم"]);

beforeEach(() => {
  store.clear();
  setDbForTests(seed());
});

describe("emoji rules", () => {
  it("names an emoji from its file like Discord", () => {
    expect(emojiName("Thumbs up.png")).toBe("Thumbs_up");
    expect(emojiName("party-parrot.gif")).toBe("party_parrot");
    expect(emojiName("قهوة الصباح.webp")).toBe("قهوة_الصباح");
    expect(emojiName("a.png")).toBe("");
    expect(emojiName("x".repeat(40))).toHaveLength(32);
  });

  it("finds :name: only for the server's emoji", () => {
    expect(splitCustomEmoji("تمام :lgtm: و :غير: و:تم:", names)).toEqual([{ text: "تمام " }, { name: "lgtm" }, { text: " و :غير: و" }, { name: "تم" }]);
    expect(splitCustomEmoji("10:30", names)).toEqual([{ text: "10:30" }]);
  });

  it("a message of one to three emoji (the server's too) is shown large", () => {
    expect(onlyEmojiWith(":lgtm:", names)).toBe(true);
    expect(onlyEmojiWith(":lgtm: 👍 :تم:", names)).toBe(true);
    expect(onlyEmojiWith(":lgtm: :lgtm: :lgtm: :lgtm:", names)).toBe(false);
    expect(onlyEmojiWith(":lgtm: تمام", names)).toBe(false);
    expect(onlyEmojiWith(":غير:", names)).toBe(false);
    expect(onlyEmojiWith("👍", names)).toBe(true);
  });

  it("suggests emoji after ':' and two or more letters typed, the ones starting with them first", () => {
    expect(emojiQuery("ok :lg", 6)).toBe("lg");
    expect(emojiQuery(":ت", 2)).toBe("ت");
    expect(emojiQuery("الساعة 10:3", 11)).toBeNull();
    expect(emojiQuery("ok :lgtm: ", 10)).toBeNull();
    const list = [{ name: "big_ok" }, { name: "ok" }, { name: "lgtm" }];
    expect(emojiChoices(list, "ok").map((e) => e.name)).toEqual(["ok", "big_ok"]);
    expect(emojiChoices(list, null)).toEqual([]);
    expect(customReaction(":lgtm:")).toBe("lgtm");
    expect(customReaction("👍")).toBeUndefined();
  });
});

describe("emoji in the demo backend", () => {
  it("every member gets the server's emoji with the server", async () => {
    as(5);
    const s = (await api.servers()).find((x) => x.id === 1)!;
    expect(s.emoji.map((e) => e.name)).toEqual(["تم", "lgtm", "قهوة"]);
    expect(s.my_permissions).not.toContain("manage_emoji");
  });

  it("the moderator uploads one; a name taken, a bad name, a wrong type or a big file are refused", async () => {
    as(5);
    expect((await fails(api.addEmoji(1, png(), "حلو")))?.status).toBe(403);
    as(4);
    const e = await api.addEmoji(1, png(), "حلو");
    expect(e).toMatchObject({ name: "حلو", by: 4 });
    expect(e.url.startsWith("data:image/png;base64,")).toBe(true);
    expect((await fails(api.addEmoji(1, png(), "LGTM")))?.status).toBe(422);
    expect((await fails(api.addEmoji(1, png(), "a b")))?.status).toBe(422);
    expect((await fails(api.addEmoji(1, new Blob(["x"], { type: "image/svg+xml" }), "svg_one")))?.status).toBe(422);
    expect((await fails(api.addEmoji(1, png(SERVER_EMOJI.bytes + 1), "big_one")))?.status).toBe(422);
  });

  it("at most 50 per server", async () => {
    as(2);
    const db = getDb();
    for (let i = db.server_emoji.length; i < SERVER_EMOJI.max; i++) db.server_emoji.push({ id: 100 + i, server_id: 1, name: `e_${i}`, url: "x", by: 2, at: "2026-12-01T10:00:00Z" });
    expect((await fails(api.addEmoji(1, png(), "one_more")))?.status).toBe(422);
  });

  it("reactions use the server's emoji in its channels only; renaming keeps them; a deleted one stays as text", async () => {
    as(5);
    const m = await api.send("c-1", { body: "جاهز" });
    expect((await api.react(m.id, ":lgtm:")).reactions).toEqual([{ emoji: ":lgtm:", user_ids: [5] }]);
    expect((await fails(api.react(m.id, ":غير_موجود:")))?.status).toBe(422);
    const other = await api.send("g-1", { body: "x" }).catch(() => null);
    if (other) expect((await fails(api.react(other.id, ":lgtm:")))?.status).toBe(422);
    as(4);
    await api.renameEmoji(2, "looks_good");
    expect(getDb().messages.find((x) => x.id === m.id)?.reactions).toEqual([{ emoji: ":looks_good:", user_ids: [5] }]);
    expect((await fails(api.renameEmoji(2, "تم")))?.status).toBe(422);
    await api.deleteEmoji(2);
    expect(getDb().server_emoji.map((e) => e.name)).toEqual(["تم", "قهوة"]);
    as(2);
    const log = await api.serverAudit(1);
    expect(log.slice(0, 2).map((e) => [e.action, e.target])).toEqual([
      ["emoji_deleted", ":looks_good:"],
      ["emoji_updated", ":lgtm: → :looks_good:"],
    ]);
  });

  it("deleting the server deletes its emoji", async () => {
    as(2);
    await api.deleteServer(1);
    expect(getDb().server_emoji).toEqual([]);
  });
});
