// What is on the screen at each stop of the galaxy's journey: one planet, never two, large and each time from another
// side, with the words beside it (Yasser, 27 December 2026: "make sure not to show all the planets together"). Plain
// numbers, tested in tests/unit/galaxy.test.ts; shared/space/flight.ts lays the planets out in space from them.

/** The map on the screen. Lengths in pixels, places from the middle of the map. */
export interface Frame {
  w: number;
  h: number;
  /** A phone: the planet is above, the words under it. */
  tall: boolean;
  /** Arabic: the reading side is the right. */
  mirror: boolean;
  /** To which side it opens (1: right): a window or a form there takes so much of the width. */
  side: 1 | -1;
  lane: number;
  /** What a window that is let down takes at the bottom of a phone. */
  floor: number;
  /** A whole page is open and leaves this much at the side; a phone's window from below covers most of it. */
  strip?: number;
  over: boolean;
}
/** How the camera looks: the black hole or the sun is at this place of the screen, or it is turned so far away from the black hole. */
export interface Look {
  hole?: readonly [number, number];
  sun?: readonly [number, number];
  yaw?: number;
  pitch?: number;
  roll: number;
  /** On a ground: its horizon is so far down the screen (0 to 1), and `yaw` counts from the black hole. */
  horizon?: number;
}
export interface Shot {
  x: number;
  y: number;
  r: number;
  /** The side of the screen the planet is on. */
  side: 1 | -1;
  look: Look;
  /** It has rings here, whatever it is. */
  ringed?: boolean;
  /** Down on a ground: so far down its circle (0 to 1) the mountains cover it. */
  sunk?: number;
  /** Where its words stand. */
  tale: Tale;
}
export interface Tale {
  left: number;
  top: number;
  width: number;
  /** So much height there is for them, down to the row of names. */
  height?: number;
  /** How the words stand: beside the planet in the middle of the height, or under it. */
  way: "left" | "right" | "under" | "horizon";
}

const between = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** The room for the row of names at the bottom. */
export const ROW = { wide: 84, tall: 70 };

/** What the map leaves free of windows. */
const roomOf = ({ w, side, lane }: Frame) => {
  const [x0, x1] = side > 0 ? [-w / 2, w / 2 - lane] : [-w / 2 + lane, w / 2];
  return { mid: (x0 + x1) / 2, half: (x1 - x0) / 2 };
};
/** The words, on the side the planet leaves. */
function taleOf(f: Frame, side: 1 | -1, over = 0): Tale {
  const { mid, half } = roomOf(f);
  if (f.tall) return { left: f.w / 2 + mid - half + 22, top: f.h * 0.56, width: half * 2 - 44, height: f.h * 0.44 - ROW.tall - 10, way: "under" };
  const rim = between(half * 0.11, 26, 120), width = Math.min(560, half * 0.8 - rim * 0.4);
  return { left: f.w / 2 + (side > 0 ? mid - half + rim : mid + half - rim - width), top: (f.h - ROW.wide) / 2 + over, width, way: side > 0 ? "left" : "right" };
}

