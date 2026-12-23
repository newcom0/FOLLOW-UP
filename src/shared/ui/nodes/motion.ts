// How the nodes move and how their arms look (the Nodes design; node-map.tsx draws them). Plain numbers only, tested
// in tests/unit/nodes.test.ts. The model is Yasser's reference of 23 December 2026 (Dribbble 2234864, "Circles on
// circles"): one big circle, small ones that shoot out of it on sticky arms, thick when short and thin when stretched.

export interface Mover {
  /** Its own place, from the hub's middle, and its size there. */
  hx: number;
  hy: number;
  r: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** How much bigger than usual it is now, how fast that changes, and what it is going to. */
  g: number;
  gv: number;
  goal: number;
  /** Seconds before it leaves the hub. */
  wait: number;
  /** In the hand: it goes where the mouse goes. */
  held?: boolean;
}

export const mover = (x: number, y: number, r: number, wait: number): Mover => ({ hx: x, hy: y, r, x: 0, y: 0, vx: 0, vy: 0, g: 1, gv: 0, goal: 1, wait });

const PULL = 105, DRAG = 11.5, GROW = 240, GROW_DRAG = 17, STEP = 1 / 120;

/** Moves every node by `dt` seconds towards its place, which itself sways a little with the time `t` (`sway` 0: not). */
export function step(all: Mover[], t: number, dt: number, sway = 1) {
  for (let left = Math.min(dt, 0.05); left > 0; left -= STEP) {
    const s = Math.min(STEP, left);
    all.forEach((m, i) => {
      if (m.wait > 0) {
        m.wait -= s;
        return;
      }
      m.gv += ((m.goal - m.g) * GROW - m.gv * GROW_DRAG) * s;
      m.g += m.gv * s;
      if (m.held) return;
      const turn = sway * 0.022 * Math.sin(t * 0.55 + i * 0.9);
      const long = 1 + sway * 0.018 * Math.sin(t * 0.8 + i * 1.7);
      const gx = (m.hx * Math.cos(turn) - m.hy * Math.sin(turn)) * long;
      const gy = (m.hx * Math.sin(turn) + m.hy * Math.cos(turn)) * long;
      m.vx += ((gx - m.x) * PULL - m.vx * DRAG) * s;
      m.vy += ((gy - m.y) * PULL - m.vy * DRAG) * s;
      m.x += m.vx * s;
      m.y += m.vy * s;
    });
  }
}

/** Everything in its place at once, still (someone who asked for less motion). */
export function rest(all: Mover[]) {
  for (const m of all) Object.assign(m, { x: m.hx, y: m.hy, vx: 0, vy: 0, g: 1, gv: 0, goal: 1, wait: 0 });
}

/** An arm's half-widths: where it leaves the hub, along it, and where it meets the node; and how long each flare is. */
export interface Arm {
  root: number;
  waist: number;
  tip: number;
  rootLen: number;
  tipLen: number;
  /** From the hub's edge to the node's. */
  from: number;
  to: number;
}

/** The arm between the hub and a node `d` away; none while the node is still inside the hub. */
export function armOf(hub: number, d: number, r: number, home: number, grown = 1): Arm | null {
  const from = hub - 2, to = d - r + 2;
  const long = to - from;
  if (long <= 1) return null;
  const usual = Math.max(1, home - r - hub);
  // Just out of the hub it is a thick drop; at its place a thin line; pulled further, thinner still.
  const stretch = long / usual;
  const thin = 2.1 * grown ** 2;
  const waist = stretch < 1 ? thin + (r * 0.72 - thin) * (1 - stretch) ** 1.8 : Math.max(0.9, thin / stretch ** 1.5);
  const rootLen = Math.min(long * 0.45, 20), tipLen = Math.min(long * 0.4, r * 0.62);
  return { root: Math.max(waist, Math.min(hub * 0.24, 13)), waist, tip: Math.max(waist, r * 0.42), rootLen, tipLen, from, to };
}

/** The small dots that circle the hub at the start and fall into it (the reference's first second). */
export const DOTS = Array.from({ length: 13 }, (_, i) => ({ turn: i * 2.4, far: 26 + ((i * 47) % 96), r: 2 + ((i * 5) % 7) * 0.75, ends: 0.42 + ((i * 7) % 11) * 0.075 }));

/** Where a dot is at `t` seconds, from the hub's middle; none once it has fallen in. */
export function dotAt(dot: (typeof DOTS)[number], t: number, hub: number) {
  if (t >= dot.ends) return null;
  const left = 1 - (t / dot.ends) ** 3;
  const turn = dot.turn + t * 1.5;
  const d = hub * 0.6 + (hub * 0.4 + dot.far) * left;
  return { x: Math.cos(turn) * d, y: Math.sin(turn) * d, r: dot.r };
}

/** How much of the ring is drawn at `t` seconds (0–1): two dots draw half of it each. */
export function ringAt(t: number) {
  const x = Math.min(1, Math.max(0, (t - 0.95) / 0.85));
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
}

/** Where the camera looks (the middle of the screen, on the map) and how near it is; and how fast these change. */
export interface Eye {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

const LOOK = 7.5;

/** Moves the camera towards `to`, without going past it; true while it still moves. */
export function look(eye: Eye, to: { x: number; y: number; z: number }, dt: number): boolean {
  for (let left = Math.min(dt, 0.05); left > 0; left -= STEP) {
    const s = Math.min(STEP, left);
    eye.vx += ((to.x - eye.x) * LOOK * LOOK - 2 * LOOK * eye.vx) * s;
    eye.vy += ((to.y - eye.y) * LOOK * LOOK - 2 * LOOK * eye.vy) * s;
    eye.vz += ((to.z - eye.z) * LOOK * LOOK - 2 * LOOK * eye.vz) * s;
    eye.x += eye.vx * s;
    eye.y += eye.vy * s;
    eye.z += eye.vz * s;
  }
  const near = Math.abs(to.x - eye.x) + Math.abs(to.y - eye.y) < 0.3 && Math.abs(to.z - eye.z) < 0.001 && Math.abs(eye.vx) + Math.abs(eye.vy) < 2;
  if (near) Object.assign(eye, to, { vx: 0, vy: 0, vz: 0 });
  return !near;
}
