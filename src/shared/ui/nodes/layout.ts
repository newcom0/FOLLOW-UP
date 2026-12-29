// Where the nodes stand (the Nodes design; node-map.tsx draws them). Plain numbers in, plain numbers out, so it is
// tested on its own (tests/unit/nodes.test.ts). Everything is measured from the hub, the big circle in the middle.

/** Narrower than this, a window comes up from the bottom instead of standing beside its node (a phone on its side is too low for that). */
export const SHEET_W = 860;
/** The question a page asks the screen for that: is there room beside the nodes, so also for the names of small circles? */
export const MAP_WIDE = `(min-width: ${SHEET_W}px)`;

/** One node: its circle and the box of words beside it (above it in the upper half, so its arm never crosses them). */
export interface Place {
  x: number;
  y: number;
  r: number;
  up: boolean;
  /** The room its small circles take: beside it (`out` from its middle, `half` over and under it), or all round it. */
  kin?: { side: 1 | -1; out: number; half: number };
  rim?: number;
  /** One of the row on top (fan()): the others make room for it. */
  fixed?: boolean;
}

/** The small circles a node shows beside it (who works on a project): their size, how far apart, and the room for a name. */
export const KID = { r: 16, pitch: 40, words: 148, rim: 10 };

export interface Shape {
  /** The hub's radius, and a usual node's. */
  hub: number;
  base: number;
  /** The room for a node's words. */
  labelW: number;
  labelH: number;
  /** The shortest arm, and the space kept between two nodes. */
  arm: number;
  gap: number;
  /** All of it inside one circle. */
  ring: boolean;
}

