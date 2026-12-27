// The water of the Cyberpunk street: a touch spreads as a wave, and dies away.
import { describe, expect, it } from "vitest";
import { makeWater } from "@/shared/scenes/water";

const W = 1400, H = 95;
/** How steep the water is around a place (pixels). */
const steep = (water: ReturnType<typeof makeWater>, x: number, y: number) => {
  const i = Math.floor((x / W) * water.cols), j = Math.floor((y / H) * water.rows), at = (j * water.cols + i) * 2;
  return Math.hypot(water.slopes[at], water.slopes[at + 1]);
};
const run = (water: ReturnType<typeof makeWater>, seconds: number) => {
  let most = 0;
  for (let k = 0; k < seconds * 60; k++) {
    water.step(1 / 60);
    most = Math.max(most, steep(water, 900, 50));
  }
  return most;
};

describe("the water", () => {
  it("is still until something touches it", () => {
    const water = makeWater(W, H);
    run(water, 1);
    expect(water.life()).toBe(0);
  });

  it("a stone in the middle is felt 200 pixels away, a moment later and not at once", () => {
    const water = makeWater(W, H);
    water.push({ x: 700, y: 50 }, 34, 1.5);
    water.step(1 / 60);
    expect(steep(water, 900, 50)).toBeLessThan(0.0001);
    expect(run(water, 2)).toBeGreaterThan(0.005);
  });

  it("goes quiet again, and never grows, whatever is thrown in", () => {
    const water = makeWater(W, H);
    for (let k = 0; k < 40; k++) water.push({ x: (k * 137) % W, y: (k * 31) % H }, 34, 1.5);
    const start = water.life();
    run(water, 3);
    expect(water.life()).toBeLessThan(start);
    run(water, 9);
    expect(water.life()).toBeLessThan(start * 0.02);
  });

  it("a fast hand leaves one furrow, without gaps", () => {
    const water = makeWater(W, H);
    water.draw({ x: 300, y: 60 }, { x: 540, y: 60 }, 15, 0.3);
    water.step(1 / 60);
    for (let x = 310; x < 540; x += 20) expect(Math.max(steep(water, x, 56), steep(water, x, 64)), `${x}`).toBeGreaterThan(0.01);
  });

  it("a touch at the very edge, or outside, breaks nothing", () => {
    const water = makeWater(W, H);
    for (const at of [{ x: 0, y: 0 }, { x: W, y: H }, { x: -50, y: 400 }]) water.push(at, 34, 1.5);
    water.step(1 / 60);
    expect(water.slopes.every(Number.isFinite)).toBe(true);
  });
});
