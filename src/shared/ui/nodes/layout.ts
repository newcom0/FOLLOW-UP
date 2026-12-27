// Where the nodes stand (the Nodes design; node-map.tsx draws them). Plain numbers in, plain numbers out, so it is
// tested on its own (tests/unit/nodes.test.ts). Everything is measured from the hub, the big circle in the middle.

/** One node: its circle and the box of words beside it (above it in the upper half, so its arm never crosses them). */
export interface Place {
  x: number;
  y: number;
  r: number;
  up: boolean;
}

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

const halfW = (p: Place, s: Shape) => Math.max(p.r, s.labelW / 2);
const top = (p: Place, s: Shape) => p.y - p.r - (p.up ? s.labelH : 0);
const bottom = (p: Place, s: Shape) => p.y + p.r + (p.up ? 0 : s.labelH);

/** How far two boxes are into each other (the smaller way out), or 0. */
function into(a: Place, b: Place, s: Shape, gap: number): { x: number; y: number } | null {
  const x = halfW(a, s) + halfW(b, s) + gap - Math.abs(a.x - b.x);
  const y = Math.min(bottom(a, s), bottom(b, s)) - Math.max(top(a, s), top(b, s)) + gap;
  return x > 0 && y > 0 ? { x, y } : null;
}

/** Pulls a node inside its field (or the ring) when any corner of it is out; true when it was out. */
function keepIn(p: Place, s: Shape, f: Field, ring: number | undefined): boolean {
  if (ring) {
    const x = Math.abs(p.x) + Math.max(p.r, s.labelW * 0.5);
    const y = Math.max(-top(p, s), bottom(p, s));
    const over = Math.hypot(x, y) - (ring - 10);
    if (over <= 0.5) return false;
    const d = Math.hypot(p.x, p.y) || 1;
    p.x -= (p.x / d) * over;
    p.y -= (p.y / d) * over;
    return true;
  }
  const x = Math.min(f.x1 - 4 - halfW(p, s), Math.max(f.x0 + 4 + halfW(p, s), p.x));
  const y = p.y + Math.max(0, f.y0 + 4 - top(p, s)) - Math.max(0, bottom(p, s) - (f.y1 - 4));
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

/** One round of taking the arms off the words: the node and the arm's own node each go half of the way. */
function unthread(all: Place[], s: Shape) {
  for (const a of all)
    for (const b of all) {
      if (a === b) continue;
      const by = through(a, b, s);
      if (!by) continue;
      const step = Math.sign(by) * Math.min(Math.abs(by), 9);
      b.y += step * 0.5;
      // Its end moves more than the place where it passes the words.
      a.y -= step * 0.5;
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

/** Half the height of the free line from the hub to its window (`lane`). */
const LANE = 20;

/** One round of making room; true when nothing had to move. `lane`: 1 or -1 keeps the line to that side free. */
function part(all: Place[], s: Shape, f: Field, ring?: number, lane = 0): boolean {
  let clear = true;
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    if (lane && a.x * lane > 0) {
      const over = Math.min(bottom(a, s) + LANE, LANE - top(a, s));
      if (over > 0) {
        if (over > 0.5) clear = false;
        a.y += a.up ? -over : over;
      }
    }
    for (let j = i + 1; j < all.length; j++) {
      const b = all[j];
      const over = into(a, b, s, s.gap);
      if (!over) continue;
      if (Math.min(over.x, over.y) > 0.5) clear = false;
      if (over.x < over.y) {
        const way = a.x === b.x ? (i % 2 ? 1 : -1) : Math.sign(a.x - b.x);
        a.x += (way * over.x) / 2;
        b.x -= (way * over.x) / 2;
      } else {
        const way = a.y === b.y ? 1 : Math.sign(a.y - b.y);
        a.y += (way * over.y) / 2;
        b.y -= (way * over.y) / 2;
      }
    }
    // No arm runs over another node.
    const len = Math.hypot(a.x, a.y) || 1;
    for (let j = 0; j < all.length; j++) {
      const b = all[j];
      if (j === i) continue;
      const along = (b.x * a.x + b.y * a.y) / len;
      if (along <= 0 || along >= len) continue;
      const side = (b.x * a.y - b.y * a.x) / len;
      const over = b.r + 6 - Math.abs(side);
      if (over <= 0) continue;
      if (over > 1) clear = false;
      const way = side < 0 ? -1 : 1;
      b.x += ((way * a.y) / len) * over * 0.5;
      b.y -= ((way * a.x) / len) * over * 0.5;
      a.x -= ((way * a.y) / len) * over * 0.5;
      a.y += ((way * a.x) / len) * over * 0.5;
    }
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

/** Does the arm to `p` run into `q`: 2 = its circle, 1 = only its words (under it, a phone's are always there). */
function meets(p: Place, q: Place, s: Shape): 0 | 1 | 2 {
  const len = Math.hypot(p.x, p.y) || 1;
  const along = (q.x * p.x + q.y * p.y) / len;
  if (along > 0 && along < len && Math.abs(q.x * p.y - q.y * p.x) / len < q.r + 7) return 2;
  const top = q.y + q.r;
  const from = Math.max(Math.min(0, p.y), top), to = Math.min(Math.max(0, p.y), top + s.labelH);
  if (from > to || !p.y) return 0;
  const a = (from / p.y) * p.x, b = (to / p.y) * p.x, half = s.labelW * 0.48;
  return Math.max(a, b) > q.x - half && Math.min(a, b) < q.x + half ? 1 : 0;
}

// The ways hang() tries: from which node on the middle may be used, how much the sides are liked, and which side is first.
const TRIES = [[0, 0, 1], [5, 0, 1], [0, 0.15, 1], [5, 0.15, 1], [3, 0, 1], [4, 0.15, -1], [5, 0.15, -1]] as const;

/**
 * What an opened node holds on a phone: each one, in its order, at the highest free spot under the hub where its arm runs
 * through no other node, and through no words as long as there is such a spot. The best of a few ways of filling it.
 */
function hang(weights: number[], w: number, s: Shape, side: 1 | -1): Place[] | null {
  const COLS = 11, half = s.labelW / 2, edge = w / 2 - half - 8;
  /** Its words would stand on the hub (most words are narrower than their room). */
  const onHub = (x: number, y: number, r: number) => Math.hypot(Math.max(0, Math.abs(x) - half * 0.9), Math.max(0, y + r)) < s.hub + 6;
  let best: Place[] | null = null, least = Infinity;
  for (const [middleFrom, pull, first] of TRIES) {
    const all: Place[] = [];
    let low = 0, crossed = 0;
    for (const [i, weight] of weights.entries()) {
      const r = Math.round(s.base * (0.86 + 0.3 * Math.min(1, Math.max(0, weight))));
      const liked = side * first * (i % 2 ? -1 : 1);
      let spot: Place | null = null, cost = Infinity, over = 0;
      for (let y = r - s.hub + 4; y < Math.min(1000, cost); y += 7)
        for (let c = 0; c < COLS; c++) {
          const x = -edge + (2 * edge * c) / (COLS - 1);
          const k = y + (edge - Math.abs(x)) * pull + (Math.sign(x) === liked ? 0 : 14);
          if (k >= cost || (i < middleFrom && Math.abs(x) < edge * 0.5) || Math.hypot(x, y) < s.hub + s.arm + r || onHub(x, y, r)) continue;
          const p: Place = { x, y, r, up: false };
          let words = 0;
          const free = all.every((q) => {
            if (into(p, q, s, s.gap)) return false;
            const a = meets(p, q, s), b = meets(q, p, s);
            words += Number(a === 1) + Number(b === 1);
            return a < 2 && b < 2 && k + words * 160 < cost;
          });
          if (free) [spot, cost, over] = [p, k + words * 160, words];
        }
      crossed += over;
      if (spot) low = Math.max(low, bottom(spot, s));
      if (!spot || low + crossed * 90 >= least) break;
      all.push(spot);
    }
    if (all.length === weights.length) [best, least] = [all, low + crossed * 90];
  }
  return best;
}

/**
 * The places of what an opened node holds: spread away from where it came from (`way`), the first on top (on a phone,
 * at the reading side). Too many for the field: it grows, and the camera steps back. `lane`: a window stands on the
 * far side, so the line to it stays free.
 */
export function fan(weights: number[], field: Field, s: Shape, way: Way, { mirror = false, lane = false }: { mirror?: boolean; lane?: boolean } = {}): { places: Place[]; field: Field } {
  const n = weights.length;
  const lengths = LENGTHS(n);
  const down = way === "down";
  const side = way === "left" ? -1 : 1;
  const half = n === 1 ? 0 : n <= 3 ? 0.66 : n <= 6 ? 1.05 : 1.5;
  const turnOf = (i: number) => {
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
    const places = hang(weights, field.x1 - field.x0, s, mirror ? 1 : -1);
    if (places) return { places, field: { ...field, y1: Math.max(field.y1, ...places.map((p) => bottom(p, s) + 4)) } };
  }
  let found = false, fewest = Infinity, last = 40;
  for (let round = 0; round < last; round++) {
    const more = 1 + round * 0.07;
    const f: Field = down ? { ...field, y1: field.y1 * more } : { x0: side > 0 ? field.x0 : field.x0 * more, x1: side > 0 ? field.x1 * more : field.x1, y0: field.y0 * more, y1: field.y1 * more };
    const few = s.hub + s.arm + s.base * 2 + 36 + n * 30 + s.labelW * 0.4;
    const along = Math.min((down ? f.y1 - s.labelH : side > 0 ? f.x1 - s.labelW / 2 : -f.x0 - s.labelW / 2) - s.base * 0.4, down ? few * 1.1 : few);
    const across = (down ? Math.min(f.x1, -f.x0) - s.labelW / 2 : Math.min(f.y1, -f.y0) - s.base - s.labelH) - 8;
    const places = weights.map((weight, i): Place => {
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

/** The corner of a line from a to b: 0 half corner first, 1 straight first, 2 none. */
export function corner(ax: number, ay: number, bx: number, by: number, bend: number): { x: number; y: number } | null {
  const dx = bx - ax, dy = by - ay;
  const slant = Math.min(Math.abs(dx), Math.abs(dy));
  if (bend === 2 || slant < 6 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 6) return null;
  const sx = Math.sign(dx), sy = Math.sign(dy);
  if (bend === 0) return { x: ax + sx * slant, y: ay + sy * slant };
  return { x: bx - sx * slant, y: by - sy * slant };
}
