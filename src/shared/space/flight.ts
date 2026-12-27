// The camera of the galaxy: where a planet is on the screen, the way from one planet to the next, and the flight into one.
// Made after a film the user sent (Yasser, 27 December 2026: "I want this type of animation and movement"): one long shot
// that the scroll wheel moves on, round one thing at a time. Every planet has a radius of 1. Plain numbers, tested in
// tests/unit/galaxy.test.ts.

export type V3 = readonly number[];
/** Three directions one after the other: right, up and back. */
export type M3 = readonly number[];
/** How the screen sees: how many pixels one step is at a distance of one, and the pixel straight ahead. */
export interface Lens {
  f: number;
  x: number;
  y: number;
}
/** Where the camera is, and how it is turned. */
export interface Camera {
  at: V3;
  turn: M3;
}
export const LEVEL: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const REST: Camera = { at: [0, 0, 0], turn: LEVEL };

export const by = (m: M3, v: V3): number[] => [0, 1, 2].map((i) => m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2]);
/** The same turn the other way. */
export const back = (m: M3, v: V3): number[] => [0, 1, 2].map((c) => m[c * 3] * v[0] + m[c * 3 + 1] * v[1] + m[c * 3 + 2] * v[2]);
export const join = (a: M3, b: M3): number[] => [0, 1, 2].flatMap((c) => by(a, b.slice(c * 3, c * 3 + 3)));
export const flip = (m: M3): number[] => [0, 1, 2].flatMap((r) => [m[r], m[3 + r], m[6 + r]]);
export const plus = (a: V3, b: V3, k = 1): number[] => a.map((v, i) => v + b[i] * k);
export const long = (v: V3) => Math.hypot(...v);
export const unit = (v: V3): number[] => v.map((x) => x / (long(v) || 1));
const between = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** Softly from 0 to 1 while x goes from a to b. */
export const part = (x: number, a: number, b: number) => {
  const v = between((x - a) / (b - a), 0, 1);
  return v * v * (3 - 2 * v);
};

/** The camera's right, up and back in space. */
export function lookOf({ yaw, pitch, roll }: { yaw: number; pitch: number; roll: number }): number[] {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const right = [cy, 0, -sy], up = [sy * sp, cp, cy * sp];
  return [...right.map((v, i) => v * cr + up[i] * sr), ...right.map((v, i) => -v * sr + up[i] * cr), sy * cp, -sp, cy * cp];
}
/** Half of what the camera sees, as slopes, on a screen of this shape. */
export function wideOf(w: number, h: number): [number, number] {
  const tall = 0.56 * Math.max(1, Math.min(1.35, h / w / 1.1));
  return [(tall * w) / h, tall];
}

/** Where a planet has to be, seen from the camera, to stand at this pixel with this radius on the screen. */
export function placeAt(lens: Lens, x: number, y: number, r: number): number[] {
  const [a, b] = [(x - lens.x) / lens.f, -(y - lens.y) / lens.f], out = Math.hypot(a, b), own = r / lens.f, way = Math.atan(own) + Math.atan(out - own), far = Math.hypot(1, 1 / own);
  const side = (far * Math.sin(way)) / (out || 1);
  return [a * side, b * side, -far * Math.cos(way)];
}

/** A planet as the camera sees it: its middle and its radius on the screen, how far it is (in its own radius), and its place from the camera. */
export interface Seen {
  x: number;
  y: number;
  r: number;
  far: number;
  at: number[];
  /** Some of it may be before us; else it is beside us or behind. */
  ahead: boolean;
}
/** Very near ones are as wide as half the sky: the edge that is nearer to the middle of the screen is where it is in truth. */
export function seenAt(lens: Lens, cam: Camera, ball: V3, size = 1): Seen {
  const at = back(cam.turn, plus(ball, cam.at, -1)).map((v) => v / size), far = Math.max(1.02, long(at)), own = 1 / Math.sqrt(far * far - 1);
  const way = Math.acos(between(-at[2] / far, -1, 1)) - Math.atan(own), out = Math.tan(Math.min(1.45, way)) + own, side = Math.hypot(at[0], at[1]) || 1;
  return { x: lens.x + (lens.f * out * at[0]) / side, y: lens.y - (lens.f * out * at[1]) / side, r: lens.f * own, far, at, ahead: way < 1.4 };
}
/** The turn that takes "towards us" to where the camera is, seen from a planet at this place: its own right, up and front. */
export function frontOf(at: V3): number[] {
  const [x, y, z] = unit(at).map((v) => -v), k = 1 / (1 + Math.max(-0.999, z));
  return [1 - x * x * k, -x * y * k, -x, -x * y * k, 1 - y * y * k, -y, x, y, z];
}

