// Water that answers: a sheet of small cells, each pulled by its neighbours, so a touch becomes a wave that spreads, meets
// the others and dies away (Yasser, 27 December 2026: "make the water interactive"). Only sums, no drawing: the scene gives
// `slopes` to the graphics card, which bends what the water mirrors by them.
import { between, type Point } from "./stage";

/** One cell on the screen, in pixels: water lies flat, so what is seen of it is much wider than deep. */
const WIDE = 7, DEEP = 3.4;
/** The waves are counted this many times a second, whatever the screen shows. */
const BEAT = 1 / 60;

export interface Water {
  cols: number;
  rows: number;
  /** How steep the water is in each cell, sideways and towards the eye. */
  slopes: Float32Array;
  /** Pushes the water down at a place on the screen (pixels from the water's top left): `r` its half width, `force` about 0 to 1. */
  push: (at: Point, r: number, force: number) => void;
  /** A hand drawn through it from one place to the next: one furrow, however fast it goes. */
  draw: (from: Point, to: Point, r: number, force: number) => void;
  step: (dt: number) => void;
  /** All the movement in it (nothing: 0). */
  life: () => number;
}

export function makeWater(w: number, h: number): Water {
  const cols = between(Math.round(w / WIDE), 24, 300), rows = between(Math.round(h / DEEP), 10, 72);
  const wide = w / cols, deep = h / rows;
  const high = new Float32Array(cols * rows), speed = new Float32Array(cols * rows), slopes = new Float32Array(cols * rows * 2);
  // Far away everything is smaller, so the waves go slower there.
  const pace = Float32Array.from({ length: rows }, (_, j) => (0.4 + 0.6 * ((j + 0.5) / rows)) ** 2);
  let owed = 0;

  const beat = () => {
    for (let j = 0; j < rows; j++) {
      const row = j * cols, up = j ? row - cols : row, down = j < rows - 1 ? row + cols : row;
      for (let i = 0; i < cols; i++) {
        const here = high[row + i];
        const sides = high[row + (i ? i - 1 : i)] + high[row + (i < cols - 1 ? i + 1 : i)] - 2 * here;
        const ends = high[up + i] + high[down + i] - 2 * here;
        speed[row + i] = (speed[row + i] + (sides * 0.42 + ends * 0.24) * pace[j]) * 0.985;
      }
    }
    for (let k = 0; k < high.length; k++) high[k] = (high[k] + speed[k]) * 0.997;
  };
  const push = (at: Point, r: number, force: number) => {
    const x = at.x / wide - 0.5, y = at.y / deep - 0.5;
    // Round on the ground, so flat on the screen; nearer the eye it is larger.
    const size = 0.55 + 0.6 * between(at.y / h, 0, 1);
    const rx = Math.max(1.1, (r * size) / wide), ry = Math.max(1, (r * size * 0.36) / deep);
    for (let j = Math.max(0, Math.floor(y - ry * 2.5)); j <= Math.min(rows - 1, Math.ceil(y + ry * 2.5)); j++)
      for (let i = Math.max(0, Math.floor(x - rx * 2.5)); i <= Math.min(cols - 1, Math.ceil(x + rx * 2.5)); i++) {
        const d = ((i - x) / rx) ** 2 + ((j - y) / ry) ** 2;
        // What goes down in the middle stands up round it: no water is lost.
        high[j * cols + i] -= force * (1 - d) * Math.exp(-d);
      }
  };
  return {
    cols,
    rows,
    slopes,
    push,
    draw(from, to, r, force) {
      const far = Math.hypot(to.x - from.x, (to.y - from.y) * 2), n = between(Math.ceil(far / (r * 0.8)), 1, 24);
      for (let k = 1; k <= n; k++) push({ x: from.x + ((to.x - from.x) * k) / n, y: from.y + ((to.y - from.y) * k) / n }, r, force);
    },
    step(dt) {
      owed = Math.min(owed + dt, BEAT * 4);
      for (; owed >= BEAT; owed -= BEAT) beat();
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const at = j * cols + i;
          slopes[at * 2] = high[at + (i < cols - 1 ? 1 : 0)] - high[at - (i ? 1 : 0)];
          slopes[at * 2 + 1] = high[at + (j < rows - 1 ? cols : 0)] - high[at - (j ? cols : 0)];
        }
    },
    life: () => high.reduce((sum, v) => sum + Math.abs(v), 0) + speed.reduce((sum, v) => sum + Math.abs(v), 0),
  };
}
