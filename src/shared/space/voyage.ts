// Where the person is in the galaxy. The map says where its camera is (shared/ui/nodes/free-map.ts), and the scene behind
// it goes along (shared/scenes/galaxy.ts), so that the planets, the clouds, the sun and the black hole are all seen by
// one and the same camera. Also the directions of the two lights.
import { back, lookOf, unit, wideOf, type Camera, type M3, type V3 } from "./flight";
import { seedOf } from "./kinds";
import type { Eye } from "./space";

/** The home of the galaxy: over a bank of violet clouds that falls to the right, islands of light above. */
const HOME: Eye = { x: -9, y: 0.2, z: 8, yaw: 0, pitch: -0.13, roll: 0.2 };
/** How far it is from one page to the next. */
const LEAP = 8.5;
/** Where the black hole is: so far away that only turning moves it. And the axis its disc turns round. */
export const HOLE = unit([0.12, 0.13, -1]);
const AXIS = unit([-0.3, 1, 0.12]);
/** Where the sun is: to the left of the black hole, a little behind us when we look at that. */
export const SUNWARD = unit([-0.92, 0.3, 0.1]);
/** One step between the planets is so many steps in the clouds, and how high over their bank the way goes. */
const WIDER = 0.85, OVER = 0.3;

/** The place that belongs to an address, for the pages without a map. */
export function placeOf(path: string): Eye {
  const eye = { ...HOME };
  for (const step of path.split("/").slice(1)) {
    const [a, b, c] = [seedOf(step), seedOf(`${step}.`), seedOf(`.${step}`)].map((v) => v - 0.5);
    eye.x += a * 11 - Math.sin(eye.yaw) * LEAP;
    eye.z -= Math.cos(eye.yaw) * LEAP;
    eye.y = 0.2 + b * 0.5;
    eye.yaw = c * 0.7;
    eye.roll = (a > 0 ? 1 : -1) * (0.1 + Math.abs(b) * 0.24);
  }
  return eye;
}

/** Where something far away is seen: as slopes from the middle of the screen; null behind us. */
export function farAt(look: M3, way: V3): [number, number] | null {
  const [a, b, c] = back(look, way);
  return c > -0.05 ? null : [a / -c, b / -c];
}
/** How the disc of the black hole leans on the screen. */
export function leanOf(look: M3) {
  const [a, b] = back(look, AXIS);
  return Math.atan2(-a, b);
}

/** How the camera has to look so that something far away (`way`) is seen at this part of the screen (0 to 1), leaning like this. */
export function aimed(x: number, y: number, roll: number, w: number, h: number, way: V3 = HOLE): Pick<Eye, "yaw" | "pitch" | "roll"> {
  const [wide, tall] = wideOf(w, h), want = [(x * 2 - 1) * wide, (1 - y * 2) * tall];
  let yaw = Math.atan2(-way[0], -way[2]), pitch = Math.asin(way[1]);
  const miss = (a: number, b: number) => {
    const at = farAt(lookOf({ yaw: a, pitch: b, roll }), way) ?? [9, 9];
    return [at[0] - want[0], at[1] - want[1]];
  };
  for (let i = 0; i < 12; i++) {
    const m = miss(yaw, pitch), s = 1e-3, p = miss(yaw + s, pitch).map((v, k) => (v - m[k]) / s), q = miss(yaw, pitch + s).map((v, k) => (v - m[k]) / s);
    const d = p[0] * q[1] - q[0] * p[1];
    if (Math.abs(d) < 1e-9) break;
    yaw -= Math.min(0.4, Math.max(-0.4, (m[0] * q[1] - q[0] * m[1]) / d));
    pitch -= Math.min(0.4, Math.max(-0.4, (p[0] * m[1] - m[0] * p[1]) / d));
  }
  return { yaw, pitch, roll };
}

/** The camera as the scene needs it. `hole`: the radius of the black hole in heights of the screen. */
export interface Here {
  at: number[];
  look: M3;
  /** On its way, and how fast (0 to 1). */
  moving: boolean;
  rush: number;
  hole: number;
}
/** Where the camera is going to rest: there the fine picture of the clouds is made. */
export interface Post {
  at: number[];
  look: M3;
}

let here: Here | null = null, post: Post | null = null, open = "";
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((f) => f());
/** A place between the planets as one in the clouds. Each open node has a space of its own: `off` is where that lies. */
const inClouds = (at: V3, off: V3) => [HOME.x + (at[0] + off[0]) * WIDER, OVER + (at[1] + off[1]) * WIDER, HOME.z + (at[2] + off[2]) * WIDER];

export const voyage = {
  /** The path that is open on the map. */
  path: () => open,
  post: () => post,
  here: () => here,
  /** The camera is going to rest here. */
  rest(path: string, cam: Camera, off: V3) {
    const at = inClouds(cam.at, off);
    if (post && open === path && post.at.every((v, i) => Math.abs(v - at[i]) < 1e-3) && post.look.every((v, i) => Math.abs(v - cam.turn[i]) < 1e-4)) return;
    [open, post] = [path, { at, look: cam.turn }];
    tell();
  },
  /** Where the camera is at this moment. */
  see(cam: Camera, off: V3, how: Pick<Here, "moving" | "rush" | "hole">) {
    here = { ...how, at: inClouds(cam.at, off), look: cam.turn };
  },
  /** The map is gone. */
  leave() {
    [here, post, open] = [null, null, ""];
  },
  /** Told when the person goes somewhere else. */
  on(f: () => void) {
    listeners.add(f);
    return () => void listeners.delete(f);
  },
};
