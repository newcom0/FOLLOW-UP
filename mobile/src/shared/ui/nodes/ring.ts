// Where the circles stand on a phone and on a tablet: on one ring round the open one, all as far from each other, in the
// order one reads (row by row, from the right in Arabic), so no line passes over a name and nothing is looked for. The
// camera steps back until all of them have room ("its okay to zoom out the user and sort and order the nodes in a better
// way", Yasser, 30 December 2026). Plain numbers in, plain numbers out, always the same picture for the same list
// (scripts/nodes.test.mjs).
import type { Place } from "./layout";

/** One circle to place: how much it matters (0 to 1), the room of its words, and how many small circles stand round it. */
export interface Item {
  weight: number;
  w: number;
  h: number;
  kids: number;
}
export interface Room {
  /** The free part of the screen, and the nearest that the camera may be. */
  w: number;
  h: number;
  near: number;
  /** The open circle, and the one it came out of, which always stands at the top: 0 on the home. */
  hub: number;
  back: number;
  mirror: boolean;
}
export interface Ring {
  places: Place[];
  /** How far the camera stands off. */
  z: number;
  /** From the top of the free part to the middle of the ring, in the map's own points. */
  y: number;
  /** What is still in something's way: 0, but for more circles than a screen takes. */
  cost: number;
}

/** From a circle to its words, and to the outer edge of the small ones round it (layout.ts, round()). */
export const UNDER = 5;
export const RIM = 5 + 10 * 2;
/** No circle is smaller for a thumb. */
export const THUMB = 24;
/** Between two circles, between their words, and from the edge of the screen. */
const GAP = 14, AIR = 9, EDGE = 8;
/** Nearer than this nothing can be read any more: then two of them stand closer instead. */
const FAR = 0.62, STEP = 0.03;
/** How round the ring is: 2 is an ellipse, more goes further into the corners. `rows`: the circles are as far from each other
    down the screen, not along the ring: on a narrow phone more of them have room so. */
const SHAPES: [round: number, rows: boolean][] = [[2, false], [2.4, false], [3, false], [2, true], [3, true], [4, false], [5, true]];

const known = new Map<string, Ring>();
export function ring(items: Item[], room: Room): Ring {
  // News about a circle that keeps its size finds the places already here.
  const key = JSON.stringify([items, room]);
  let found = known.get(key);
  if (!found) {
    found = find(items, room);
    if (known.size > 60) known.clear();
    known.set(key, found);
  }
  return { ...found, places: found.places.map((p) => ({ ...p })) };
}

function find(items: Item[], room: Room): Ring {
  const { near } = room;
  let best = at(items, room, near, ...SHAPES[0]);
  for (let z = near; z > FAR && best.cost; z -= STEP)
    for (const shape of SHAPES) {
      const next = at(items, room, z, ...shape);
      if (next.cost < best.cost) best = next;
      if (!best.cost) break;
    }
  return best;
}

/** How large the circles are: all nearly the same, so that what differs is what they say. */
function sizes(items: Item[], home: boolean) {
  const base = home || items.length > 8 ? 31 : items.length > 5 ? 33 : 36;
  return items.map((i) => Math.max(THUMB, Math.round(base * (0.95 + 0.1 * Math.min(1, Math.max(0, i.weight))))));
}

/** The ring for a camera that stands so far off. */
function at(items: Item[], room: Room, z: number, shape: number, rows: boolean): Ring {
  const n = items.length, w = room.w / z, h = room.h / z, r = sizes(items, !room.back);
  const outer = items.map((i, k) => r[k] + (i.kids ? RIM : 0));
  const side = Math.max(room.hub, ...items.map((i, k) => Math.max(outer[k], i.w / 2))), foot = Math.max(...outer, 0) + UNDER + Math.max(...items.map((i) => i.h), 0);
  const head = room.back ? room.back + 8 : foot, full = (h - head - foot - 4) / 2;
  // A few circles stand near; many take all there is.
  const far = 168 + 26 * n, a = Math.min(far, w / 2 - side - EDGE), b = Math.min(far, full), y = head + 2 + full;
  if (!n) return { places: [], z, y: Math.max(room.hub + head, h / 2 - (room.back ? 20 : 0)), cost: 0 };
  const count = n + (room.back ? 1 : 0), spots = inOrder(rows && count > 3 ? pairs(count, a, b, shape) : points(count, a, b, shape, n === 2 && !room.back), !!room.back, room.mirror);
  const places = items.map((i, k): Place => ({ x: Math.round(spots[k].x * 10) / 10, y: Math.round(spots[k].y * 10) / 10, r: r[k], up: spots[k].y < -14, ...(i.kids && { rim: RIM }) }));
  return { places, z, y, cost: a < 40 || b < 40 ? Infinity : cost(items, places, outer, room, y) };
}

