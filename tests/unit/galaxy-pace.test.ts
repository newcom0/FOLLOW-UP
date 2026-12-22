import { describe, expect, it } from "vitest";
import { createPace, LEVELS } from "@/shared/ui/galaxy/pace";

/** Runs a screen for `ms`: the time between frames depends on the level. Says how many frames were drawn. */
function run(pace: ReturnType<typeof createPace>, ms: number, frame: (level: number) => number, from = 0, busy = false) {
  let now = from, drawn = 0, frames = 0;
  while (now < from + ms) {
    now += frame(pace.level);
    frames++;
    if (pace.next(now, busy).draw) drawn++;
  }
  return { now, drawn, frames };
}

describe("how much of the galaxy a device draws", () => {
  it("a fast screen keeps the full picture; a 144 Hz one draws every other frame, all of them in flight", () => {
    const pace = createPace();
    const idle = run(pace, 6000, () => 1000 / 144);
    expect(pace.level).toBe(0);
    expect(idle.drawn / idle.frames).toBeCloseTo(0.5, 1);
    const flying = run(pace, 1000, () => 1000 / 144, idle.now, true);
    expect(flying.drawn).toBe(flying.frames);
  });

  it("a 60 Hz screen draws every frame", () => {
    const r = run(createPace(), 3000, () => 1000 / 60);
    expect(r.drawn).toBe(r.frames);
  });

  it("a slow device steps down until it is smooth, and stays there", () => {
    const pace = createPace();
    run(pace, 15000, (l) => [50, 35, 17, 17][l]);
    expect(pace.level).toBe(2);
  });

  it("the page's loading and one busy moment change nothing", () => {
    const pace = createPace();
    const a = run(pace, 1400, () => 90);
    const b = run(pace, 3000, () => 16, a.now);
    const c = run(pace, 750, () => 60, b.now);
    run(pace, 3000, () => 16, c.now);
    expect(pace.level).toBe(0);
  });

  it("when nothing helps (a 30 Hz screen) the full picture comes back and stays", () => {
    const pace = createPace();
    const a = run(pace, 20000, () => 33.3);
    expect(pace.level).toBe(0);
    run(pace, 10000, () => 33.3, a.now);
    expect(pace.level).toBe(0);
  });

  it("a hidden tab is not a slow frame", () => {
    const pace = createPace();
    const a = run(pace, 4000, () => 16);
    run(pace, 60000, () => 20000, a.now);
    expect(pace.level).toBe(0);
  });

  it("starts at the level kept from the page before, within the list", () => {
    expect(createPace(2).level).toBe(2);
    expect(createPace(99).level).toBe(LEVELS.length - 1);
  });
});
