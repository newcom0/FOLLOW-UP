import { describe, expect, it } from "vitest";
import { localDay, startsDay } from "@/features/chat/rules";
import { arN, enN, W } from "@/shared/lib/count-words";

// Broadcast channels look like Telegram's channels (15 December 2026): a date pill above each day's first post, and the
// header counts subscribers.
describe("channel posts", () => {
  it("the day of a post is the reader's own day", () => {
    const at = new Date(2026, 11, 15, 23, 50).toISOString(); // 23:50 on 15 December, in this computer's time zone
    expect(localDay(at)).toBe("2026-12-15");
  });

  it("a date pill above the first post, and above the first post of each new day only", () => {
    const at = (d: number, h: number) => ({ created_at: new Date(2026, 11, d, h).toISOString() });
    expect(startsDay(undefined, at(14, 9))).toBe(true);
    expect(startsDay(at(14, 9), at(14, 22))).toBe(false);
    expect(startsDay(at(14, 22), at(15, 0))).toBe(true);
  });

  it("counts subscribers in Arabic and English", () => {
    expect([1, 2, 3, 11].map((n) => arN(n, W.subscriber))).toEqual(["مشترك واحد", "مشتركان", "3 مشتركين", "11 مشتركاً"]);
    expect([1, 5].map((n) => enN(n, W.subscriber))).toEqual(["1 subscriber", "5 subscribers"]);
  });
});
