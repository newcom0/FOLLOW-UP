// The board of the day (features/glance): what its tiles count, and how many pages go in the pill of its menu.
import { describe, expect, it } from "vitest";
import { monthGone, onWheel, strength, week, weeksOf } from "@/features/glance/day";
import { NAV } from "@/shared/lib/access";
import { howManyFit } from "@/shared/shell/fits";
import { forPhone, inGroups, oftenFirst } from "@/shared/shell/menu-groups";

describe("the board of the day", () => {
  it("the month: how much of its days is gone, today counted", () => {
    expect(monthGone(new Date(2026, 11, 31))).toBe(1);
    expect(monthGone(new Date(2026, 1, 14))).toBe(0.5);
  });

  it("the week: seven days from the first, over the end of the year; what is outside is not counted", () => {
    const days = week(["2026-12-30", "2026-12-30", "2027-01-05", "2027-01-06", "2026-12-29", undefined], "2026-12-30");
    expect(days.map((d) => d.date)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05"]);
    expect(days.map((d) => d.count)).toEqual([2, 0, 0, 0, 0, 0, 1]);
  });

  it("the last weeks: columns from Sunday to Saturday, the last one is this week, and days to come are empty", () => {
    // 30 December 2026 is a Wednesday.
    const weeks = weeksOf(["2026-12-30", "2026-12-20", "2026-12-20", "2026-01-01"], "2026-12-30", 3);
    expect(weeks).toHaveLength(3);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0][0]).toEqual({ date: "2026-12-13", count: 0 });
    expect(weeks[1][0]).toEqual({ date: "2026-12-20", count: 2 });
    expect(weeks[2][3]).toEqual({ date: "2026-12-30", count: 1 });
    expect(weeks[2].slice(4)).toEqual([null, null, null]);
  });

  it("a day's light: none, then four steps up to the busiest day", () => {
    expect([0, 1, 4, 5, 8].map((n) => strength(n, 8))).toEqual([0, 1, 2, 3, 4]);
    expect(strength(1, 1)).toBe(4);
  });

  it("the wheel: the first arm is up, the next ones go round clockwise", () => {
    const at = (i: number) => onWheel(i, 4, 1);
    expect(at(0).y).toBeCloseTo(-1);
    expect(at(1).x).toBeCloseTo(1);
    expect(at(2).y).toBeCloseTo(1);
    expect(onWheel(1, 4, 0.5).x).toBeCloseTo(0.5);
  });

  it("the pill: as many pages as there is room for, at least one", () => {
    expect(howManyFit([100, 80, 80], 1000)).toBe(3);
    expect(howManyFit([100, 80, 80], 185)).toBe(2);
    expect(howManyFit([100, 80, 80], 40)).toBe(1);
  });

  it("the menus: every page once, those opened most often first", () => {
    const all = oftenFirst(NAV);
    expect([...all].sort((a, b) => a.key.localeCompare(b.key))).toEqual([...NAV].sort((a, b) => a.key.localeCompare(b.key)));
    expect(all.slice(0, 4)).toEqual(forPhone(NAV));
    expect(all.slice(0, 4).map((i) => i.key)).toEqual(["dashboard", "my-tasks", "projects", "chat"]);
    expect(inGroups(NAV).flatMap((g) => g.items)).toHaveLength(NAV.length);
  });
});
