import { describe, expect, it } from "vitest";
import { columnAge, movedBy } from "@/features/tasks/rules";
import { ageText } from "@/features/tasks/components/column-time";

const made = "2026-12-10T08:00:00.000Z";

describe("who moved a task to its column", () => {
  it("is the person of the latest move", () => {
    expect(movedBy({ created_at: made, created_by: 2, moved_at: "2026-12-12T09:00:00.000Z", moved_by: 5 })).toBe(5);
  });
  it("is who made it, for a task that never moved", () => {
    expect(movedBy({ created_at: made, created_by: 2, moved_at: made })).toBe(2);
    expect(movedBy({ created_at: made, created_by: 2 })).toBe(2);
  });
  it("is unknown when it moved but an older server doesn't say who", () => {
    expect(movedBy({ created_at: made, created_by: 2, moved_at: "2026-12-12T09:00:00.000Z" })).toBeUndefined();
  });
});

describe("how long a task has been in its column", () => {
  const now = new Date("2026-12-13T12:30:00.000Z");
  it("cuts the time into days, hours and minutes", () => {
    expect(columnAge("2026-12-10T08:00:00.000Z", now)).toEqual({ days: 3, hours: 4, minutes: 30 });
  });
  it("is never below zero (a clock a little behind the server)", () => {
    expect(columnAge("2026-12-13T12:35:00.000Z", now)).toEqual({ days: 0, hours: 0, minutes: 0 });
  });
  it("says it in short words, in Arabic and English", () => {
    expect(ageText({ days: 3, hours: 4, minutes: 30 }, "en")).toBe("3 d 4 h");
    expect(ageText({ days: 3, hours: 4, minutes: 30 }, "ar")).toBe("3 أيام و4 ساعات");
    expect(ageText({ days: 2, hours: 0, minutes: 5 }, "ar")).toBe("يومين");
    expect(ageText({ days: 9, hours: 5, minutes: 0 }, "en")).toBe("9 d");
    expect(ageText({ days: 0, hours: 1, minutes: 20 }, "ar")).toBe("ساعة واحدة");
    expect(ageText({ days: 0, hours: 0, minutes: 7 }, "en")).toBe("7 min");
    expect(ageText({ days: 0, hours: 0, minutes: 0 }, "ar")).toBe("أقل من دقيقة");
  });
});
