// The galaxy (shared/space): which planet a circle is, what is on the screen at each stop, and the camera on its way.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { axisOf, back, by, cameraOf, cameraOn, flip, join, LEVEL, long, lookOf, MID, placeAt, plus, seenAt, settled, skyOf, travel, tripAt, turnOf, wayOf, wideOf, type Flight, type Lens, type Stand, type Trip } from "@/shared/space/flight";
import { kindFor, KINDS, light, seedOf, TONED, type KindKey } from "@/shared/space/kinds";
import { airAt, airOf, FORMS, frameOf, LANDS, spotsOf } from "@/shared/space/lands";
import { aimed, farAt, HOLE, placeOf, voyage } from "@/shared/space/voyage";
import { groundShot, hubShot, leafShot, moonsOf, skyShot, type Frame, type Shot } from "@/shared/ui/nodes/free";

const wide: Frame = { w: 1920, h: 875, tall: false, mirror: false, side: 1, lane: 0, floor: 0, over: false };
const small: Frame = { ...wide, w: 1280, h: 650 }, phone: Frame = { ...wide, w: 390, h: 640, tall: true };
const lensOf = (f: Frame): Lens => ({ f: f.h / 2 / wideOf(f.w, f.h)[1], x: 0, y: 0 });
/** The way past so many planets, laid out as the map does it. */
const laid = (f: Frame, count: number) => {
  const shots = [hubShot(f, false, 0.3), ...Array.from({ length: count }, (_, i) => leafShot(f, i, seedOf(`n${i}`), 0))];
  const turn = ({ look: { yaw = 0, pitch = 0, roll, hole } }: Shot) => lookOf(hole ? aimed(hole[0] / f.w + 0.5, hole[1] / f.h + 0.5, roll, f.w, f.h) : { yaw, pitch, roll });
  const stands: Stand[] = shots.map((s, i) => ({ place: placeAt(lensOf(f), s.x, s.y, s.r), turn: turn(s), side: s.side, own: seedOf(`n${i}`) }));
  return { shots, way: wayOf(stands) };
};
const steps = (n: number, last = 1) => Array.from({ length: n + 1 }, (_, i) => (i / n) * last);

describe("the planets", () => {
  it("a circle is always the same planet, and those beside each other are different ones", () => {
    for (let tone = 0; tone < 6; tone++)
      for (const name of ["projects", "12", "chat", "متابعة"]) {
        const kind = kindFor(tone, name);
        expect(kindFor(tone, name)).toBe(kind);
        expect(TONED[tone]).toContain(kind);
      }
    const beside: KindKey[] = [];
    for (let i = 0; i < 12; i++) beside.push(kindFor(i % 6, `n${i}`, beside));
    expect(new Set(beside).size).toBe(12);
    // One's own world and the moon belong to nobody else.
    expect(TONED.flat()).not.toContain("home");
    expect(TONED.flat()).not.toContain("moon");
  });

  it("each has its five colours, from dark to light", () => {
    for (const [key, { ground }] of Object.entries(KINDS)) {
      const bright = ground.map((c) => light(c).reduce((a, b) => a + b, 0));
      expect(bright, key).toHaveLength(5);
      expect(bright[4], key).toBeGreaterThan(bright[0]);
    }
  });

  it("a name gives a number from 0 to 1, spread out", () => {
    const all = Array.from({ length: 200 }, (_, i) => seedOf(`node${i}`));
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...all)).toBeLessThan(1);
    for (let k = 0; k < 4; k++) expect(all.filter((v) => Math.floor(v * 4) === k).length).toBeGreaterThan(25);
  });
});

