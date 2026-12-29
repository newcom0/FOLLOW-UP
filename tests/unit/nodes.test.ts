import { describe, expect, it } from "vitest";
import { cardSpot, crossings, dots, fan, plan, shapeFor, type Field, type Place, type Shape, type Way } from "@/shared/ui/nodes/layout";
import { armOf, DOTS, dotAt, look, mover, rest, ringAt, step } from "@/shared/ui/nodes/motion";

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

// Yasser, 29 December 2026: "the priority ones should be on top and organised".
describe("the first ones that belong together", () => {
  const rooms: [string, Way, Field, number][] = [
    ["a wide computer", "left", { x0: -1500, x1: 106, y0: -457, y1: 457 }, 1920],
    ["a laptop", "right", { x0: -106, x1: 946, y0: -300, y1: 300 }, 1366],
  ];
  for (const [name, way, field, w] of rooms)
    for (const [n, top] of [[4, 1], [8, 2], [13, 3], [13, 5], [5, 5]] as const)
      it(`${top} of ${n} on ${name}: one straight row over all the others, one size, evenly apart`, () => {
        const s = shapeFor(n, w, false);
        const all = fan(weights(n), field, s, way, { top }).places;
        const row = all.filter((p) => p.fixed);
        // Where all of them are priorities, the last one is with the others: nothing is under the row then.
        expect(row).toHaveLength(Math.min(top, n - 1));
        expect(new Set(row.map((p) => Math.round(p.y))).size).toBe(1);
        expect(new Set(row.map((p) => p.r)).size).toBe(1);
        const steps = row.slice(1).map((p, i) => Math.round(Math.abs(p.x - row[i].x)));
        expect(new Set(steps).size).toBeLessThanOrEqual(1);
        for (const p of all) if (!p.fixed) expect(p.y).toBeGreaterThan(row[0].y);
        const boxes = all.map((p) => box(p, s));
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(Math.min(Math.min(a.r, b.r) - Math.max(a.l, b.l), Math.min(a.b, b.b) - Math.max(a.t, b.t))).toBeLessThan(1)));
      });
  it("on a phone, and beside a window, they only come first", () => {
    const s = shapeFor(6, 390, false);
    expect(fan(weights(6), { x0: -195, x1: 195, y0: -46, y1: 540 }, s, "down", { top: 2 }).places.some((p) => p.fixed)).toBe(false);
    expect(fan(weights(6), rooms[1][2], shapeFor(6, 1366, false), "right", { top: 2, lane: true }).places.some((p) => p.fixed)).toBe(false);
  });
});

describe("what an opened node holds", () => {
  // The room beside the hub on a wide computer, a laptop, a laptop with a window open, and under it on a phone.
  const rooms: [string, Way, Field, number][] = [
    ["a wide computer", "right", { x0: -110, x1: 1380, y0: -440, y1: 440 }, 1900],
    ["a laptop", "left", { x0: -960, x1: 110, y0: -300, y1: 300 }, 1366],
    ["a laptop with a window open", "right", { x0: -110, x1: 620, y0: -300, y1: 300 }, 900],
    ["a phone", "down", { x0: -195, x1: 195, y0: -46, y1: 540 }, 390],
  ];
  for (const [name, way, field, w] of rooms)
    for (const lane of way === "down" ? [false] : [false, true])
      for (const n of [1, 2, 3, 4, 5, 6, 7, 9, 12, 14])
        it(`${n} on ${name}${lane ? " beside its window" : ""}: nothing touches, no arm crosses a node`, () => {
          const s = shapeFor(n, w, false);
          const made = fan(weights(n), field, s, way, { lane });
          expect(made.places).toHaveLength(n);
          const boxes = made.places.map((p) => box(p, s));
          boxes.forEach((a, i) => {
            expect(a.l).toBeGreaterThanOrEqual(made.field.x0);
            expect(a.r).toBeLessThanOrEqual(made.field.x1);
            expect(a.t).toBeGreaterThanOrEqual(made.field.y0);
            expect(a.b).toBeLessThanOrEqual(made.field.y1);
            boxes.slice(i + 1).forEach((b) => expect(Math.min(a.r - b.l, b.r - a.l, a.b - b.t, b.b - a.t)).toBeLessThanOrEqual(0));
            const p = made.places[i];
            const d = Math.hypot(p.x, p.y);
            expect(d - p.r - s.hub).toBeGreaterThan(s.arm - 2);
            made.places.forEach((q, j) => {
              if (j === i) return;
              const along = (q.x * p.x + q.y * p.y) / d;
              if (along > 0 && along < d) expect(Math.abs(q.x * p.y - q.y * p.x) / d).toBeGreaterThan(q.r);
            });
            // The line to the window is free.
            if (lane && p.x * (way === "left" ? -1 : 1) > 0) expect(Math.min(a.b, -a.t)).toBeLessThan(-15);
          });
          // A page of them stays readable: the camera steps back a little at most.
          expect((made.field.y1 - made.field.y0) / (field.y1 - field.y0)).toBeLessThan(n <= 9 ? 1.3 : 1.75);
        });

  it("on a computer no arm runs through another node's name, up to nine of them (and twelve on a wide one)", () => {
    for (const [name, way, field, w] of rooms.slice(0, 3))
      for (let n = 1; n <= (name === "a wide computer" ? 12 : 9); n++) {
        const s = shapeFor(n, w, false);
        expect(crossings(fan(weights(n), field, s, way).places, s), `${n} on ${name}`).toBe(0);
      }
  });

  it("on a phone no arm runs through a name, up to seven of them", () => {
    for (const w of [360, 390, 430])
      for (let n = 1; n <= 7; n++) {
        const s = shapeFor(n, w, false);
        const made = fan(weights(n), { x0: -w / 2, x1: w / 2, y0: -46, y1: 540 }, s, "down", { mirror: true });
        expect(crossings(made.places, s), `${n} on ${w}`).toBe(0);
        // All of them without scrolling, the first at the reading side (the right in Arabic).
        expect(made.field.y1).toBe(540);
        if (n > 1) expect(made.places[0].x).toBeGreaterThan(0);
      }
  });

  it("with their own small circles (who is online, with their projects): apart, and the ones without any nearer", () => {
    for (const [name, way, field, w] of rooms.slice(0, 2))
      for (const kids of [[4, 0, 1, 1, 2, 0, 1, 0], [1, 1, 1, 1, 1, 1, 1, 0], [0, 0, 0, 1, 0, 0, 0, 0], [3, 0], [1, 2, 0]]) {
        const s = shapeFor(kids.length, w, false);
        const made = fan(weights(kids.length), field, s, way, { kids, loose: true });
        const boxes = made.places.map((p) => box(p, s));
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(Math.min(a.r - b.l, b.r - a.l, a.b - b.t, b.b - a.t), `${kids} on ${name}`).toBeLessThanOrEqual(0)));
        // The first one without any stands between the hub and the others.
        const far = (i: number) => Math.abs(made.places[i].x);
        const without = kids.findIndex((n) => !n), withSome = kids.findIndex((n) => n);
        expect(far(without)).toBeLessThan(far(withSome));
      }
  });

  it("stand on the side away from where it came from, the first on top", () => {
    const s = shapeFor(5, 1366, false);
    const right = fan(weights(5), rooms[0][2], s, "right").places;
    expect(right.every((p) => p.x > -60)).toBe(true);
    expect(right[0].y).toBeLessThan(right[4].y);
    expect(fan(weights(5), rooms[1][2], s, "left").places.every((p) => p.x < 60)).toBe(true);
  });
  it("become small dots round it once you are further on, off the arm that leads there", () => {
    for (const n of [1, 5, 12]) {
      const all = dots(n, 32, "right");
      expect(all).toHaveLength(n);
      expect(all.every((p) => Math.hypot(p.x, p.y) < 60 && !(p.x > 0 && Math.abs(p.y) < 12))).toBe(true);
    }
  });
});

