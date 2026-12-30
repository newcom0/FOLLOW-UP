// The colour of the sky over Baghdad: how the air scatters the light of the sun on its way to the eye. Blue at noon, gold
// and red when the sun is low, the blue hour after it: nothing is painted, all of it follows from where the sun stands.
// Counted here for a small table of directions, now and then (the sun moves slowly); the graphics card draws it smooth.
// Numbers only: tests/unit/baghdad-sky.test.ts.
import type { Field } from "./pane";

export type Rgb = [number, number, number];
type V3 = readonly [number, number, number];

/** In kilometres. */
const EARTH = 6360, TOP = 6460, THIN = 8, HAZE = 1.2;
/** How much of red, green and blue the clean air throws aside in a kilometre at the ground, and what the ozone keeps. */
const BLUE: Rgb = [0.0058, 0.0135, 0.0331], OZONE: Rgb = [0.00065, 0.00188, 0.000085];
/** The sun outside the air. */
const SUN = 20;
/** The table: directions `side` degrees to the left and right of straight ahead, and from a little under the horizon up. */
export const SIDE = 62, LOW = -2, UP = 64, COLS = 40, ROWS = 40;

const RAD = Math.PI / 180;
/** From an eye at `r` from the middle of the earth, looking `mu` up (its sine): how far the air goes; -1 when the ground is in the way. */
function edge(r: number, mu: number) {
  const ground = r * r * (mu * mu - 1) + EARTH * EARTH;
  if (mu < 0 && ground >= 0) return -1;
  return -r * mu + Math.sqrt(r * r * (mu * mu - 1) + TOP * TOP);
}
/** How much air, haze and ozone lies on the way out. */
function onTheWay(r: number, mu: number, steps: number): V3 | null {
  const long = edge(r, mu);
  if (long < 0) return null;
  const step = long / steps;
  let air = 0, haze = 0, ozone = 0;
  for (let i = 0; i < steps; i++) {
    const s = (i + 0.5) * step, high = Math.sqrt(r * r + s * s + 2 * r * s * mu) - EARTH;
    air += Math.exp(-high / THIN) * step;
    haze += Math.exp(-high / HAZE) * step;
    ozone += Math.max(0, 1 - Math.abs(high - 25) / 15) * step;
  }
  return [air, haze, ozone];
}
const left = (way: V3, thick: number, c: number) => Math.exp(-(BLUE[c] * way[0] + thick * 1.1 * way[1] + OZONE[c] * way[2]));

/** The light of the sky from the direction `d` (up is y), with the sun at `sun`. `thick`: the haze near the ground, 0.004 on a clean day. */
export function skyFrom(d: V3, sun: V3, thick: number, steps = 14): Rgb {
  const r0 = EARTH + 0.05, mu = Math.max(d[1], 0.0015), long = edge(r0, mu);
  const c = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2], g = 0.76;
  const even = (3 / (16 * Math.PI)) * (1 + c * c), ahead = ((3 / (8 * Math.PI)) * (1 - g * g) * (1 + c * c)) / ((2 + g * g) * (1 + g * g - 2 * g * c) ** 1.5);
  const got: Rgb = [0, 0, 0];
  let air = 0, haze = 0, ozone = 0, was = 0;
  for (let i = 0; i < steps; i++) {
    // Short steps near the ground, where the air is.
    const to = long * ((i + 1) / steps) ** 2, step = to - was, s = (was + to) / 2;
    was = to;
    const r = Math.sqrt(r0 * r0 + s * s + 2 * r0 * s * mu), high = r - EARTH, a = Math.exp(-high / THIN) * step, h = Math.exp(-high / HAZE) * step;
    air += a / 2;
    haze += h / 2;
    ozone += (Math.max(0, 1 - Math.abs(high - 25) / 15) * step) / 2;
    const muSun = (r0 * sun[1] + s * c) / r, way = onTheWay(r, muSun, 8);
    for (let k = 0; k < 3; k++) {
      // What was thrown aside more than once has no one direction: a little of it from everywhere, also where the sun no longer shines.
      const round = 0.055 * Math.max(0, Math.min(1, (sun[1] + 0.13) / 0.2));
      const reach = way ? Math.exp(-(BLUE[k] * (way[0] + air) + thick * 1.1 * (way[1] + haze) + OZONE[k] * (way[2] + ozone))) : 0;
      const seen = left([air, haze, ozone], thick, k);
      got[k] += SUN * (reach * (BLUE[k] * a * even + thick * h * ahead) + seen * round * (BLUE[k] * a + thick * h) * 0.32);
    }
    air += a / 2;
    haze += h / 2;
    ozone += (Math.max(0, 1 - Math.abs(high - 25) / 15) * step) / 2;
  }
  return got;
}
/** The light of the sun itself, as it arrives at the ground. */
export function sunFrom(sun: V3, thick: number): Rgb {
  const way = onTheWay(EARTH + 0.05, sun[1], 24);
  // It goes under little by little: half of it is still there when its middle touches the horizon.
  const there = Math.min(1, Math.max(0, (sun[1] + 0.006) / 0.012));
  const low = way ?? onTheWay(EARTH + 0.05, 0.0005, 24);
  return low && there ? ([0, 1, 2].map((k) => SUN * there * left(low, thick, k)) as Rgb) : [0, 0, 0];
}

export interface Air {
  /** Red and green, then blue: SIDE degrees left to SIDE right, LOW to UP from the bottom row. */
  warm: Field;
  cold: Field;
  sun: Rgb;
  /** What the whole sky gives a place that lies flat, and what comes from the side, near the horizon. */
  over: Rgb;
  side: Rgb;
}
/** Everything the scene asks of the air, with the sun at `sun` (x north, y up, z west). */
export function airFor(sun: V3, thick: number): Air {
  const warm = new Float32Array(COLS * ROWS * 2), cold = new Float32Array(COLS * ROWS);
  const look = (side: number, up: number): V3 => [Math.sin(side) * Math.cos(up), Math.sin(up), Math.cos(side) * Math.cos(up)];
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      // More rows near the horizon, where the colours change quickest.
      const c = skyFrom(look((x / (COLS - 1) - 0.5) * 2 * SIDE * RAD, Math.max(0, LOW + (UP - LOW) * (y / (ROWS - 1)) ** 1.6) * RAD), sun, thick), i = y * COLS + x;
      warm[i * 2] = c[0];
      warm[i * 2 + 1] = c[1];
      cold[i] = c[2];
    }
  const over: Rgb = [0, 0, 0], side: Rgb = [0, 0, 0];
  for (let i = 0; i < 12; i++)
    for (const [up, much] of [[8, 0.1], [25, 0.33], [50, 0.42], [78, 0.15]] as const) {
      const c = skyFrom(look((i / 12) * 2 * Math.PI, up * RAD), sun, thick, 8);
      for (let k = 0; k < 3; k++) {
        over[k] += (Math.PI * c[k] * much) / 12;
        if (up < 30) side[k] += (Math.PI * c[k] * 0.5) / 24;
      }
    }
  return { warm: { w: COLS, h: ROWS, parts: 2, data: warm }, cold: { w: COLS, h: ROWS, parts: 1, data: cold }, sun: sunFrom(sun, thick), over, side };
}