describe("what is on the screen at a stop", () => {
  it.each([["a computer", wide], ["a small one", small], ["with a window at its side", { ...wide, lane: 420 }], ["in Arabic", { ...wide, side: -1 as const, mirror: true }]])("%s: the planet stands beside its words, not on them", (_, f) => {
    const all = [hubShot(f, false, 0.2), hubShot(f, false, 0.8), ...Array.from({ length: 12 }, (_, i) => leafShot(f, i, seedOf(`${i}`), i % 4 === 3 ? 3 : 0))];
    for (const s of all) {
      const [from, to] = [s.tale.left - f.w / 2, s.tale.left + s.tale.width - f.w / 2];
      expect(from).toBeGreaterThan(-f.w / 2);
      expect(to).toBeLessThan(f.w / 2);
      // The horizon of the one we are low over goes away under the words.
      if (s.r > f.h) continue;
      expect(s.side > 0 ? s.x - s.r : from).toBeGreaterThan(s.side > 0 ? to - 24 : s.x + s.r - 24);
    }
  });

  it("the words are never where a window is", () => {
    for (const side of [1, -1] as const)
      for (let i = 0; i < 6; i++) {
        const { tale } = leafShot({ ...wide, lane: 500, side }, i, 0.4, 0);
        expect(side > 0 ? tale.left + tale.width : -tale.left).toBeLessThanOrEqual(side > 0 ? wide.w - 500 : -500);
      }
  });

  it("on a phone the planet is above and the words under it", () => {
    for (let i = 0; i < 6; i++) {
      const s = leafShot(phone, i, 0.5, 0);
      expect(s.tale.way).toBe("under");
      expect(s.y).toBeLessThan(0);
      expect(s.tale.left).toBeGreaterThanOrEqual(16);
    }
  });

  it("the next one is never as the last one was", () => {
    for (let i = 1; i < 12; i++) {
      const [a, b] = [leafShot(wide, i - 1, 0.5, 0), leafShot(wide, i, 0.5, 0)];
      expect(b.side).toBe(-a.side);
      expect(Math.abs(b.r - a.r)).toBeGreaterThan(20);
    }
  });

  it("the small ones round it stand outside of it, over the row of names", () => {
    for (const n of [2, 3, 4, 5]) {
      const shot = leafShot(wide, 3, 0.5, n);
      for (const { place, size } of moonsOf(wide, shot, n)) {
        expect(Math.hypot(place[0], place[1])).toBeGreaterThan(1 + size);
        expect(shot.y - place[1] * shot.r + size * shot.r).toBeLessThan(wide.h / 2 - 84);
      }
    }
  });
});

describe("the camera", () => {
  it("sees a planet where the picture wants it", () => {
    const lens = lensOf(wide);
    for (const [x, y, r] of [[0, 0, 100], [430, 26, 367], [-690, 220, 640], [380, 900, 1005]]) {
      const seen = seenAt(lens, { at: [0, 0, 0], turn: LEVEL }, placeAt(lens, x, y, r));
      expect(seen.ahead).toBe(true);
      for (const [is, wanted] of [[seen.x, x], [seen.y, y], [seen.r, r]]) expect(is).toBeCloseTo(wanted, 3);
    }
  });

  it("is turned so that the black hole is where the picture wants it", () => {
    for (const [x, y] of [[0.5, 0.3], [0.2, 0.25], [0.82, 0.2]]) {
      const at = farAt(lookOf(aimed(x, y, 0.1, 1920, 945)), HOLE)!, [w, h] = wideOf(1920, 945);
      expect(at[0] / w / 2 + 0.5).toBeCloseTo(x, 4);
      expect(0.5 - at[1] / h / 2).toBeCloseTo(y, 4);
    }
  });

  it("turns and turns back", () => {
    const turn = turnOf([0.3, -0.7, 0.2]);
    axisOf(turn).forEach((v, i) => expect(v).toBeCloseTo([0.3, -0.7, 0.2][i], 6));
    join(turn, flip(turn)).forEach((v, i) => expect(v).toBeCloseTo(LEVEL[i], 6));
    back(turn, by(turn, [1, 2, 3])).forEach((v, i) => expect(v).toBeCloseTo(i + 1, 6));
  });
});