/** The room the nodes may stand in, measured from the hub. */
export interface Field {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Which way an opened node grows: away from the one it came out of. A phone grows downwards. */
export type Way = "right" | "left" | "down";

export interface Plan {
  places: Place[];
  /** The space's height: more than asked when they are too many for it (the page scrolls). */
  h: number;
  /** The circle round everything. */
  ring?: number;
}

/**
 * The sizes for this many nodes in a space this wide. `home`: the pages of the site, inside the ring on a computer.
 * `plain`: circles with nothing in them (tasks, announcements) are small solid dots, like the reference's.
 */
export function shapeFor(count: number, w: number, home: boolean, plain = false): Shape {
  const small = w < 640;
  if (home) return small ? { hub: 47, base: 23, labelW: 82, labelH: 32, arm: 14, gap: 5, ring: false } : { hub: 70, base: 29, labelW: 112, labelH: 22, arm: 28, gap: 5, ring: true };
  const [base, labelW] = count <= 5 ? (small ? [31, 118] : [44, 176]) : count <= 12 ? (small ? [25, 98] : [34, 148]) : small ? [21, 88] : [27, 124];
  return { hub: small ? 46 : 64, base: plain ? Math.min(base, small ? 15 : 19) : base, labelW, labelH: small ? (count > 10 ? 50 : 60) : 56, arm: small ? 14 : 30, gap: small ? 6 : 10, ring: false };
}

/** Long and short arms by turns, like the reference: the more nodes, the more lengths. */
const LENGTHS = (n: number) => (n <= 6 ? [1, 0.86] : n <= 14 ? [1, 0.66] : [1, 0.55, 0.8]);
const startAt = (n: number) => (n === 1 ? -Math.PI / 3.2 : n === 2 ? -Math.PI * 0.94 : n === 4 ? -Math.PI * 0.76 : -Math.PI / 2);

const halfW = (p: Place, s: Shape) => Math.max(p.r + (p.rim ?? 0), s.labelW / 2);
/** Where a node ends on each side, with its words and its small circles. */
export const leftOf = (p: Place, s: Shape) => p.x - Math.max(halfW(p, s), p.kin?.side === -1 ? p.kin.out : 0);
export const rightOf = (p: Place, s: Shape) => p.x + Math.max(halfW(p, s), p.kin?.side === 1 ? p.kin.out : 0);
export const topOf = (p: Place, s: Shape) => p.y - Math.max(p.r + (p.rim ?? 0) + (p.up ? s.labelH : 0), p.kin?.half ?? 0);
export const bottomOf = (p: Place, s: Shape) => p.y + Math.max(p.r + (p.up ? 0 : s.labelH), p.kin?.half ?? 0);

/** How far two boxes are into each other (the smaller way out), or 0. */
function into(a: Place, b: Place, s: Shape, gap: number): { x: number; y: number } | null {
  const x = Math.min(rightOf(a, s), rightOf(b, s)) - Math.max(leftOf(a, s), leftOf(b, s)) + gap;
  const y = Math.min(bottomOf(a, s), bottomOf(b, s)) - Math.max(topOf(a, s), topOf(b, s)) + gap;
  return x > 0 && y > 0 ? { x, y } : null;
}

/** Pulls a node inside its field (or the ring) when any corner of it is out; true when it was out. */
function keepIn(p: Place, s: Shape, f: Field, ring: number | undefined): boolean {
  if (ring) {
    const x = Math.abs(p.x) + Math.max(p.r, s.labelW * 0.5);
    const y = Math.max(-topOf(p, s), bottomOf(p, s));
    const over = Math.hypot(x, y) - (ring - 10);
    if (over <= 0.5) return false;
    const d = Math.hypot(p.x, p.y) || 1;
    p.x -= (p.x / d) * over;
    p.y -= (p.y / d) * over;
    return true;
  }
  const x = Math.min(f.x1 - 4 - (rightOf(p, s) - p.x), Math.max(f.x0 + 4 + (p.x - leftOf(p, s)), p.x));
  const y = p.y + Math.max(0, f.y0 + 4 - topOf(p, s)) - Math.max(0, bottomOf(p, s) - (f.y1 - 4));
  const out = Math.abs(x - p.x) > 0.5 || Math.abs(y - p.y) > 0.5;
  p.x = x;
  p.y = y;
  return out;
}

/** The arm to `a` runs through the words of `b`: how far `b` has to go up (minus) or down to be clear of it, or 0. */
function through(a: Place, b: Place, s: Shape): number {
  // The part of the arm that is level with the words.
  const half = s.labelW * 0.48;
  const [from, to] = [Math.max(Math.min(0, a.x), b.x - half), Math.min(Math.max(0, a.x), b.x + half)];
  if (from > to) return 0;
  const steep = Math.abs(a.x) < 1;
  const [y0, y1] = steep ? [Math.min(0, a.y), Math.max(0, a.y)] : [(from / a.x) * a.y, (to / a.x) * a.y].sort((m, n) => m - n);
  const [w0, w1] = b.up ? [b.y - b.r - s.labelH, b.y - b.r] : [b.y + b.r, b.y + b.r + s.labelH];
  if (y1 < w0 || y0 > w1) return 0;
  return b.up ? y1 - w0 + 3 : y0 - w1 - 3;
}

/** How many arms run through another node's words. */
export function crossings(all: Place[], s: Shape): number {
  return all.reduce((sum, a, i) => sum + all.filter((b, j) => j !== i && through(a, b, s) !== 0).length, 0);
}

/** How much of a push each of two nodes takes: half each, or all of it by the one that is free when the other stands fixed. */
const share = (a: Place, b: Place): [number, number] => (a.fixed ? [0, b.fixed ? 0 : 1] : b.fixed ? [1, 0] : [0.5, 0.5]);

/** One round of taking the arms off the words: the node and the arm's own node each go half of the way. */
function unthread(all: Place[], s: Shape) {
  for (const a of all)
    for (const b of all) {
      if (a === b) continue;
      const by = through(a, b, s);
      if (!by) continue;
      const step = Math.sign(by) * Math.min(Math.abs(by), 9);
      const [mine, its] = share(a, b);
      b.y += step * its;
      // Its end moves more than the place where it passes the words.
      a.y -= step * mine;
    }
}

/**
 * Makes room, first for the arms beside the words too (`words`), then at least for the nodes themselves; true when it is.
 * A phone is too narrow for the first: there the words have an edge in the page's colour instead (nodes.css).
 */
function settle(places: Place[], s: Shape, f: Field, words: boolean, ring?: number, lane = 0): boolean {
  for (let k = 0; words && k < 160; k++) {
    const clear = part(places, s, f, ring, lane);
    if (clear && !crossings(places, s)) return true;
    unthread(places, s);
  }
  for (let k = 0; k < 320; k++) if (part(places, s, f, ring, lane)) return true;
  return false;
}

/** What a node of the row on top needs over the others': the second ring round it, and the box round its name. */
const EXTRA = 16;

/** Half the height of the free line from the hub to its window (`lane`). */
const LANE = 20;

/** One round of making room; true when nothing had to move. `lane`: 1 or -1 keeps the line to that side free. */
function part(all: Place[], s: Shape, f: Field, ring?: number, lane = 0): boolean {
  let clear = true;
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    if (lane && !a.fixed && a.x * lane > 0) {
      const over = Math.min(bottomOf(a, s) + LANE, LANE - topOf(a, s));
      if (over > 0) {
        if (over > 0.5) clear = false;
        a.y += a.up ? -over : over;
      }
    }
    for (let j = i + 1; j < all.length; j++) {
      const b = all[j];
      const over = into(a, b, s, s.gap);
      if (!over || (a.fixed && b.fixed)) continue;
      if (Math.min(over.x, over.y) > 0.5) clear = false;
      const [mine, its] = share(a, b);
      if (over.x < over.y) {
        const way = a.x === b.x ? (i % 2 ? 1 : -1) : Math.sign(a.x - b.x);
        a.x += way * over.x * mine;
        b.x -= way * over.x * its;
      } else {
        const way = a.y === b.y ? 1 : Math.sign(a.y - b.y);
        a.y += way * over.y * mine;
        b.y -= way * over.y * its;
      }
    }
    // No arm runs over another node.
    const len = Math.hypot(a.x, a.y) || 1;
    for (let j = 0; j < all.length; j++) {
      const b = all[j];
      if (j === i || (a.fixed && b.fixed)) continue;
      const along = (b.x * a.x + b.y * a.y) / len;
      if (along <= 0 || along >= len) continue;
      const side = (b.x * a.y - b.y * a.x) / len;
      const over = b.r + 6 - Math.abs(side);
      if (over <= 0) continue;
      if (over > 1) clear = false;
      const way = side < 0 ? -1 : 1;
      const [mine, its] = share(a, b);
      b.x += ((way * a.y) / len) * over * its;
      b.y -= ((way * a.x) / len) * over * its;
      a.x -= ((way * a.y) / len) * over * mine;
      a.y += ((way * a.x) / len) * over * mine;
    }
    if (a.fixed) continue;
    const d = Math.hypot(a.x, a.y) || 1;
    const near = s.hub + s.arm + a.r - d;
    if (near > 0) {
      if (near > 0.5) clear = false;
      a.x += (a.x / d) * near;
      a.y += (a.y / d) * near;
    }
    if (keepIn(a, s, f, ring)) clear = false;
  }
  return clear;
}

