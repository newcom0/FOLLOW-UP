// The time in the middle of a chat, like Instagram (Yasser, 19 December 2026): above the first message, after an
// hour's pause, and on a new day.
import { describe, expect, it } from "vitest";
import { BREAK_MS, timeBreak } from "@/features/chat/rules";

const at = (iso: string) => ({ created_at: iso });

describe("timeBreak", () => {
  it("shows the time above the first message", () => {
    expect(timeBreak(undefined, at("2026-12-19T10:00:00"))).toBe(true);
  });
  it("not between messages a few minutes apart", () => {
    expect(timeBreak(at("2026-12-19T10:00:00"), at("2026-12-19T10:20:00"))).toBe(false);
  });
  it("after an hour's pause", () => {
    const later = new Date(new Date("2026-12-19T10:00:00").getTime() + BREAK_MS).toISOString();
    expect(timeBreak(at("2026-12-19T10:00:00"), at(later))).toBe(true);
  });
  it("on a new day, even a short while later", () => {
    expect(timeBreak(at("2026-12-19T23:50:00"), at("2026-12-20T00:05:00"))).toBe(true);
  });
});