describe("the way from one planet to the next", () => {
  it.each([["a computer", wide], ["a phone", phone]])("%s: one long shot, never into a planet", (_, f) => {
    const { way } = laid(f, 11), last = way.stops.length - 1;
    let was = cameraOn(way, 0);
    for (const s of steps(last * 120, last)) {
      const now = cameraOn(way, s);
      // No jump anywhere, in place or in where it looks.
      expect(long(plus(now.at, was.at, -1))).toBeLessThan(0.35);
      expect(long(axisOf(join(flip(was.turn), now.turn)))).toBeLessThan(0.08);
      for (const { ball } of way.stops) expect(long(plus(now.at, ball, -1))).toBeGreaterThan(1.2);
      was = now;
    }
  });

  it("at every stop its own planet is where the picture has it, and it is the only large one", () => {
    const { way, shots } = laid(wide, 11), lens = lensOf(wide);
    way.stops.forEach((stop, i) => {
      const own = seenAt(lens, stop.cam, stop.ball);
      expect(own.x).toBeCloseTo(shots[i].x, 2);
      expect(own.r).toBeCloseTo(shots[i].r, 2);
      const next = way.stops[i + 1] && seenAt(lens, stop.cam, way.stops[i + 1].ball);
      if (next?.ahead) expect(next.r).toBeLessThan(own.r);
    });
  });

  it("comes to rest at the next stop as soon as the hand went a little towards it", () => {
    // One notch of a wheel is a third of the way, on a screen that shows everything twice as large a sixth.
    for (const notch of [1 / 3, 2 / 9, 1 / 6]) {
      expect(settled(2 + notch, 1, 9)).toBe(3);
      expect(settled(2 - notch, -1, 9)).toBe(1);
    }
    expect(settled(2.03, 1, 9)).toBe(2);
    expect(settled(9.4, 1, 9)).toBe(9);
    expect(settled(-0.3, -1, 9)).toBe(0);
  });

  it("goes softly, does not swing past the stop, and gets there", () => {
    let s = 0, v = 0, most = 0, secs = 0, near = 0;
    while (secs < 6 && s !== 1) {
      [s, v] = travel(s, v, 1, 1 / 60);
      most = Math.max(most, s);
      secs += 1 / 60;
      if (!near && s > 0.98) near = secs;
    }
    expect(s).toBe(1);
    expect(most).toBeLessThan(1.01);
    // Calm, but nobody waits for it: what is left after that is not seen any more.
    expect(near).toBeGreaterThan(1.6);
    expect(near).toBeLessThan(2);
    expect(secs).toBeLessThan(3.6);
  });
});

describe("the flight into a planet and back out of it", () => {
  it.each(["into", "back"] as const)("%s: begins where we are, ends where it rests, and stays over the ground", (kind) => {
    const { way } = laid(wide, 4), [a, b] = [way.stops[1], way.stops[0]];
    // The same planet in both spaces.
    const from = { at: plus(b.ball, plus(a.cam.at, a.ball, -1)), turn: a.cam.turn };
    const flight: Omit<Flight, "at"> = { way: kind, secs: 2, from, to: b.cam, ball: b.ball };
    const all = steps(200).map((at) => cameraOf({ ...flight, at }));
    expect(long(plus(all[0].at, from.at, -1))).toBeLessThan(0.02);
    expect(long(plus(all.at(-1)!.at, b.cam.at, -1))).toBeLessThan(0.001);
    for (let i = 1; i < all.length; i++) {
      expect(long(plus(all[i].at, b.ball, -1))).toBeGreaterThan(1.2);
      expect(long(plus(all[i].at, all[i - 1].at, -1))).toBeLessThan(0.3);
    }
    // Near over its ground on the way.
    const nearest = Math.min(...all.map((c) => long(plus(c.at, b.ball, -1))));
    expect(nearest).toBeLessThan(Math.min(long(plus(from.at, b.ball, -1)), long(plus(b.cam.at, b.ball, -1))) + 0.01);
  });
});

describe("the scene behind the planets", () => {
  beforeEach(() => voyage.leave());

  it("a page is always at the same place in the clouds", () => {
    expect(placeOf("me/projects/12")).toEqual(placeOf("me/projects/12"));
    expect(placeOf("me/projects")).not.toEqual(placeOf("me/chat"));
  });

  it("is told where the camera is going to rest, once", () => {
    const heard = vi.fn(), off = voyage.on(heard), cam = { at: [1, 0, 2], turn: LEVEL };
    voyage.rest("me/chat", cam, [0, 0, 0]);
    voyage.rest("me/chat", { ...cam }, [0, 0, 0]);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(voyage.path()).toBe("me/chat");
    voyage.rest("me/chat", { at: [4, 0, 2], turn: LEVEL }, [0, 0, 0]);
    expect(heard).toHaveBeenCalledTimes(2);
    off();
    voyage.rest("me", cam, [0, 0, 0]);
    expect(heard).toHaveBeenCalledTimes(2);
  });
});