/** A turn as an axis as long as its angle, and back. */
export function axisOf(m: M3): number[] {
  const angle = Math.acos(between((m[0] + m[4] + m[8] - 1) / 2, -1, 1));
  const k = angle < 1e-5 ? 0.5 : angle / (2 * Math.sin(angle));
  return [(m[5] - m[7]) * k, (m[6] - m[2]) * k, (m[1] - m[3]) * k];
}
export function turnOf(axis: V3): number[] {
  const a = long(axis);
  if (a < 1e-6) return [...LEVEL];
  const [x, y, z] = axis.map((v) => v / a), c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c];
}
/** Part of the way from one turn to another. */
export const turned = (a: M3, b: M3, e: number) => join(a, turnOf(axisOf(join(flip(a), b)).map((v) => v * e)));

/** A place where the camera rests, the planet it stands before, and on which side of the screen that is (1: right). */
export interface Stop {
  cam: Camera;
  ball: V3;
  side: 1 | -1;
}
/** What stands on the screen at a stop: the planet's place from the camera, and how the camera is turned in space. */
export interface Stand {
  place: V3;
  turn: M3;
  side: 1 | -1;
  /** A number of its own, 0 to 1. */
  own: number;
}
/** The way past all of them: where it rests, and the gate beside each planet through which it goes on to the next. */
export interface Way {
  stops: Stop[];
  gates: number[][];
  /** We stand on a ground: the planets hang in its sky, and the way goes on under them (lands.ts). */
  down?: boolean;
}
/** How near the camera goes by, and how far it is from there to the next stop. */
export const PASS = 1.52;
const GAP = 4.8;

/** Lays the planets out in space, one after the other: from each stop the camera goes by its planet, and the next one is far behind it. */
export function wayOf(stands: readonly Stand[]): Way {
  const stops: Stop[] = [], gates: number[][] = [];
  let at = [0, 0, 0];
  stands.forEach((s, i) => {
    if (i) {
      // By the planet on its open side, and on between the two directions the camera looks in.
      const was = stops[i - 1], ways = [was.cam.turn, s.turn].map((m) => unit([-m[6], 0, -m[8]])), right = unit([was.cam.turn[0], 0, was.cam.turn[2]]);
      const low = was.ball[1] > was.cam.at[1] + 0.9 ? -0.12 : 0.16;
      const gate = plus(was.ball, right, -was.side * PASS);
      gate[1] = low + 0.2 * s.own;
      const on = unit(plus(ways[0], ways[1]));
      gates.push(gate);
      at = plus(gate, on, GAP);
      at[1] = 0.22 * (s.own - 0.5);
    }
    stops.push({ cam: { at, turn: s.turn }, ball: plus(at, by(s.turn, s.place)), side: s.side });
  });
  return { stops, gates };
}

/** On a ground: all of them are in one sky, each in another direction. */
export const skyOf = (stands: readonly Stand[]): Way => ({ stops: stands.map((s) => ({ cam: { at: [0, 0, 0], turn: s.turn }, ball: by(s.turn, s.place), side: s.side })), gates: [], down: true });