/** The open node. At home one stands over one's own world, and only its horizon is seen, under the black hole. */
export function hubShot(f: Frame, home: boolean, own: number): Shot {
  const { w, h, side, tall } = f, { mid, half } = roomOf(f), away = -side as 1 | -1;
  if (home) {
    const cap = tall ? between(h * 0.36, 190, 330) : between(h * 0.36, 190, 420), r = tall ? Math.max(380, w * 1.15) : Math.max(820, w * 0.62);
    return { x: 0, y: h / 2 - cap + r, r, side: 1, look: { hole: [0, -h * (tall ? 0.24 : 0.2)], roll: 0.1 }, tale: { left: w * (tall ? 0.06 : 0.25), top: h - cap + (tall ? 26 : 34), width: w * (tall ? 0.88 : 0.5), way: "horizon" } };
  }
  const tale = taleOf(f, away);
  if (f.over) return { x: 0, y: -h / 2 + Math.max(48, h * 0.08), r: 40, side: away, look: { yaw: 0.4, pitch: 0, roll: 0.06 }, tale };
  if (tall) return { x: away * w * 0.16, y: -h * 0.19, r: Math.min(w * 0.44, h * 0.23), side: away, look: { hole: [-away * w * 0.26, -h * 0.36], roll: 0.12 }, tale };
  if (f.strip) return { x: away * (w / 2 - f.strip / 2), y: 0, r: between(f.strip * 0.4, 24, 130), side: away, look: { yaw: 0.5, pitch: -0.02, roll: 0.08 }, tale };
  const r = Math.min(h * 0.5, half * 0.56), x = mid + away * half * 0.5;
  // The black hole looks over its shoulder, or the sun has just come round it.
  const look: Look = own < 0.55 ? { hole: [x - away * r * 1.06, -h * 0.33], roll: away * 0.12 } : { yaw: away > 0 ? 0.72 : -0.5, pitch: -0.02, roll: -away * 0.1 };
  return { x, y: h * 0.03, r, side: away, look, tale };
}

/** What the open one holds: each from another side, in turn. `kids`: small ones stand round it, so all of it is in sight. */
export function leafShot(f: Frame, i: number, own: number, kids: number): Shot {
  const { w, h, tall } = f, { mid, half } = roomOf(f), side = (i % 2 ? -f.side : f.side) as 1 | -1, kind = kids ? 4 : i % 6;
  const top = -h / 2, size = tall ? Math.min(w * 0.9, h * 0.46) : Math.min(h, half * 1.1), roll = (own - 0.5) * 0.24;
  if (tall) {
    const at = { x: side * w * 0.14, y: -h * 0.17, side, tale: taleOf(f, side) };
    if (kind === 0) return { ...at, r: size * 0.44, look: { hole: [-side * w * 0.27, top + h * 0.13], roll } };
    if (kind === 1) return { ...at, x: side * w * 0.05, r: size * 0.28, ringed: true, look: { yaw: 0.5, pitch: 0.06, roll } };
    if (kind === 2) return { ...at, x: side * w * 0.3, r: size * 0.62, look: { yaw: 0.85, pitch: -0.04, roll } };
    if (kind === 3) return { ...at, r: size * 0.4, look: { sun: [at.x - side * size * 0.26, at.y - size * 0.33], roll } };
    if (kind === 4) return { ...at, x: 0, r: size * 0.27, look: { yaw: 0.32, pitch: 0.02, roll } };
    return { ...at, r: size * 0.36, look: { yaw: 1.05, pitch: -0.06, roll } };
  }
  const at = (x: number, y: number, r: number) => ({ x: mid + side * half * x, y: h * y, r: size * r, side, tale: taleOf(f, side) });
  if (kind === 0) {
    const a = at(0.47, 0.03, 0.42);
    return { ...a, look: { hole: [a.x - side * a.r * 1.1, top + h * 0.2], roll } };
  }
  if (kind === 1) return { ...at(0.4, -0.02, 0.27), ringed: true, look: { yaw: side > 0 ? 0.52 : -0.36, pitch: 0.05, roll } };
  // So large that it hides the black hole, whose light comes round it.
  if (kind === 2) return { ...at(0.72, 0.26, 0.74), look: { yaw: side > 0 ? 0.74 : -0.5, pitch: -0.05, roll } };
  if (kind === 3) {
    const a = at(0.43, 0.04, 0.38);
    return { ...a, look: { sun: [a.x - side * a.r * 0.66, a.y - a.r * 0.8], roll } };
  }
  if (kind === 4) {
    // Two or four of them stand as far over it as under it; there the row of names needs room.
    const a = at(0.46, kids && !(kids % 2) ? -0.05 : -0.01, kids ? 0.29 : 0.34);
    return { ...a, look: { hole: [a.x + side * a.r * (kids ? 1.5 : 0.98), top + h * (kids ? 0.3 : 0.24)], roll } };
  }
  // Low over its ground: the horizon falls away to the side of the words.
  const a = at(0.52, 0, 1.15);
  return { ...a, y: h * 0.08 + a.r, look: { hole: [mid + side * half * 0.46, top + h * 0.24], roll: 0.1 }, tale: taleOf(f, side, -h * 0.12) };
}