/**
 * Every node's place round the hub: the same list in the same space always gives the same picture. The first stands on
 * top and the rest follow it (\`mirror\`: to the left, for Arabic). None touches another, its words included.
 */
export function plan(weights: number[], space: { w: number; h: number }, s: Shape, mirror = false): Plan {
  const n = weights.length;
  const lengths = LENGTHS(n);
  const { w } = space;
  let best: Plan | undefined, found = false, fewest = Infinity, last = 60;
  // The smallest space they fit in; a little more of it when that takes the arms off the words.
  for (let round = 0; round < last; round++) {
    const h = Math.round(space.h * (1 + round * 0.06));
    const ring = s.ring ? Math.min(w, h) / 2 - 8 : undefined;
    const reachY = (ring ?? h / 2) - s.base - s.labelH - 10;
    const reachX = ring ? reachY : Math.min(w / 2 - s.labelW / 2 - 6, Math.max(reachY, reachY * 1.7));
    const places = weights.map((weight, i): Place => {
      const turn = startAt(n) + (i / Math.max(1, n)) * Math.PI * 2 + (n > 4 ? Math.sin(i * 2.4) * 0.06 : 0);
      const far = lengths[i % lengths.length] * (1 + Math.sin(i * 1.7) * 0.05);
      const y = Math.sin(turn) * reachY * far;
      return { x: Math.cos(turn) * reachX * far * (mirror ? -1 : 1), y, r: Math.round(s.base * (0.86 + 0.3 * Math.min(1, Math.max(0, weight)))), up: y < -2 };
    });
    const clear = settle(places, s, { x0: -w / 2, x1: w / 2, y0: -h / 2, y1: h / 2 }, true, ring);
    if (!clear) {
      if (!found) best = { places, h, ring };
      continue;
    }
    const over = crossings(places, s);
    if (!found || over < fewest) best = { places, h, ring };
    if (!found) last = Math.min(60, round + 3);
    found = true;
    fewest = Math.min(fewest, over);
    if (!over) break;
  }
  return best!;
}