/** The camera on this way: at 2 it rests at the third stop, at 2.5 it is beside its planet. */
export function cameraOn(way: Way, s: number): Camera {
  const { stops, gates } = way, last = stops.length - 1;
  const i = between(Math.floor(s), 0, Math.max(0, last - 1)), u = between(s - i, 0, 1);
  if (!last || u <= 0) return stops[i].cam;
  if (u >= 1) return stops[i + 1].cam;
  if (way.down) return { at: stops[i].cam.at, turn: join(turned(stops[i].cam.turn, stops[i + 1].cam.turn, part(u, 0, 1)), turnOf([-0.05 * Math.sin(Math.PI * u) ** 2, 0, 0])) };
  // Slower near a stop, faster between them, and never quite still while the hand goes on.
  const run = (i + u * 0.42 + part(u, 0, 1) * 0.58) * 2;
  const point = (k: number) => (k < 0 ? stops[0].cam.at : k > last * 2 ? stops[last].cam.at : k % 2 ? gates[(k - 1) / 2] : stops[k / 2].cam.at);
  const k = Math.min(last * 2 - 1, Math.floor(run)), v = run - k, [a, b, c, d] = [point(k - 1), point(k), point(k + 1), point(k + 2)];
  let at = b.map((p, n) => 0.5 * (2 * p + (c[n] - a[n]) * v + (2 * a[n] - 5 * p + 4 * c[n] - d[n]) * v * v + (3 * p - a[n] - 3 * c[n] + d[n]) * v ** 3));
  // Never into one of them.
  for (const { ball } of [stops[i], stops[i + 1]]) {
    const to = plus(at, ball, -1), far = long(to);
    if (far < 1.3) at = plus(ball, to, 1.3 / (far || 1));
  }
  // It looks after the one it leaves, turns to the next, and leans into the bend.
  const { side } = stops[i], own = join(turnOf([0, -side * 0.3 * part(u, 0, 0.3) * (1 - part(u, 0.3, 0.62)), 0]), turnOf([0, 0, side * 0.13 * Math.sin(Math.PI * u) ** 2]));
  return { at, turn: join(turned(stops[i].cam.turn, stops[i + 1].cam.turn, part(u, 0.18, 0.94)), own) };
}

