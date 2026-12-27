// How the menu's mark goes from one page to the next, in each theme.
import { describe, expect, it } from "vitest";
import { CLOSED, GOES, LANDS, momentOf, OPENS, wayTime, type WayKey } from "@/shared/shell/menu-way";

const KEYS = Object.keys(GOES) as WayKey[];
const steps = Array.from({ length: 101 }, (_, i) => i / 100);

describe.each(KEYS)("the way of %s", (key) => {
  it("starts on the old page and ends exactly on the new one, up or down", () => {
    for (const [from, to] of [[40, 300], [300, 40]]) {
      expect(momentOf(key, from, to, 0)).toMatchObject({ y: from, open: 1, next: false });
      const end = momentOf(key, from, to, 1);
      expect(end.y).toBeCloseTo(to, 5);
      expect(end).toMatchObject({ open: 1, next: true });
    }
  });

  it("never leaves the menu's line: a spring passes its place only a little", () => {
    for (const u of steps) {
      expect(GOES[key](u)).toBeGreaterThanOrEqual(-0.001);
      expect(GOES[key](u)).toBeLessThan(1.25);
    }
  });

  it("has no jump in it", () => {
    for (let i = 1; i <= 400; i++) expect(Math.abs(GOES[key](i / 400) - GOES[key]((i - 1) / 400))).toBeLessThan(0.05);
  });

  it("travels closed: a name is never dragged along", () => {
    for (const p of steps.filter((p) => p > CLOSED && p < OPENS)) expect(momentOf(key, 0, 200, p).open).toBeCloseTo(0, 5);
    expect(LANDS).toBeGreaterThan(OPENS);
  });

  it("is over in about a second, however far the page is", () => {
    expect(wayTime(key, 30)).toBeGreaterThanOrEqual(400);
    expect(wayTime(key, 30)).toBeLessThan(wayTime(key, 500));
    expect(wayTime(key, 5000)).toBeLessThanOrEqual(1050);
  });
});

it("every theme has a way of its own", () => {
  const seen = KEYS.map((k) => steps.map((u) => GOES[k](u).toFixed(2)).join());
  expect(new Set(seen).size).toBe(KEYS.length);
});
