// Where the circles stand on a phone. The website packs them close under the open one (layout.ts), so half of a phone's
// screen stays empty; here they take all of the free height, larger, and their lines keep off each other's names. A few
// simple beginnings, and from each of them every circle moves to where it has the most room; the best one is taken.
// Plain numbers in, plain numbers out, always the same picture for the same list (scripts/nodes.test.mjs).
import type { Place } from "./layout";

/** One circle to place: how much it matters (0 to 1), the room of its words, and how many small circles stand round it. */
export interface Item {
  weight: number;
  w: number;
  h: number;
  kids: number;
}
/** The free room, measured from the middle of the open circle. */
export interface Room {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
export interface Spread {
  places: Place[];
  /** How far down the last words go: more than the room when there are too many. */
  low: number;
}

/** From a circle to its words, and to the outer edge of the small ones round it (layout.ts, round()). */
export const UNDER = 5;
export const RIM = 5 + 10 * 2;
/** No circle is smaller for a thumb. */
export const THUMB = 24;
/** The shortest line, and the space kept between two of them. */
const ARM = 16, GAP = 6;

/** A usual circle for this many in a room of this size: as large as they fit well. */
export function sizeFor(count: number, room: Room, home: boolean): number {
  const area = (room.x1 - room.x0) * (room.y1 - room.y0) - (home ? 110 * 110 : 0);
  // About a third of the room is lines and air.
  const base = Math.sqrt((area * 0.62) / Math.max(1, count)) * 0.27;
  return Math.round(Math.min(home ? 31 : 36, Math.max(home ? 26 : 24, base)));
}
const radius = (base: number, weight: number) => Math.max(THUMB, Math.round(base * (0.86 + 0.3 * Math.min(1, Math.max(0, weight)))));

const known = new Map<string, Spread>();

/** `home`: they stand all round the person. Else under the open circle and beside it. */
export function spread(items: Item[], room: Room, hub: number, home: boolean, mirror: boolean): Spread {
  if (!items.length) return { places: [], low: hub };
  // News about a circle that keeps its size finds the places already here.
  const key = JSON.stringify([items, room, hub, home, mirror]);
  let found = known.get(key);
  if (!found) {
    found = find(items, room, hub, home, mirror);
    if (known.size > 60) known.clear();
    known.set(key, found);
  }
  return { low: found.low, places: found.places.map((p) => ({ ...p })) };
}

/** In which columns they begin, two by two down the height: 1 is the edge, 0 the middle. */
const COLUMNS = [[0.95, 0.35, 0.62], [0.9, 0.2, 0.9, 0.5]];

function find(items: Item[], room: Room, hub: number, home: boolean, mirror: boolean): Spread {
  const n = items.length;
  const r = items.map((i) => radius(sizeFor(n, room, home), i.weight));
  const all: Task = { n, room, hub, home, way: mirror ? 1 : -1, wide: items.map((i, k) => r[k] + (i.kids ? RIM : 0)), half: items.map((i) => i.w / 2), high: items.map((i) => i.h) };
  const labelW = Math.max(...items.map((i) => i.w)), labelH = Math.max(...items.map((i) => i.h));
  const base = sizeFor(n, room, home), foot = room.y1 - labelH - base - UNDER;
  let best: Found | null = null;
  if (home) {
    // The first on top, and the rest follow it round the person: to the left in Arabic, near and far by turns.
    const x: number[] = [], y: number[] = [], edge = room.x1 - labelW / 2 - 6, head = -room.y0 - labelH - base;
    for (let i = 0; i < n; i++) {
      const turn = (i / n) * Math.PI * 2 + 0.12, far = n > 6 && i % 2 ? 0.72 : 1;
      x.push(-all.way * Math.sin(turn) * edge * (n > 6 && i % 2 ? 1 : 0.9));
      y.push(-Math.cos(turn) * (Math.cos(turn) > 0 ? head : foot) * far);
    }
    best = settle(all, x, y);
  } else
    for (const columns of COLUMNS) {
      const x: number[] = [], y: number[] = [], edge = room.x1 - labelW / 2 - 6;
      for (let i = 0; i < n; i++) {
        const top = i < 2 && n > 2;
        x.push(all.way * (i % 2 ? -1 : 1) * edge * (top ? 1 : columns[(i >> 1) % columns.length]));
        y.push(top ? 0 : (n === 1 ? 0.45 : i / (n - 1)) * foot);
      }
      const next = settle(all, x, y);
      if (!best || next.cost < best.cost) best = next;
      // Nothing is in anything's way: there is no better one.
      if (best.cost < n * 5) break;
    }
  const { x, y } = best!;
  const places = items.map((item, i): Place => ({ x: Math.round(x[i] * 10) / 10, y: Math.round(y[i] * 10) / 10, r: r[i], up: home && y[i] < UP, ...(item.kids && { rim: RIM }) }));
  return { places, low: Math.max(hub, ...places.map((p, i) => (p.up ? p.y + p.r : p.y + all.wide[i] + UNDER + items[i].h))) };
}

/** In the upper half of the home the words stand over their circle, so its own line does not run through them. */
const UP = -30;

interface Task {
  n: number;
  room: Room;
  hub: number;
  home: boolean;
  /** Where the first one stands: 1 the right side, -1 the left. */
  way: 1 | -1;
  /** Each one's radius with the small ones round it, half the width of its words, and their height. */
  wide: number[];
  half: number[];
  high: number[];
}
interface Found {
  x: number[];
  y: number[];
  cost: number;
}

/** Moves the circles step by step to where each of them costs the least. */
function settle(t: Task, x: number[], y: number[]): Found {
  const { n } = t;
  for (const step of [40, 40, 20, 20, 40, 20, 10, 10, 5, 3]) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const fx = x[i], fy = y[i];
      let least = cost(t, x, y, i, fx, fy, Infinity);
      for (let turn = 0; turn < 8; turn++) {
        const tx = fx + WAYS[turn][0] * step, ty = fy + WAYS[turn][1] * step;
        const c = cost(t, x, y, i, tx, ty, least);
        if (c < least - 0.01) {
          least = c;
          x[i] = tx;
          y[i] = ty;
          moved = true;
        }
      }
    }
    // Two that stand in each other's way change places.
    if (step === 20) swap(t, x, y);
    if (!moved && step < 10) break;
  }
  let sum = 0;
  for (let i = 0; i < n; i++) sum += cost(t, x, y, i, x[i], y[i], Infinity);
  return { x, y, cost: sum };
}
const WAYS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);