/**
 * Does the arm to a node at (px, py) run into the one at (qx, qy): 2 = its circle, 1 = only its words (under it, a
 * phone's are always there). Numbers and not places: hang() asks this many thousand times for one picture.
 */
function meets(px: number, py: number, qx: number, qy: number, qr: number, qrim: number, s: Shape): 0 | 1 | 2 {
  const len = Math.sqrt(px * px + py * py) || 1;
  const along = (qx * px + qy * py) / len;
  if (along > 0 && along < len && Math.abs(qx * py - qy * px) / len < qr + qrim + 7) return 2;
  const top = qy + qr;
  const from = Math.max(Math.min(0, py), top), to = Math.min(Math.max(0, py), top + s.labelH);
  if (from > to || !py) return 0;
  const a = (from / py) * px, b = (to / py) * px, half = s.labelW * 0.48;
  return Math.max(a, b) > qx - half && Math.min(a, b) < qx + half ? 1 : 0;
}

// The ways hang() tries: from which node on the middle may be used, how much the sides are liked, and which side is first.
const TRIES = [[0, 0, 1], [5, 0, 1], [0, 0.15, 1], [5, 0.15, 1], [3, 0, 1], [4, 0.15, -1], [5, 0.15, -1]] as const;

/**
 * What an opened node holds on a phone: each one, in its order, at the highest free spot under the hub where its arm runs
 * through no other node, and through no words as long as there is such a spot. The best of a few ways of filling it.
 */
function hang(weights: number[], w: number, s: Shape, side: 1 | -1, kids: number[]): Place[] | null {
  // Only their sizes count: news about a node that keeps its size (a number, a name) finds the places already here.
  const sizes = weights.map((weight, i) => [Math.round(s.base * (0.86 + 0.3 * Math.min(1, Math.max(0, weight)))), kids[i] ? RIM + KID.rim * 2 : 0] as const);
  const key = JSON.stringify([sizes, w, s, side]);
  let found = HUNG.get(key);
  if (found === undefined) {
    found = findSpots(sizes, w, s, side);
    if (HUNG.size >= 40) HUNG.clear();
    HUNG.set(key, found);
  }
  return found && found.map((p) => ({ ...p }));
}
const HUNG = new Map<string, Place[] | null>();

function findSpots(sizes: (readonly [r: number, rim: number])[], w: number, s: Shape, side: 1 | -1): Place[] | null {
  const COLS = 11, half = s.labelW / 2, edge = w / 2 - half - 8;
  /** Its words would stand on the hub (most words are narrower than their room). */
  const onHub = (x: number, y: number, r: number) => Math.hypot(Math.max(0, Math.abs(x) - half * 0.9), Math.max(0, y + r)) < s.hub + 6;
  let best: Place[] | null = null, least = Infinity;
  for (const [middleFrom, pull, first] of TRIES) {
    const all: Place[] = [];
    let low = 0, crossed = 0;
    for (const [i, [r, rim]] of sizes.entries()) {
      const liked = side * first * (i % 2 ? -1 : 1);
      const wide = Math.max(r + rim, half), away = s.hub + s.arm + r + rim;
      let spot: Place | null = null, cost = Infinity, over = 0;
      for (let y = r + rim - s.hub + 4; y < Math.min(1000, cost); y += 7)
        for (let c = 0; c < COLS; c++) {
          const x = -edge + (2 * edge * c) / (COLS - 1);
          const k = y + (edge - Math.abs(x)) * pull + (Math.sign(x) === liked ? 0 : 14);
          if (k >= cost || (i < middleFrom && Math.abs(x) < edge * 0.5) || x * x + y * y < away * away || onHub(x, y, r)) continue;
          let words = 0, free = true;
          for (const q of all) {
            const qrim = q.rim ?? 0;
            // Their boxes, words included, are apart; then neither arm runs through the other's circle.
            const apart = Math.abs(x - q.x) >= wide + Math.max(q.r + qrim, half) + s.gap || y - r - rim >= q.y + q.r + s.labelH + s.gap || q.y - q.r - qrim >= y + r + s.labelH + s.gap;
            const a = apart ? meets(x, y, q.x, q.y, q.r, qrim, s) : 2;
            const b = a < 2 ? meets(q.x, q.y, x, y, r, rim, s) : 2;
            words += (a === 1 ? 1 : 0) + (b === 1 ? 1 : 0);
            free = b < 2 && k + words * 160 < cost;
            if (!free) break;
          }
          if (!free) continue;
          spot = rim ? { x, y, r, up: false, rim } : { x, y, r, up: false };
          cost = k + words * 160;
          over = words;
        }
      crossed += over;
      if (spot) low = Math.max(low, bottomOf(spot, s));
      if (!spot || low + crossed * 90 >= least) break;
      all.push(spot);
    }
    if (all.length === sizes.length) [best, least] = [all, low + crossed * 90];
  }
  return best;
}