/** Down on a planet: from one stop to the next one turns so far, and so far down the screen is the horizon. */
const TURN = -1.12, HORIZON = { wide: 0.69, tall: 0.53 };
const levelOf = (f: Frame) => (f.tall ? HORIZON.tall : HORIZON.wide);
/** The open node is the ground we stand on: its words are in the sky, and the black hole stands over the mountains beside them. */
export function groundShot(f: Frame): Shot {
  const { w, h, tall } = f, { mid, half } = roomOf(f), away = -f.side as 1 | -1, level = levelOf(f), r = Math.max(w, h) * 1.4;
  const x = tall ? away * w * 0.2 : mid + away * half * 0.46;
  return { x: 0, y: h * (level - 0.5) + h * 0.035 + r, r, side: away, look: { yaw: Math.atan((x / h) * 1.12), horizon: level, roll: 0 }, tale: taleOf(f, away, -h * 0.03) };
}
/** What it holds: planets in its sky, each in another direction. Some hang high, some come up behind the mountains. */
export function skyShot(f: Frame, i: number, own: number, kids: number): Shot {
  const { w, h, tall } = f, { mid, half } = roomOf(f), side = (i % 2 ? -f.side : f.side) as 1 | -1, kind = kids ? 1 : [0, 1, 2, 3, 4][i % 5], level = levelOf(f), ground = h * (level - 0.5);
  const look: Look = { yaw: TURN * (i + 1), horizon: level, roll: (own - 0.5) * 0.05 };
  // The mountains reach a little over the horizon.
  const sunkAt = (y: number, r: number) => {
    const part = (ground - h * 0.05 - y + r) / (2 * r);
    return part < 1 ? Math.max(0.1, part) : undefined;
  };
  if (tall) {
    const size = Math.min(w * 0.9, h * 0.46), [x, y, r] = kids ? [0, -h * 0.17, size * 0.27] : [[0.16, -0.12, 0.4], [0.04, -0.2, 0.27], [0.3, -0.02, 0.62], [-0.08, -0.17, 0.33], [0.14, -0.1, 0.24]][kind].map((v, k) => v * [side * w, h, size][k]);
    return { x, y, r, side, ringed: kind === 1 && !kids, look, sunk: sunkAt(y, r), tale: taleOf(f, side) };
  }
  const size = Math.min(h, half * 1.1), put = (x: number, y: number, r: number, ringed = false): Shot => ({ x: mid + side * half * x, y, r: size * r, side, ringed, look, sunk: sunkAt(y, size * r), tale: taleOf(f, side, -h * 0.03) });
  if (kids) return put(0.46, -h * (kids % 2 ? 0.09 : 0.115), 0.2);
  if (kind === 0) return put(0.47, ground - h * 0.1, 0.36);
  if (kind === 1) return put(0.42, -h * 0.13, 0.19, true);
  if (kind === 2) return put(0.66, ground + h * 0.16, 0.68);
  if (kind === 3) return put(0.44, -h * 0.1, 0.27);
  return put(0.5, ground - h * 0.06, 0.15);
}

/** The small ones round the planet of a stop: their place in its own radius (right, up, towards us), and their size there. */
export function moonsOf(f: Frame, shot: Shot, n: number): { place: number[]; size: number }[] {
  const size = (f.tall ? 21 : 30) / shot.r, wide = f.tall ? 1.42 : 1.62, high = f.tall ? 1.36 : 1.44;
  return Array.from({ length: n }, (_, i) => {
    const a = Math.PI / 2 + (Math.PI * 2 * i) / n + (n % 2 ? 0 : Math.PI / n);
    return { place: [Math.cos(a) * wide, Math.sin(a) * high, 0.25 * Math.cos(a * 2)], size };
  });
}