/** So many points on the ring, each as far along it from the next; the first at the top. `beside`: the first is at a side. */
function points(count: number, a: number, b: number, shape: number, beside: boolean) {
  const all: { x: number; y: number; along: number }[] = [], pow = 2 / shape, STEPS = 240;
  let along = 0;
  for (let i = 0; i <= STEPS; i++) {
    const turn = (i / STEPS) * Math.PI * 2 - (beside ? 0 : Math.PI / 2), c = Math.cos(turn), s = Math.sin(turn);
    const x = a * Math.sign(c) * Math.abs(c) ** pow, y = b * Math.sign(s) * Math.abs(s) ** pow, last = all[i - 1];
    if (last) along += Math.hypot(x - last.x, y - last.y);
    all.push({ x, y, along });
  }
  return Array.from({ length: count }, (_, i) => {
    const to = (along * i) / count, k = Math.max(1, all.findIndex((p) => p.along >= to - 1e-6)), p = all[k - 1], q = all[k];
    const part = q.along > p.along ? (to - p.along) / (q.along - p.along) : 0;
    return { x: p.x + (q.x - p.x) * part, y: p.y + (q.y - p.y) * part };
  });
}

/** One at the top, then two by two down both sides, and one at the foot when there is one left. */
function pairs(count: number, a: number, b: number, shape: number) {
  const last = Math.floor(count / 2), low = count % 2 ? b * 1.3 : b;
  return Array.from({ length: count }, (_, i) => {
    const row = Math.min(i, count - i), y = -b + (2 * b * row) / last, x = a * (1 - Math.min(1, Math.abs(y) / (y > 0 ? low : b)) ** shape) ** (1 / shape);
    return { x: !i || row * 2 === count ? 0 : i === row ? x : -x, y };
  });
}

/** Row by row as one reads. The way back keeps the first one. */
function inOrder(all: { x: number; y: number }[], back: boolean, mirror: boolean) {
  const rows = back ? all.slice(1) : all;
  return rows.sort((p, q) => (Math.abs(p.y - q.y) > 2 ? p.y - q.y : mirror ? q.x - p.x : p.x - q.x));
}

interface Box {
  l: number;
  r: number;
  t: number;
  b: number;
}
const into = (p: Box, q: Box, gap: number) => Math.max(0, Math.min(Math.min(p.r, q.r) - Math.max(p.l, q.l), Math.min(p.b, q.b) - Math.max(p.t, q.t)) + gap);
const words = (p: Place, i: Item): Box => ({ l: p.x - i.w / 2, r: p.x + i.w / 2, t: p.up ? p.y - p.r - UNDER - i.h : p.y + p.r + UNDER, b: p.up ? p.y - p.r - UNDER : p.y + p.r + UNDER + i.h });
/** How much of a box a line from the open circle passes through. */
function crosses(p: { x: number; y: number }, q: Box): number {
  let most = 0;
  for (let i = 1; i < 24; i++) {
    const x = (p.x * i) / 24, y = (p.y * i) / 24;
    most = Math.max(most, Math.min(x - q.l, q.r - x, y - q.t, q.b - y));
  }
  return most;
}

/** What stands in something's way, in points: 0 when all have room. */
function cost(items: Item[], places: Place[], outer: number[], room: Room, y: number): number {
  let sum = 0;
  const said = places.map((p, i) => words(p, items[i])), body = (i: number): Box => ({ l: places[i].x - outer[i], r: places[i].x + outer[i], t: places[i].y - outer[i], b: places[i].y + outer[i] });
  // The way back has its name at its right side.
  const top = room.back ? { x: 0, y: room.back + 8 - y } : null, back: Box | null = top && { l: -room.back - 20, r: room.back + 33 + 96, t: top.y - room.back, b: top.y + room.back + 12 };
  for (let i = 0; i < places.length; i++) {
    const p = places[i];
    sum += Math.max(0, room.hub + 22 + outer[i] - Math.hypot(p.x, p.y)) + into(said[i], { l: -room.hub, r: room.hub, t: -room.hub, b: room.hub }, 4);
    // A name over its circle, near the way back: not under the app's bar.
    sum += Math.max(0, -y - said[i].t);
    if (back && top) sum += into(body(i), back, 4) + into(said[i], back, 4) + crosses(top, said[i]);
    for (let j = 0; j < places.length; j++) {
      if (j === i) continue;
      const q = places[j];
      if (j > i) sum += Math.max(0, outer[i] + outer[j] + GAP - Math.hypot(p.x - q.x, p.y - q.y)) + into(said[i], said[j], AIR);
      sum += into(said[i], body(j), AIR - 3) + crosses(p, said[j]);
      // Its line past another circle.
      const along = (q.x * p.x + q.y * p.y) / (p.x * p.x + p.y * p.y);
      if (along > 0 && along < 1) sum += Math.max(0, outer[j] + 7 - Math.abs(q.x * p.y - q.y * p.x) / Math.hypot(p.x, p.y));
    }
  }
  return sum < 0.5 ? 0 : sum;
}