/** A flight round a planet that stays in sight: from where the camera is to a stop. */
export interface Flight {
  way: "into" | "back" | "along";
  /** How much of it is flown, 0 to 1, and the seconds it takes. */
  at: number;
  secs: number;
  from: Camera;
  to: Camera;
  /** The planet it goes round. */
  ball: V3;
}
export const SECS = { into: 2.7, back: 2.25, along: 1.3 };
/** Slowly off, fast in the middle, and a long soft arrival. */
export const ease = (u: number) => {
  const v = between(u, 0, 1), w = 1 - (1 - v) ** 1.35;
  return w * w * w * (w * (w * 6 - 15) + 10);
};
/** The camera on its flight: it swings round the planet, near over its ground, and out again to where it rests. */
export function cameraOf(f: Flight): Camera {
  if (f.at >= 1) return f.to;
  const e = ease(f.at), arc = Math.sin(Math.PI * e) ** 2, turn = turned(f.from.turn, f.to.turn, e);
  const [a, b] = [f.from, f.to].map((c) => back(c.turn, plus(f.ball, c.at, -1)));
  const [near, far] = [long(a), long(b)].sort((x, y) => x - y);
  const deep = f.way === "along" || far > 9 ? 0 : 0.4, reach = Math.exp(Math.log(long(a)) * (1 - e) + Math.log(long(b)) * e);
  const to = unit(plus(unit(a).map((v) => v * (1 - e)), unit(b), e).map((v, i) => v + (i === 2 ? -0.25 * arc : 0)));
  const away = Math.max(1.24, Math.min(reach, Math.max(near, reach * (1 - deep * arc))) * (1 - deep * 0.45 * arc));
  const lean = f.way === "along" ? 0 : (b[0] > a[0] ? -1 : 1) * 0.16 * arc;
  return { at: plus(f.ball, by(turn, to), -away), turn: join(turn, turnOf([0, 0, lean])) };
}
/** A flight down to the ground of a planet, or up from it: through its clouds, where one space ends and the next begins. */
export interface Trip {
  way: "into" | "back";
  at: number;
  secs: number;
  from: Camera;
  to: Camera;
  /** The planet we dive to in the space that we leave, and the one that we come from in the new one: its place and its size. */
  out: { ball: V3; size: number } | null;
  come: { ball: V3; size: number } | null;
  /** There is a ground under us: in the space that we leave, and in the new one. */
  down: readonly [boolean, boolean];
}
/** Halfway we are in the clouds; so high over the ground, in metres; and how near over the planet. */
export const MID = 0.5, LIFT = 2600, OVER = 1.08;
export const TRIP = { into: 3.3, back: 2.7 };
/** Where the camera is on such a flight, how high over the ground and how much of that is seen, and how thick the clouds are. */
export function tripAt(f: Trip): { cam: Camera; lift: number; show: number; veil: number; first: boolean } {
  const first = f.at < MID, k = first ? f.at / MID : Math.min(1, (f.at - MID) / (1 - MID)), veil = part(f.at, MID - 0.17, MID - 0.03) * (1 - part(f.at, MID + 0.04, MID + 0.3));
  // Slowly off and ever faster; then fast and with a long soft arrival. `e`: how far from where it rests.
  const e = first ? k ** 2.2 * (0.75 + 0.25 * k) : (1 - k) ** 2.7, cam = first ? f.from : f.to, near = first ? f.out : f.come, down = f.down[first ? 0 : 1], lean = (first ? -0.22 : 0.16) * e;
  const lift = down ? LIFT * e : 0, show = !down ? 0 : near ? (first ? 1 - part(k, 0.5, 0.95) : part(k, 0, 0.4)) : 1;
  if (near) {
    const a = back(cam.turn, plus(near.ball, cam.at, -1)), away = Math.exp(Math.log(long(a)) * (1 - e) + Math.log(OVER * near.size) * e);
    const to = unit(plus(unit(a).map((v) => v * (1 - part(e, 0, 0.8))), [0, 0, -1], part(e, 0, 0.8))), turn = join(cam.turn, turnOf([0, 0, lean]));
    return { cam: { at: plus(near.ball, by(turn, to), -away), turn }, lift, show, veil, first };
  }
  // No planet in sight: up from the ground or down to it, or straight on.
  const turn = join(cam.turn, turnOf([down ? (first ? 0.5 : -0.8) * part(e, 0, 0.9) : 0, 0, lean]));
  return { cam: { at: down ? cam.at : plus(cam.at, by(cam.turn, [0, 0, first ? -4 : 6]), e), turn }, lift, show, veil, first };
}
/** How fast it goes, 0 to 1. */
export const rushOf = (f: Flight | null) => (f && f.at < 1 ? Math.sin(Math.PI * ease(f.at)) ** 0.8 * (f.way === "along" ? 0.4 : 1) : 0);

/** The camera is never quite still: it floats round what it looks at. */
export const swayAt = (t: number): number[] => [Math.sin(t * 0.19), Math.sin(t * 0.137 + 1), Math.sin(t * 0.101 + 2)];
/** The stop where the way comes to rest once the hand lets go: the next one as soon as it was moved a little towards that. */
export const settled = (s: number, dir: number, last: number) => between(Math.round(s + 0.42 * Math.sign(dir)), 0, last);
/**
 * How fast it goes towards `goal`, soft at both ends: about 1.8 seconds to the next one ("a little slower", Yasser,
 * 27 December 2026), and faster when it is far.
 */
export function travel(s: number, v: number, goal: number, dt: number): [number, number] {
  const most = Math.max(1.1, Math.abs(goal - s) * 1.1), PULL = 3.4;
  for (let left = Math.min(dt, 0.05); left > 0; left -= 1 / 120) {
    const step = Math.min(1 / 120, left);
    v = between(v + ((goal - s) * PULL * PULL - 2 * PULL * v) * step, -most, most);
    s += v * step;
  }
  return Math.abs(goal - s) < 4e-4 && Math.abs(v) < 4e-3 ? [goal, 0] : [s, v];
}