/** From a phone's node to the small circles round it. */
const RIM = 5;

/** The small circles of a node on a computer, measured from it: a bow on its far side, their names beside them. */
export function beside(n: number, r: number, s: Shape, side: 1 | -1): Place[] {
  const high = ((n - 1) / 2) * KID.pitch;
  // So far out that the lines to the first and the last pass beside the node's own words.
  const far = Math.min(190, Math.max(r + 62, (high * (s.labelW * 0.42 + 10)) / r));
  return Array.from({ length: n }, (_, i) => {
    const y = i * KID.pitch - high;
    return { x: side * (far + (high ? (1 - (y / high) ** 2) * Math.min(22, high * 0.24) : 0)), y, r: KID.r, up: false };
  });
}

/** The same on a phone, where no name has room: close round the node, off its line to the hub and off its words. */
export function round(n: number, at: Pick<Place, "x" | "y" | "r">): Place[] {
  const far = at.r + RIM + KID.rim, apart = 2 * Math.asin((KID.rim + 1.5) / far);
  const line = Math.atan2(-at.y, -at.x);
  const off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  // From the side away from the hub, up over the node and down to its words on the other side.
  const out = at.x < 0 ? -1 : 1;
  const turns = Array.from({ length: 9 }, (_, i) => 0.3 - i * apart).filter((t) => t > -Math.PI - 0.32).map((t) => (out > 0 ? t : Math.PI - t));
  return turns.filter((t) => off(t, line) > apart * 0.8).slice(0, n).map((t) => ({ x: Math.cos(t) * far, y: Math.sin(t) * far, r: KID.rim, up: false }));
}

/**
 * The first places of nodes with small circles beside them: one under the other, each with the height it needs.
 * `loose`: the ones without any stand nearer, between the arms of the others, so many of them fit; of several such in a
 * row, every other one.
 */
function stack(weights: number[], kids: number[], s: Shape, f: Field, side: 1 | -1, loose: boolean): Place[] {
  const all = weights.map((weight, i): Place => {
    const r = Math.round(s.base * (0.86 + 0.3 * Math.min(1, Math.max(0, weight))));
    const small = beside(kids[i], r, s, side);
    const kin = small.length ? { side, out: Math.max(...small.map((p) => Math.abs(p.x))) + KID.r + 8 + KID.words, half: Math.max(...small.map((p) => p.y)) + KID.r + 3 } : undefined;
    return { x: 0, y: 0, r, up: false, ...(kin && { kin }) };
  });
  const near = kids.map(() => false);
  if (loose) kids.forEach((n, i) => (near[i] = !n && !near[i - 1]));
  const highs = all.map((p, i) => (bottomOf(p, s) - topOf(p, s)) * (near[i] ? 0.55 : 1));
  const sum = highs.reduce((a, b) => a + b, 0);
  const space = Math.min(44, Math.max(s.gap, (f.y1 - f.y0 - sum) / (all.length + 1)));
  const total = sum + space * (all.length - 1);
  const far = Math.min(s.hub + s.arm + s.base * 2 + 130 + all.length * 24, side > 0 ? f.x1 : -f.x0);
  let from = -total / 2;
  all.forEach((p, i) => {
    p.up = from + highs[i] / 2 < -s.hub * 0.5;
    p.y = near[i] ? from + highs[i] / 2 : from - topOf(p, s);
    p.x = side * far * (1 - 0.13 * Math.min(1, Math.abs((2 * p.y) / total)) ** 2) * (near[i] ? 0.58 : 1);
    from += highs[i] + space;
  });
  return all;
}

