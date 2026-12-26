import { describe, expect, it } from "vitest";
import { onRing, openingNodes, ringRound, turnFor } from "@/features/auth/ink/layout";

// The ink of the sign-in page: where the node goes and what the ink starts from (src/features/auth/ink/layout.ts).
const SCREENS = [
  { name: "a big screen", w: 1920, h: 945, middle: { x: 512, y: 250, w: 896, h: 470 } },
  { name: "a laptop", w: 1366, h: 650, middle: { x: 235, y: 90, w: 896, h: 460 } },
  { name: "a phone", w: 390, h: 844, middle: { x: 16, y: 140, w: 358, h: 960 } },
];

describe("the way the node goes round the form", () => {
  it.each(SCREENS)("stays on $name all the way round", ({ w, h, middle }) => {
    const ring = ringRound(middle, w, h);
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const at = onRing(ring, a);
      expect(at.x).toBeGreaterThanOrEqual(0);
      expect(at.x).toBeLessThanOrEqual(w);
      expect(at.y).toBeGreaterThan(0);
      expect(at.y).toBeLessThan(h);
    }
  });

  it("passes outside the words where the screen has room for it", () => {
    const { w, h, middle } = SCREENS[0];
    const ring = ringRound(middle, w, h);
    expect(ring.x - ring.rx).toBeLessThan(middle.x);
    expect(ring.y - ring.ry).toBeLessThan(middle.y);
  });

  it("covers the same way in the same time on the flat and on the round part", () => {
    const ring = { x: 0, y: 0, rx: 600, ry: 200 };
    for (const a of [0, 0.4, Math.PI / 2]) {
      const from = onRing(ring, a);
      const to = onRing(ring, a + turnFor(ring, a, 5));
      expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeCloseTo(5, 0);
    }
  });
});

describe("the circles the ink starts from", () => {
  it("are the same on every visit, fewer on a phone", () => {
    expect(openingNodes(1920, 945)).toEqual(openingNodes(1920, 945));
    expect(openingNodes(390, 844).length).toBeLessThan(openingNodes(1920, 945).length);
  });

  it.each(SCREENS)("show on $name, at least in part", ({ w, h }) => {
    for (const n of openingNodes(w, h)) {
      expect(n.x + n.r).toBeGreaterThan(0);
      expect(n.x - n.r).toBeLessThan(w);
      expect(n.y + n.r).toBeGreaterThan(0);
      expect(n.y - n.r).toBeLessThan(h);
    }
  });
});
