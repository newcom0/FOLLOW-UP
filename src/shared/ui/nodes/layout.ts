// Where the nodes stand (the Nodes design; node-space.tsx draws them). Plain numbers in, plain numbers out, so it is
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
  return { hub: small ? 46 : 64, base: plain ? Math.min(base, small ? 15 : 19) : base, labelW, labelH: small ? 50 : 54, arm: small ? 14 : 30, gap: small ? 6 : 10, ring: false };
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

/** Pulls a node inside the space (or the ring) when any corner of it is out; true when it was out. */
function keepIn(p: Place, s: Shape, w: number, h: number, ring: number | undefined): boolean {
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
  const x = Math.min(w / 2 - 4 - halfW(p, s), Math.max(-w / 2 + 4 + halfW(p, s), p.x));
  const y = p.y + Math.max(0, -h / 2 + 4 - top(p, s)) - Math.max(0, bottom(p, s) - (h / 2 - 4));
  const out = Math.abs(x - p.x) > 0.5 || Math.abs(y - p.y) > 0.5;
  p.x = x;
  p.y = y;
  return out;
}

/** One round of making room; true when nothing had to move. */
function part(all: Place[], s: Shape, w: number, h: number, ring: number | undefined): boolean {
  let clear = true;
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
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
    if (keepIn(a, s, w, h, ring)) clear = false;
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
  let best: Plan | undefined;
  for (let round = 0; round < 60; round++) {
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
    let clear = false;
    for (let k = 0; k < 260 && !clear; k++) clear = part(places, s, w, h, ring);
    best = { places, h, ring };
    if (clear) return best;
  }
  return best!;
}