/**
 * The places of what an opened node holds: spread away from where it came from (`way`), the first on top (on a phone,
 * at the reading side). Too many for the field: it grows, and the camera steps back. `lane`: a window stands on the
 * far side, so the line to it stays free. `kids`: how many small circles each of them shows (beside(), round()).
 * `top`: so many of the first ones belong together (a person's priorities): on a computer they stand in one straight row
 * along the top, one size, and the others spread out under them. `loose`: see stack().
 */
export function fan(weights: number[], field: Field, s: Shape, way: Way, { mirror = false, lane = false, kids = [], top = 0, loose = false }: { mirror?: boolean; lane?: boolean; kids?: number[]; top?: number; loose?: boolean } = {}): { places: Place[]; field: Field } {
  const n = weights.length;
  const lengths = LENGTHS(n);
  const down = way === "down";
  const side = way === "left" ? -1 : 1;
  const half = n === 1 ? 0 : n <= 3 ? 0.66 : n <= 6 ? 1.05 : 1.5;
  // The row on top: from over the hub outwards, as many as fit beside each other.
  const step = s.labelW + s.gap * 1.6;
  const row = down || lane || kids.some(Boolean) ? 0 : Math.min(top, n - 1, 1 + Math.floor(((side > 0 ? field.x1 : -field.x0) - s.labelW / 2) / step));
  const turnOf = (i: number) => {
    // The others under it: from just below the row down to the foot.
    if (row) return -0.62 + (2.1 * (i - row + 0.5)) / (n - row);
    if (!lane) return n === 1 ? 0 : -half + (2 * half * i) / (n - 1);
    // Over the line and under it, by halves.
    const over = Math.ceil(n / 2);
    const [at, many] = i < over ? [i, over] : [i - over, n - over];
    const t = 0.55 + (many === 1 ? 0.25 : ((Math.max(half, 1.1) - 0.55) * at) / (many - 1));
    return i < over ? -(Math.max(half, 1.1) + 0.55 - t) : t;
  };
  let best: { places: Place[]; field: Field } = { places: [], field };
  if (!n) return best;
  if (down) {
    const places = hang(weights, field.x1 - field.x0, s, mirror ? 1 : -1, kids);
    if (places) return { places, field: { ...field, y1: Math.max(field.y1, ...places.map((p) => bottomOf(p, s) + 4)) } };
  }
  let found = false, fewest = Infinity, last = 40;
  for (let round = 0; round < last; round++) {
    const more = 1 + round * 0.07;
    const f: Field = down ? { ...field, y1: field.y1 * more } : { x0: side > 0 ? field.x0 : field.x0 * more, x1: side > 0 ? field.x1 * more : field.x1, y0: field.y0 * more, y1: field.y1 * more };
    const few = s.hub + s.arm + s.base * 2 + 36 + n * 30 + s.labelW * 0.4;
    const along = Math.min((down ? f.y1 - s.labelH : side > 0 ? f.x1 - s.labelW / 2 : -f.x0 - s.labelW / 2) - s.base * 0.4, down ? few * 1.1 : few);
    const across = (down ? Math.min(f.x1, -f.x0) - s.labelW / 2 : Math.min(f.y1, -f.y0) - s.base - s.labelH) - 8;
    const places = !down && kids.some(Boolean) ? stack(weights, kids, s, f, side, loose) : weights.map((weight, i): Place => {
      if (i < row) {
        const r = Math.round(s.base * 1.12);
        return { x: side * i * step, y: -across + (r - s.base) + EXTRA, r, up: true, rim: EXTRA, fixed: true };
      }
      const turn = turnOf(i);
      const far = lengths[i % lengths.length] * (1 + Math.sin(i * 1.7) * 0.04);
      const u = Math.cos(turn) * along * far;
      const v = Math.sin(turn) * Math.max(across, s.hub + s.arm) * (n <= 3 ? 0.8 : 1) * (far > 0.8 ? 1 : 0.86);
      const [x, y] = down ? [mirror ? -v : v, Math.max(u, s.hub * 0.4)] : [u * side, v];
      return { x, y, r: Math.round(s.base * (0.86 + 0.3 * Math.min(1, Math.max(0, weight)))), up: !down && (lane ? y < 0 : y < -s.hub * 0.5) };
    });
    const clear = settle(places, s, f, !down, undefined, lane && !down ? side : 0);
    if (!clear) {
      if (!found) best = { places, field: f };
      continue;
    }
    const over = crossings(places, s);
    if (!found || over < fewest) best = { places, field: f };
    if (!found) last = Math.min(40, round + 5);
    found = true;
    fewest = Math.min(fewest, over);
    if (!over || down) break;
  }
  return best;
}

