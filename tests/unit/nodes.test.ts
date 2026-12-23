import { describe, expect, it } from "vitest";
import { plan, shapeFor, type Place, type Shape } from "@/shared/ui/nodes/layout";
import { armOf, DOTS, dotAt, mover, rest, ringAt, step } from "@/shared/ui/nodes/motion";

const box = (p: Place, s: Shape) => {
  const half = Math.max(p.r, s.labelW / 2);
  return { l: p.x - half, r: p.x + half, t: p.y - p.r - (p.up ? s.labelH : 0), b: p.y + p.r + (p.up ? 0 : s.labelH) };
};
const weights = (n: number) => Array.from({ length: n }, (_, i) => ((i * 7) % 10) / 10);

describe("the nodes' places (the Nodes design)", () => {
  // A wide computer, a laptop, a tablet and a phone; from one node to a full page of them.
  for (const [w, h] of [[1900, 900], [1366, 616], [820, 900], [390, 640]] as const)
    for (const [home, plain] of [[true, false], [false, false], [false, true]])
      for (const n of home ? [5, 8, 12, 13] : [1, 2, 3, 4, 7, 12, 20, 25])
        it(`${n} ${home ? "pages at home" : plain ? "dots on a page" : "things on a page"} in ${w} × ${h}: nothing touches, nothing is cut`, () => {
          const s = shapeFor(n, w, home, plain);
          const made = plan(weights(n), { w, h }, s);
          expect(made.places).toHaveLength(n);
          const boxes = made.places.map((p) => box(p, s));
          boxes.forEach((a, i) => {
            expect(a.l).toBeGreaterThanOrEqual(-w / 2);
            expect(a.r).toBeLessThanOrEqual(w / 2);
            expect(a.t).toBeGreaterThanOrEqual(-made.h / 2);
            expect(a.b).toBeLessThanOrEqual(made.h / 2);
            boxes.slice(i + 1).forEach((b) => expect(Math.min(a.r - b.l, b.r - a.l, a.b - b.t, b.b - a.t)).toBeLessThanOrEqual(0));
            const p = made.places[i];
            const d = Math.hypot(p.x, p.y);
            // An arm that can be seen, and no other node on it.
            expect(d - p.r - s.hub).toBeGreaterThan(s.arm - 2);
            made.places.forEach((q, j) => {
              if (j === i) return;
              const along = (q.x * p.x + q.y * p.y) / d;
              if (along > 0 && along < d) expect(Math.abs(q.x * p.y - q.y * p.x) / d).toBeGreaterThan(q.r);
            });
            if (made.ring) expect(d + p.r).toBeLessThan(made.ring);
          });
        });

  it("fits the home's pages on one screen of a laptop and a phone", () => {
    expect(plan(weights(12), { w: 1366, h: 616 }, shapeFor(12, 1366, true)).h).toBe(616);
    expect(plan(weights(12), { w: 390, h: 640 }, shapeFor(12, 390, true)).h).toBeLessThanOrEqual(690);
  });

  it("is the same every time, and mirrored for Arabic", () => {
    const s = shapeFor(8, 1366, true);
    const one = plan(weights(8), { w: 1366, h: 616 }, s);
    expect(plan(weights(8), { w: 1366, h: 616 }, s)).toEqual(one);
    const other = plan(weights(8), { w: 1366, h: 616 }, s, true);
    expect(Math.sign(other.places[1].x)).toBe(-Math.sign(one.places[1].x));
  });
});

describe("how the nodes move", () => {
  const run = (all: ReturnType<typeof mover>[], from: number, seconds: number) => {
    for (let t = from; t < from + seconds; t += 1 / 60) step(all, t, 1 / 60);
  };
  it("shoot out of the hub, go a little too far, and stay near their places", () => {
    const m = mover(200, 0, 30, 0.1);
    let far = 0;
    for (let t = 0; t < 2.5; t += 1 / 60) {
      step([m], t, 1 / 60);
      far = Math.max(far, m.x);
    }
    expect(far).toBeGreaterThan(205);
    expect(Math.hypot(m.x - 200, m.y)).toBeLessThan(12);
  });
  it("one pulled away springs back", () => {
    const m = mover(200, 0, 30, 0);
    rest([m]);
    Object.assign(m, { held: true, x: 420, y: 180 });
    step([m], 0, 0.05);
    expect([m.x, m.y]).toEqual([420, 180]);
    m.held = false;
    run([m], 0, 3);
    expect(Math.hypot(m.x - 200, m.y)).toBeLessThan(12);
  });
});

describe("the arms", () => {
  it("are thick just out of the hub, thin at their place, and thinner when pulled", () => {
    const waist = (d: number) => armOf(70, d, 30, 230)!.waist;
    expect(armOf(70, 60, 30, 230)).toBeNull();
    expect(waist(115)).toBeGreaterThan(8);
    expect(waist(230)).toBeCloseTo(2.1, 0);
    expect(waist(420)).toBeLessThan(waist(230));
    // Its two flares never run into each other.
    for (let d = 100; d < 600; d += 20) {
      const a = armOf(70, d, 30, 230)!;
      expect(a.rootLen + a.tipLen).toBeLessThan(a.to - a.from);
    }
  });
  it("the dots fall into the hub, then the ring closes", () => {
    expect(DOTS.every((d) => dotAt(d, 0, 70))).toBe(true);
    expect(DOTS.every((d) => dotAt(d, 1.3, 70) === null)).toBe(true);
    expect([ringAt(0.5), ringAt(3)]).toEqual([0, 1]);
  });
});