describe("the details beside a circle", () => {
  const field = { w: 1900, h: 900 }, card = { w: 300, h: 160 };
  const rect = (x: number, y: number, r = 60) => ({ l: x - r, r: x + r, t: y - r, b: y + r });
  const over = (at: { x: number; y: number }, q: ReturnType<typeof rect>) => at.x < q.r && at.x + card.w > q.l && at.y < q.b && at.y + card.h > q.t;

  it("stand inside the map and never on the circle itself, wherever it is", () => {
    for (const x of [70, 500, 950, 1830])
      for (const y of [70, 450, 830]) {
        const me = rect(x, y), at = cardSpot(card, me, [], field);
        expect(over(at, me)).toBe(false);
        expect(at.x).toBeGreaterThanOrEqual(8);
        expect(at.y).toBeGreaterThanOrEqual(8);
        expect(at.x + card.w).toBeLessThanOrEqual(field.w - 8);
        expect(at.y + card.h).toBeLessThanOrEqual(field.h - 8);
      }
  });

  it("go to the free side when a neighbour stands on the other", () => {
    const me = rect(950, 450), right = rect(1180, 450), at = cardSpot(card, me, [right], field);
    expect(over(at, right)).toBe(false);
    expect(over(at, me)).toBe(false);
  });
});

describe("the camera", () => {
  it("goes to its place without passing it, then stops", () => {
    const eye = { x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0 };
    let far = 0, moves = true;
    for (let t = 0; t < 3 && moves; t += 1 / 60) {
      moves = look(eye, { x: 400, y: -60, z: 0.8 }, 1 / 60);
      far = Math.max(far, eye.x);
    }
    expect(moves).toBe(false);
    expect(far).toBeLessThan(401);
    expect(eye).toMatchObject({ x: 400, y: -60, z: 0.8 });
  });
});

describe("how the nodes move", () => {
  const run = (all: ReturnType<typeof mover>[], from: number, seconds: number) => {
    for (let t = from; t < from + seconds; t += 1 / 60) step(all, 1 / 60);
  };
  it("shoot out of the hub, go a little too far, and stay near their places", () => {
    const m = mover(200, 0, 30, 0.1);
    let far = 0;
    for (let t = 0; t < 2.5; t += 1 / 60) {
      step([m], 1 / 60);
      far = Math.max(far, m.x);
    }
    expect(far).toBeGreaterThan(205);
    expect(Math.hypot(m.x - 200, m.y)).toBeLessThan(12);
  });
  it("then stand still: nothing moves them but a hand on them", () => {
    const all = [mover(200, 0, 30, 0), mover(-120, 90, 26, 0.05)];
    run(all, 0, 4);
    const was = all.map((m) => [m.x, m.y]);
    run(all, 4, 3);
    all.forEach((m, i) => expect(Math.hypot(m.x - was[i][0], m.y - was[i][1])).toBeLessThan(0.05));
  });
  it("one pulled away springs back", () => {
    const m = mover(200, 0, 30, 0);
    rest([m]);
    Object.assign(m, { held: true, x: 420, y: 180 });
    step([m], 0.05);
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