/** What a level holds once it is behind you: small dots close round its hub, off the arm that leads on. */
export function dots(n: number, hub: number, way: Way): Place[] {
  const ahead = way === "down" ? Math.PI / 2 : way === "left" ? Math.PI : 0;
  const open = 1.05;
  return Array.from({ length: n }, (_, i) => {
    const turn = ahead + open + ((Math.PI * 2 - open * 2) * (i + 0.5)) / Math.max(1, n);
    const far = hub + (i % 2 ? 17 : 24);
    return { x: Math.cos(turn) * far, y: Math.sin(turn) * far, r: 5.5, up: false };
  });
}

export interface Rect {
  l: number;
  r: number;
  t: number;
  b: number;
}

/** Where a card of this size stands beside a circle: inside the field, and over as little of the others as can be. */
export function cardSpot(card: { w: number; h: number }, me: Rect, others: Rect[], field: { w: number; h: number }, gap = 26): { x: number; y: number } {
  const cx = (me.l + me.r) / 2, cy = (me.t + me.b) / 2;
  const keep = (v: number, size: number, room: number) => Math.min(Math.max(8, room - size - 8), Math.max(8, v));
  const tall = [cy - card.h / 2, me.t, me.b - card.h].map((y) => keep(y, card.h, field.h));
  const wide = [cx - card.w / 2, me.l, me.r - card.w].map((x) => keep(x, card.w, field.w));
  const spots = [
    ...tall.map((y) => ({ x: me.r + gap, y })),
    ...tall.map((y) => ({ x: me.l - gap - card.w, y })),
    ...wide.map((x) => ({ x, y: me.b + gap * 0.6 })),
    ...wide.map((x) => ({ x, y: me.t - gap * 0.6 - card.h })),
  ];
  const over = (x: number, y: number, q: Rect) => Math.max(0, Math.min(x + card.w, q.r) - Math.max(x, q.l)) * Math.max(0, Math.min(y + card.h, q.b) - Math.max(y, q.t));
  let best = spots[0], least = Infinity;
  spots.forEach(({ x, y }, i) => {
    const out = Math.max(0, -x) + Math.max(0, x + card.w - field.w) + Math.max(0, -y) + Math.max(0, y + card.h - field.h);
    const cost = out * 1000 + over(x, y, me) * 20 + others.reduce((sum, q) => sum + over(x, y, q), 0) + i * 40;
    if (cost < least) [least, best] = [cost, { x, y }];
  });
  return { x: keep(best.x, card.w, field.w), y: keep(best.y, card.h, field.h) };
}

/** The corner of a line from a to b: 0 half corner first, 1 straight first, 2 none. */
export function corner(ax: number, ay: number, bx: number, by: number, bend: number): { x: number; y: number } | null {
  const dx = bx - ax, dy = by - ay;
  const slant = Math.min(Math.abs(dx), Math.abs(dy));
  if (bend === 2 || slant < 6 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 6) return null;
  const sx = Math.sign(dx), sy = Math.sign(dy);
  if (bend === 0) return { x: ax + sx * slant, y: ay + sy * slant };
  return { x: bx - sx * slant, y: by - sy * slant };
}