function swap(t: Task, x: number[], y: number[]) {
  const own = x.map((_, i) => cost(t, x, y, i, x[i], y[i], Infinity));
  for (let i = 0; i < t.n; i++) {
    if (own[i] < 40) continue;
    for (let j = 0; j < t.n; j++) {
      if (i === j) continue;
      const was = own[i] + own[j], xi = x[i], yi = y[i], xj = x[j], yj = y[j];
      x[i] = xj;
      y[i] = yj;
      x[j] = xi;
      y[j] = yi;
      const a = cost(t, x, y, i, xj, yj, was), b = a < was ? cost(t, x, y, j, xi, yi, was) : was;
      if (a + b < was - 1) {
        own[i] = a;
        own[j] = b;
        continue;
      }
      x[i] = xi;
      y[i] = yi;
      x[j] = xj;
      y[j] = yj;
    }
  }
}

/** What it costs when circle `i` stands at (px, py); as soon as it is more than `most`, the rest does not matter. */
function cost(t: Task, x: number[], y: number[], i: number, px: number, py: number, most: number): number {
  const { room, hub, half, high, wide, home } = t;
  const w = wide[i], hi = half[i], hw = Math.max(w, hi), h = high[i];
  const up = home && py < UP;
  // Its words, from the top to the foot.
  const w0 = up ? py - w - UNDER - h : py + w, w1 = up ? py - w : py + w + UNDER + h;
  let sum = 0;
  // Out of the room.
  const left = px - hw - room.x0 - 6, right = room.x1 - 6 - px - hw, top = Math.min(py - w, w0) - room.y0 - 4, foot = room.y1 - 4 - Math.max(py + w, w1);
  if (left < 0) sum += 400 - left * 30;
  if (right < 0) sum += 400 - right * 30;
  if (top < 0) sum += 400 - top * 30;
  if (foot < 0) sum += 200 - foot * 12;
  // On the open circle, or its words on it.
  const d = Math.sqrt(px * px + py * py);
  const near = hub + ARM + w - d;
  if (near > 0) sum += 400 + near * 20;
  const wx = Math.max(0, Math.abs(px) - hi), wy = w0 > 0 ? w0 : w1 < 0 ? -w1 : 0;
  const on = hub + 6 - Math.sqrt(wx * wx + wy * wy);
  if (on > 0) sum += 250 + on * 10;
  // As far from the edges as from each other.
  sum += push(left + 34) + push(right + 34) + push(foot + 30) + push(d - hub - w + 8);
  if (home) sum += push(top + 30);
  // The first stands at the side where one starts to read.
  else if (i === 0 && t.n > 1 && px * t.way < 0) sum += 5;
  for (let j = 0; j < t.n; j++) {
    if (j === i) continue;
    if (sum >= most) return sum;
    const qx = x[j], qy = y[j], qw = wide[j], qi = half[j];
    const qup = home && qy < UP, q0 = qup ? qy - qw - UNDER - high[j] : qy + qw, q1 = qup ? qy - qw : qy + qw + UNDER + high[j];
    const dx = Math.abs(px - qx), dy = py - qy, far = dx * dx + dy * dy;
    // Circle on circle, and words on words or on the other's circle.
    const c = w + qw + GAP + 4 - Math.sqrt(far);
    if (c > 0) sum += 300 + c * 20;
    sum += box(hi + qi + GAP - dx, Math.min(w1, q1) - Math.max(w0, q0) + GAP);
    sum += box(hi + qw + 3 - dx, Math.min(w1, qy + qw) - Math.max(w0, qy - qw) + 3);
    sum += box(qi + w + 3 - dx, Math.min(q1, py + w) - Math.max(q0, py - w) + 3);
    // Lines through circles, and through words.
    sum += cross(px, py, qx, qy, qw, qi, q0, q1) + cross(qx, qy, px, py, w, hi, w0, w1);
    // The room between them, words included, is shared evenly.
    const gx = Math.max(0, dx - hw - Math.max(qw, qi)), gy = Math.max(0, dy < 0 ? Math.min(qy - qw, q0) - Math.max(py + w, w1) : Math.min(py - w, w0) - Math.max(qy + qw, q1));
    const g = Math.sqrt(gx * gx + gy * gy) + 14;
    sum += 900 / (g * g) + 5000 / (far + 400);
    // In the order of the list, as one reads.
    if (!home) {
      const late = i < j ? dy : -dy;
      if (late > 24) sum += (late - 24) * 0.03;
    }
  }
  return sum;
}

const push = (room: number) => 500 / (Math.max(6, room) * Math.max(6, room));
const box = (x: number, y: number) => (x > 0 && y > 0 ? 160 + Math.min(x, y) * 14 : 0);

/** The line to (px, py) meets the circle at (qx, qy), or its words. */
function cross(px: number, py: number, qx: number, qy: number, r: number, half: number, top: number, foot: number): number {
  let sum = 0;
  const along = qx * px + qy * py, sq = px * px + py * py;
  if (along > 0 && along < sq) {
    const over = r + 10 - Math.abs(qx * py - qy * px) / Math.sqrt(sq);
    if (over > 0) sum += over > 3 ? 220 + over * 14 : over * 12;
  }
  const from = Math.max(Math.min(0, py), top), to = Math.min(Math.max(0, py), foot);
  if (from < to && py) {
    const a = (from / py) * px, b = (to / py) * px, wide = half * 0.96 + 2;
    if (Math.max(a, b) > qx - wide && Math.min(a, b) < qx + wide) sum += 46 + (wide - Math.min(wide, Math.abs((a + b) / 2 - qx))) * 0.8;
  }
  return sum;
}