// "When I press on a planet take me inside it" (Yasser, 27 December 2026).
describe("down on a planet", () => {
  const kinds = Object.keys(KINDS) as KindKey[];
  /** The planets in the sky of a ground, laid out as the map does it. */
  const sky = (f: Frame, count: number, kind: KindKey = "ice") => {
    const shots = [groundShot(f), ...Array.from({ length: count }, (_, i) => skyShot(f, i, seedOf(`n${i}`), 0))], base = frameOf(LANDS[kind]);
    const stands: Stand[] = shots.map((s, i) => ({ place: placeAt(lensOf(f), s.x, s.y, s.r), turn: join(base, lookOf({ yaw: s.look.yaw ?? 0, pitch: 0.2, roll: 0 })), side: s.side, own: seedOf(`n${i}`) }));
    return { shots, way: skyOf(stands) };
  };

  it("every planet has a ground, and its sun and black hole stand over the horizon", () => {
    for (const kind of kinds) {
      const land = LANDS[kind], air = airOf(land, frameOf(land));
      expect(FORMS[land.form], kind).toBeGreaterThanOrEqual(0);
      expect(Math.asin(air.sun[1]), kind).toBeCloseTo(land.sunUp, 3);
      expect(Math.asin(air.hole[1]), kind).toBeCloseTo(land.holeUp, 3);
      // The black hole is straight ahead where one arrives.
      expect(air.hole[0], kind).toBeCloseTo(0, 4);
      expect(air.hole[2], kind).toBeLessThan(0);
    }
  });

  it("the air hides more near the horizon than overhead, and never more than all", () => {
    for (const kind of kinds) {
      const land = LANDS[kind], air = airOf(land, frameOf(land)), [low, high] = [[0, 0.01, -1], [0, 1, -0.1]].map((way) => airAt(land, air, way));
      expect(low[3], kind).toBeGreaterThan(high[3]);
      for (const v of [...low, ...high]) expect(v, kind).toBeGreaterThanOrEqual(0);
      expect(low[3], kind).toBeLessThanOrEqual(1);
    }
  });

  it.each([["a computer", wide], ["a small one", small], ["with a window at its side", { ...wide, lane: 420 }], ["in Arabic", { ...wide, side: -1 as const, mirror: true }]])("%s: the planets in the sky stand beside their words", (_, f) => {
    for (const s of Array.from({ length: 12 }, (_, i) => skyShot(f, i, seedOf(`${i}`), i % 4 === 3 ? 3 : 0))) {
      const [from, to] = [s.tale.left - f.w / 2, s.tale.left + s.tale.width - f.w / 2];
      expect(from).toBeGreaterThan(-f.w / 2);
      expect(to).toBeLessThan(f.w / 2);
      expect(s.side > 0 ? s.x - s.r : from).toBeGreaterThan(s.side > 0 ? to - 24 : s.x + s.r - 24);
    }
  });

  it("one stands still and turns from planet to planet; each is where its picture has it", () => {
    const { way, shots } = sky(wide, 9), lens = lensOf(wide), last = way.stops.length - 1;
    way.stops.forEach((stop, i) => {
      const own = seenAt(lens, stop.cam, stop.ball);
      expect(own.x).toBeCloseTo(shots[i].x, 2);
      expect(own.y).toBeCloseTo(shots[i].y, 2);
    });
    let was = cameraOn(way, 0);
    for (const s of steps(last * 120, last)) {
      const now = cameraOn(way, s);
      expect(long(axisOf(join(flip(was.turn), now.turn)))).toBeLessThan(0.08);
      was = now;
    }
  });

  it("from stop to stop one goes over the ground the way one looks", () => {
    const spots = spotsOf(0.4, [0.3, -0.8, -1.9]);
    for (let i = 1; i < 3; i++) expect(Math.hypot(spots[i].x - spots[i - 1].x, spots[i].z - spots[i - 1].z)).toBeCloseTo(1100, 0);
    expect(spotsOf(0.4, [0.3])).toEqual(spots.slice(0, 1));
    expect(spotsOf(0.7, [0.3])).not.toEqual(spots.slice(0, 1));
  });

  it("the clouds are closed at the moment space becomes the ground, and open again before and after", () => {
    const cam = { at: [0, 0, 0], turn: LEVEL }, to = { at: [4, 1, -9], turn: turnOf([0.1, 0.4, 0]) };
    const trip = (at: number): Trip => ({ way: "into", at, secs: 3.3, from: cam, to, out: { ball: [0.4, 0.1, -6], size: 1 }, come: null, down: [false, true] });
    expect(tripAt(trip(0)).cam.at).toEqual(cam.at);
    expect(tripAt(trip(1))).toMatchObject({ lift: 0, show: 1, veil: 0, first: false });
    expect(long(plus(tripAt(trip(1)).cam.at, to.at, -1))).toBeLessThan(1e-6);
    expect(tripAt(trip(0)).veil).toBe(0);
    for (const at of [MID - 1e-6, MID]) expect(tripAt(trip(at)).veil).toBe(1);
    // It never goes into the planet, and comes down from high up.
    for (const at of steps(60, MID - 1e-6)) expect(long(plus(tripAt(trip(at)).cam.at, [0.4, 0.1, -6], -1))).toBeGreaterThan(1);
    expect(tripAt(trip(MID)).lift).toBeGreaterThan(1500);
  });
});
