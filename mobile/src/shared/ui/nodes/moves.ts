// The website's sums of how the circles move and how their arms look (motion.ts), once more as worklets: on the phone
// they run on the thread that draws, sixty times a second and more, whatever the rest of the app is doing. The numbers
// that motion.ts keeps to itself are repeated here; scripts/nodes.test.mjs runs both side by side and wants the same.
import type { Arm, DOTS, Eye, Mover } from "./motion";

const PULL = 105, DRAG = 11.5, GROW = 240, GROW_DRAG = 17, STEP = 1 / 120, LOOK = 7.5;

/** motion.ts, step(): every node on its way to its place. */
export function stepOn(all: Mover[], dt: number) {
  "worklet";
  for (let left = Math.min(dt, 0.05); left > 0; left -= STEP) {
    const s = Math.min(STEP, left);
    for (let i = 0; i < all.length; i++) {
      const m = all[i];
      if (m.wait > 0) {
        m.wait -= s;
        continue;
      }
      m.gv += ((m.goal - m.g) * GROW - m.gv * GROW_DRAG) * s;
      m.g += m.gv * s;
      if (m.held) continue;
      m.vx += ((m.hx - m.x) * PULL - m.vx * DRAG) * s;
      m.vy += ((m.hy - m.y) * PULL - m.vy * DRAG) * s;
      m.x += m.vx * s;
      m.y += m.vy * s;
    }
  }
}

/** motion.ts, rest(): everything in its place at once. */
export function restOn(all: Mover[]) {
  "worklet";
  for (const m of all) {
    m.x = m.hx;
    m.y = m.hy;
    m.vx = m.vy = m.gv = m.wait = 0;
    m.g = m.goal = 1;
  }
}

/** motion.ts, look(): the camera on its way; true while it still moves. */
export function lookOn(eye: Eye, to: { x: number; y: number; z: number }, dt: number): boolean {
  "worklet";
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
  if (near) {
    eye.x = to.x;
    eye.y = to.y;
    eye.z = to.z;
    eye.vx = eye.vy = eye.vz = 0;
  }
  return !near;
}

/** motion.ts, armOf(): the arm between a hub and a node `d` away; none while the node is still inside the hub. */
export function armOn(hub: number, d: number, r: number, home: number, grown = 1): Arm | null {
  "worklet";
  const from = hub - 2, to = d - r + 2;
  const long = to - from;
  if (long <= 1) return null;
  const usual = Math.max(1, home - r - hub);
  const stretch = long / usual;
  const thin = 2.1 * grown ** 2;
  const waist = stretch < 1 ? thin + (r * 0.72 - thin) * (1 - stretch) ** 1.8 : Math.max(0.9, thin / stretch ** 1.5);
  const rootLen = Math.min(long * 0.45, 20), tipLen = Math.min(long * 0.4, r * 0.62);
  return { root: Math.max(waist, Math.min(hub * 0.24, 13)), waist, tip: Math.max(waist, r * 0.42), rootLen, tipLen, from, to };
}

/** motion.ts, dotAt(): one of the dots that fall into the big circle, `t` seconds after they began. */
export function dotOn(dot: (typeof DOTS)[number], t: number, hub: number): { x: number; y: number; r: number } | null {
  "worklet";
  if (t >= dot.ends) return null;
  const left = 1 - (t / dot.ends) ** 3;
  const turn = dot.turn + t * 1.5;
  const d = hub * 0.6 + (hub * 0.4 + dot.far) * left;
  return { x: Math.cos(turn) * d, y: Math.sin(turn) * d, r: dot.r };
}
