// What moves on the map, on the thread that draws: every circle's place this moment, the camera, and one picture of the
// lines under them. The website does the same in engine.ts, in the page; here React only says what is open (engine.ts
// sends it over once), and from then on nothing waits for it. Nothing runs once all is still.
// A function of this thread only knows the ones above it in its file: they stand in that order.
import { Skia, type SkPicture } from "@shopify/react-native-skia";
import { Platform } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { Look } from "@/shared/lib/look";
import { dressed, dressKnot, dressLink } from "./lines";
import { cornerOn, type Knot } from "./lines/base";
import type { Rect } from "./layout";
import { DOTS, type Arm, type Eye, type Mover } from "./motion";
import { armOn, dotOn, lookOn, restOn, stepOn } from "./moves";
import { makePen, type Pen } from "./pen";

// The way to hand a picture to a view of the drawing library from the thread that draws.
const { SkiaViewApi } = globalThis as unknown as { SkiaViewApi: { setJsiProperty: (view: number, name: string, value: unknown) => void } };

/** Where a circle is on the map, its size, how much of its words is seen, and how much of all of it. */
export interface Spot {
  x: number;
  y: number;
  s: number;
  o: number;
  f: number;
}
export interface View {
  x: number;
  y: number;
  z: number;
}

/** One circle, as the plan says it. */
export interface Cast {
  path: string;
  parent: string | null;
  role: "hub" | "past" | "leaf" | "dot";
  arm: "ink" | "soft" | "dash";
  kid: boolean;
  goes: boolean;
  takes: boolean;
  /** The side on which the star on its edge stands: left (-1), right (1), or it has none to press (0). */
  star: -1 | 0 | 1;
  /** Its place, from the one it came out of, and its size there. */
  x: number;
  y: number;
  r: number;
  /** Its words: over it, their room, and beside it for the way back. */
  up: boolean;
  w: number;
  h: number;
  /** A line of another circle passes behind them. */
  crossed: boolean;
  /** The colour of the plain circle under the drawn one; null where nothing is under it. */
  fill: string | null;
  tone: string;
  /** Its number in its colours, for the worlds' lights. */
  seed: number;
  /** When it leaves the open one, counted among the new ones. */
  late: number;
  at: SharedValue<Spot>;
}
/** All that is open now. */
export interface Plan {
  casts: Cast[];
  base: View;
  /** How far the camera may go: the middle of the screen stays over the map. */
  reach: Rect;
  w: number;
  h: number;
  /** The free height begins here; what is over it fades. */
  top: number;
  /** Another node or window than before: the camera goes there. */
  key: string;
  loading: boolean;
  /** Less motion was asked for: everything is in its place at once. */
  calm: boolean;
  /** The world's lines may move. */
  moves: boolean;
  look: Look;
  ink: string;
  soft: string;
  bg: string;
  text: string;
}

export interface Ball {
  cast: Cast;
  m: Mover;
  parent: Ball | null;
  x: number;
  y: number;
  size: number;
  /** Its words are there, 0 to 1; they come when it has arrived, and stay. */
  words: number;
  out: boolean;
  /** Going back into the one it came out of: so many seconds are left. */
  ends: number;
  told: Spot;
  /** What its view hears with the next picture. */
  due: Spot | null;
  bend: number;
}

/** What the hand does on the map (hand.ts). */
export interface Hand {
  mode: "none" | "wait" | "press" | "held" | "pan" | "pinch" | "pull";
  path: string;
  /** It came down on that circle's star. */
  star: boolean;
  /** Where it came down, where it is, and for how long. */
  x0: number;
  y0: number;
  x: number;
  y: number;
  time: number;
  /** When it came down, by the clock: a busy phone may draw nothing while it stays. */
  born: number;
  /** From the finger to the middle of the circle in it. */
  dx: number;
  dy: number;
  /** Two fingers: how far apart. */
  apart: number;
  /** How fast it goes, in points a second. */
  vx: number;
  vy: number;
  last: number;
  /** The circle that the one in the hand would go into. */
  onto: string;
  /** The last tap beside every circle, for a double one. */
  tapAt: number;
  tapX: number;
  tapY: number;
}

/** What the map tells the app. */
export type Told = (what: "touch" | "open" | "mark" | "hold" | "lift" | "over" | "drop" | "away" | "home" | "empty", path: string, on: string) => void;

export interface Stage {
  view: number;
  plan: Plan;
  balls: Ball[];
  eye: Eye;
  user: View;
  told: View;
  due: View | null;
  camera: SharedValue<View>;
  tell: Told;
  away: boolean;
  /** Seconds: since the start, of the world's lights, what is left to run at least, since the last touch. */
  clock: number;
  beat: number;
  busy: number;
  idle: number;
  loadFrom: number;
  seen: boolean;
  running: boolean;
  asleep: boolean;
  slow: boolean;
  last: number;
  glide: { vx: number; vy: number } | null;
  hand: Hand;
  dropped: { path: string; on: string; x: number; y: number } | null;
  ties: Record<string, Rect>;
  pen: Pen | null;
  picture: SkPicture | null;
  tick: (now: number) => void;
}

const GONE = 0.42;
/** In a world the lines go on moving (lights, wind) until nobody has touched the map for this long. */
const LIVELY = 120;
export const NEAREST = 1.9, FARTHEST = 0.42;

const knotOf = (b: Ball): Knot => {
  "worklet";
  return { x: b.x, y: b.y, r: b.size, role: b.cast.role, tone: b.cast.tone, arm: b.cast.arm, root: b.cast.parent === null };
};

const between = (x: number, lo: number, hi: number) => {
  "worklet";
  return Math.min(hi, Math.max(lo, x));
};
export function ballOf(stage: Stage, path: string): Ball | null {
  "worklet";
  for (const b of stage.balls) if (b.cast.path === path) return b;
  return null;
}

/** Where the camera belongs. */
export function aim(stage: Stage): View {
  "worklet";
  const { base } = stage.plan;
  return { x: base.x + stage.user.x, y: base.y + stage.user.y, z: between(base.z * stage.user.z, FARTHEST, NEAREST) };
}

/** Tells the app once when the map was moved away from where it belongs, and when it is back. */
export function say(stage: Stage, away: boolean) {
  "worklet";
  if (away === stage.away) return;
  stage.away = away;
  scheduleOnRN(stage.tell, away ? "away" : "home", "", "");
}

function lively(stage: Stage): boolean {
  "worklet";
  return stage.plan.moves && dressed(stage.plan.look) && stage.idle < LIVELY;
}

/* ── Drawing ── */

/** Adds one sticky arm to the path: from (x, y) along (ux, uy), wide at both ends and thin between them. */
function arm(pen: Pen, x: number, y: number, ux: number, uy: number, a: Arm | null) {
  "worklet";
  if (!a) return;
  const px = (along: number, across: number) => x + ux * along - uy * across, py = (along: number, across: number) => y + uy * along + ux * across;
  const { from, to, root, waist, tip, rootLen, tipLen } = a;
  const r1 = from + rootLen * 0.45, r2 = from + rootLen, t1 = to - tipLen, t2 = to - tipLen * 0.4, end = to + tip * 0.24;
  pen.move(px(from, root), py(from, root));
  pen.quad(px(r1, waist), py(r1, waist), px(r2, waist), py(r2, waist));
  pen.line(px(t1, waist), py(t1, waist));
  pen.quad(px(t2, waist), py(t2, waist), px(end, tip), py(end, tip));
  pen.line(px(end, -tip), py(end, -tip));
  pen.quad(px(t2, -waist), py(t2, -waist), px(t1, -waist), py(t1, -waist));
  pen.line(px(r2, -waist), py(r2, -waist));
  pen.quad(px(r1, -waist), py(r1, -waist), px(from, -root), py(from, -root));
  pen.close();
}

/** The way round a corner on which a line passes the fewest of the other circles (layout.ts, corner()). */
function bend(stage: Stage, b: Ball): number {
  "worklet";
  if (b.bend >= 0) return b.bend;
  const { hx, hy } = b.m;
  let best = 2, least = Infinity;
  for (let way = 0; way < 3; way++) {
    const c = cornerOn(0, 0, hx, hy, way);
    const points = c ? [{ x: 0, y: 0 }, c, { x: hx, y: hy }] : [{ x: 0, y: 0 }, { x: hx, y: hy }];
    let hit = way * 0.1;
    for (const o of stage.balls) {
      if (o === b || o.ends || o.cast.parent !== b.cast.parent) continue;
      for (let i = 1; i < points.length; i++) {
        const p = points[i - 1], q = points[i], lx = q.x - p.x, ly = q.y - p.y;
        const u = between(((o.m.hx - p.x) * lx + (o.m.hy - p.y) * ly) / (lx * lx + ly * ly || 1), 0, 1);
        const room = Math.sqrt((p.x + lx * u - o.m.hx) ** 2 + (p.y + ly * u - o.m.hy) ** 2) - o.m.r;
        // Its words are under it.
        if (room < 16) hit += (16 - room) / 8 + (room < 0 ? 4 : 0);
      }
    }
    if (hit < least) {
      least = hit;
      best = way;
    }
  }
  return (b.bend = best);
}

/** From a circle to the window, the form or the card that belongs to it. */
function ties(stage: Stage, pen: Pen) {
  "worklet";
  const { plan, eye } = stage;
  for (const path of Object.keys(stage.ties)) {
    const b = ballOf(stage, path), to = stage.ties[path];
    if (!b || b.ends || !to) continue;
    const x0 = (to.l - plan.w / 2) / eye.z + eye.x, x1 = (to.r - plan.w / 2) / eye.z + eye.x;
    const y0 = (to.t - plan.h / 2) / eye.z + eye.y, y1 = (to.b - plan.h / 2) / eye.z + eye.y;
    const tx = between(b.x, x0 + Math.min(26, (x1 - x0) / 2), x1 - Math.min(26, (x1 - x0) / 2));
    const ty = between(b.y, y0 + Math.min(30, (y1 - y0) / 2), y1 - Math.min(30, (y1 - y0) / 2));
    // To the nearest edge: sideways when it stands beside the circle, else up or down.
    const px = b.x < x0 ? x0 : b.x > x1 ? x1 : tx, py = b.x < x0 || b.x > x1 ? ty : b.y < y0 ? y0 : y1;
    const d = Math.sqrt((px - b.x) ** 2 + (py - b.y) ** 2);
    if (d <= b.size + 4) continue;
    if (dressed(plan.look)) dressLink(plan.look, pen, knotOf(b), { x: px, y: py, r: 0, role: "none", tone: b.cast.tone, arm: "ink", root: false }, "ink", stage.beat, b.cast.seed, 2);
    else {
      pen.begin();
      arm(pen, b.x, b.y, (px - b.x) / d, (py - b.y) / d, armOn(b.size, d + 12, 14, d + 12, 1.35));
      pen.fillStyle = plan.ink;
      pen.fill();
    }
  }
}

/** The first second, and while something loads: small dots fall into the open circle. */
function falling(stage: Stage, pen: Pen) {
  "worklet";
  const { plan, balls, loadFrom, clock } = stage;
  if (plan.calm) return;
  const t = loadFrom ? (clock - loadFrom) % 1.3 : clock;
  if (t >= 1.4) return;
  const hub = balls.find((b) => b.cast.role === "hub" && !b.ends);
  if (!hub) return;
  pen.begin();
  let any = false;
  for (const dot of DOTS) {
    const p = dotOn(dot, t, hub.size);
    if (!p) continue;
    pen.oval(hub.x + p.x, hub.y + p.y, p.r, p.r, 0);
    any = true;
  }
  if (!any) return;
  pen.fillStyle = dressed(plan.look) ? plan.text : plan.ink;
  pen.fill();
}

/** Something that can be completed, or put in a folder, is in the hand: its places show where, and one closes when it is over it. */
function carry(stage: Stage, pen: Pen) {
  "worklet";
  const { hand, balls, plan } = stage;
  if (hand.mode !== "pull") return;
  const b = ballOf(stage, hand.path);
  if (!b?.cast.goes) return;
  pen.strokeStyle = plan.text;
  pen.lineWidth = 2.5;
  pen.round = false;
  for (const o of balls) {
    if (o === b || !o.cast.takes || o.ends || o.cast.parent !== b.cast.parent) continue;
    pen.begin();
    pen.oval(o.x, o.y, o.size + 6, o.size + 6, 0);
    pen.dash = hand.onto === o.cast.path ? "" : "6,5";
    pen.stroke();
  }
  pen.dash = "";
}

/** The sticky arms: black, grey to what is finished, dotted to what can be made. */
function drawArms(stage: Stage, pen: Pen) {
  "worklet";
  const { plan, balls } = stage;
  for (const kind of ["soft", "dash", "ink"] as const) {
    pen.fillStyle = kind === "soft" ? plan.soft : plan.ink;
    // Each by itself: the card fills a few small shapes at once, and a large one with many turns slowly.
    for (const b of balls) {
      const { m, cast, parent: p } = b;
      if (!p || m.wait > 0 || (cast.arm === "dash" && b.ends ? "ink" : cast.arm) !== kind) continue;
      const d = Math.sqrt(m.x * m.x + m.y * m.y);
      if (d < 1) continue;
      const ux = m.x / d, uy = m.y / d;
      pen.begin();
      if (kind === "dash") {
        const from = p.size + 4, to = d - b.size - 3;
        if (to <= from) continue;
        pen.move(p.x + ux * from, p.y + uy * from);
        pen.line(p.x + ux * to, p.y + uy * to);
        pen.strokeStyle = plan.ink;
        pen.lineWidth = 1.6;
        pen.round = true;
        pen.dash = "1.5,6";
        pen.stroke();
        pen.dash = "";
        continue;
      }
      const far = Math.sqrt(m.hx * m.hx + m.hy * m.hy);
      const thick = cast.role === "hub" || cast.role === "past" ? 1.25 : cast.kid ? 0.8 * m.g : m.g;
      const shape = armOn(p.size, d, b.size, Math.max(far, p.size + b.size + 20), thick);
      // Several small ones leave a circle on one side: each a thin root of its own, not one black patch.
      if (shape && cast.kid) shape.root = Math.max(shape.waist, 3.5);
      arm(pen, p.x, p.y, ux, uy, shape);
      pen.fill();
    }
  }
  ties(stage, pen);
}

/** A world's own lines, and what stands round its circles. */
function drawDressed(stage: Stage, pen: Pen) {
  "worklet";
  const { plan, balls, beat } = stage;
  for (const b of balls) {
    if (!b.parent || b.m.wait > 0) continue;
    dressLink(plan.look, pen, knotOf(b.parent), knotOf(b), b.cast.arm, beat, b.cast.seed, plan.look === "cyberpunk" ? bend(stage, b) : 2);
  }
  ties(stage, pen);
  for (const b of balls) {
    if (b.ends || b.m.wait > 0) continue;
    dressKnot(plan.look, pen, knotOf(b), b.parent ? knotOf(b.parent) : null, beat, b.cast.seed);
  }
}

function draw(stage: Stage) {
  "worklet";
  const { plan, eye, balls } = stage;
  const pen = (stage.pen ??= makePen());
  const recorder = Skia.PictureRecorder();
  const c = (pen.c = recorder.beginRecording(Skia.XYWHRect(0, 0, plan.w, plan.h)));
  const world = dressed(plan.look);
  c.save();
  c.translate(plan.w / 2 - eye.x * eye.z, plan.h / 2 - eye.y * eye.z);
  c.scale(eye.z, eye.z);
  if (world) drawDressed(stage, pen);
  else drawArms(stage, pen);
  falling(stage, pen);
  // Where a line passes behind a name, the page's own colour is under the name.
  for (const b of balls) {
    const { cast } = b;
    if (!cast.crossed || b.ends || !b.words) continue;
    pen.globalAlpha = (world ? 0.55 : 0.92) * b.words;
    pen.pill(b.x - cast.w / 2 - 4, cast.up ? b.y - b.size - 6 - cast.h : b.y + b.size + 4, cast.w + 8, cast.h + 3, 8, plan.bg);
  }
  pen.globalAlpha = 1;
  // The circles themselves are views over this picture. The same circle, plain, is in the picture too: whichever of the
  // two is one frame behind, no line ever ends in the air. The ones that go away are only here.
  for (const top of [false, true])
    for (const b of balls) if (b.cast.fill && (b.cast.role === "hub" || b.cast.role === "past") === top) pen.disc(b.x, b.y, b.size - (b.ends ? 0 : 0.5), b.cast.fill);
  carry(stage, pen);
  c.restore();
  if (plan.top > 0) pen.fadeTop(plan.w, plan.top - 6, plan.top + 12);
  const picture = recorder.finishRecordingAsPicture();
  recorder.dispose();
  SkiaViewApi.setJsiProperty(stage.view, "picture", picture);
  stage.picture?.dispose();
  stage.picture = picture;
}

/**
 * Android shows a canvas one picture later than the views over it. The views wait for it, or a line and its circle would
 * stand apart while they move.
 */
const LATER = Platform.OS === "android";

/** Where every circle is now; tells it to the circles that have changed. True while something is still to come. */
function place(stage: Stage, dt: number): boolean {
  "worklet";
  const { eye, plan, balls } = stage;
  // Without a step there is no next picture to wait for.
  const later = LATER && dt > 0;
  let comes = false;
  for (const b of balls) {
    const { m, cast, parent } = b;
    b.x = (parent?.x ?? 0) + m.x;
    b.y = (parent?.y ?? 0) + m.y;
    const d = Math.sqrt(m.x * m.x + m.y * m.y), far = Math.sqrt(m.hx * m.hx + m.hy * m.hy);
    const born = cast.parent === null || b.ends ? 1 : m.wait > 0 ? 0 : Math.min(1, d / Math.max(1, far * 0.55));
    b.size = Math.max(0, m.r * m.g * (0.3 + 0.7 * born));
    if (b.ends) continue;
    if (b.due) {
      cast.at.value = b.due;
      b.due = null;
    }
    // Its words come once it is nearly there, and then stay.
    if (!b.out && m.wait <= 0 && d >= far * 0.8) b.out = true;
    // Over the one that takes it, only that one's name is read.
    const hush = stage.dropped?.path === cast.path || (stage.hand.onto !== "" && stage.hand.path === cast.path);
    if (b.out && (hush ? b.words > 0 : b.words < 1)) {
      b.words = hush ? Math.max(0, b.words - dt / 0.14) : dt ? Math.min(1, b.words + dt / 0.26) : 1;
      comes = true;
    }
    // Under the bar at the top everything fades.
    const head = (b.y - eye.y) * eye.z + plan.h / 2 + b.size * eye.z * 0.6;
    const f = plan.top > 0 ? between((head - plan.top + 26) / 26, 0, 1) : 1;
    const t = b.told;
    if (Math.abs(b.x - t.x) < 0.04 && Math.abs(b.y - t.y) < 0.04 && Math.abs(b.size - t.s) < 0.02 && b.words === t.o && f === t.f) continue;
    b.told = { x: b.x, y: b.y, s: b.size, o: b.words, f };
    if (later) {
      b.due = b.told;
      comes = true;
    } else cast.at.value = b.told;
  }
  const { told } = stage;
  if (stage.due) {
    stage.camera.value = stage.due;
    stage.due = null;
  }
  if (told.x !== eye.x || told.y !== eye.y || told.z !== eye.z) {
    stage.told = { x: eye.x, y: eye.y, z: eye.z };
    if (later) {
      stage.due = stage.told;
      comes = true;
    } else stage.camera.value = stage.told;
  }
  return comes;
}

/** Runs for at least so many seconds. */
export function wake(stage: Stage, seconds: number) {
  "worklet";
  stage.busy = Math.max(stage.busy, seconds);
  if (!stage.plan || stage.asleep) return;
  if (stage.plan.calm && stage.hand.mode !== "pull") {
    // Less motion: all of it is where it belongs, at once.
    const all: Mover[] = [];
    for (const b of stage.balls) if (b.ends <= 0) all.push(b.m);
    const kept = stage.hand.mode === "press" ? ballOf(stage, stage.hand.path) : null;
    restOn(all);
    if (kept) kept.m.g = kept.m.goal = 1.08;
    stage.balls = stage.balls.filter((b) => b.ends <= 0);
    const to = aim(stage);
    Object.assign(stage.eye, to, { vx: 0, vy: 0, vz: 0 });
    stage.clock = 99;
    for (const b of stage.balls) b.words = 1;
    place(stage, 0);
    draw(stage);
    // Only a finger that waits on a circle needs the clock.
    if (stage.hand.mode !== "press") return;
  }
  if (stage.running) return;
  stage.running = true;
  stage.slow = false;
  stage.last = 0;
  requestAnimationFrame(stage.tick);
}

/** The hand has left the map: beyond its edge it comes back by itself. */
export function settle(stage: Stage) {
  "worklet";
  const { base, reach } = stage.plan, { user } = stage;
  user.x = between(base.x + user.x, reach.l, reach.r) - base.x;
  user.y = between(base.y + user.y, reach.t, reach.b) - base.y;
  say(stage, Math.abs(user.x) + Math.abs(user.y) > 60 || Math.abs(user.z - 1) > 0.08);
  wake(stage, 0.3);
}

/** After the finger has left, the map goes on by itself, slower and slower. */
function glide(stage: Stage, dt: number) {
  "worklet";
  const g = stage.glide!, { eye, user, plan } = stage;
  const dx = (g.vx * dt) / eye.z, dy = (g.vy * dt) / eye.z;
  user.x -= dx;
  user.y -= dy;
  eye.x -= dx;
  eye.y -= dy;
  const x = plan.base.x + user.x, y = plan.base.y + user.y;
  const over = x < plan.reach.l || x > plan.reach.r || y < plan.reach.t || y > plan.reach.b;
  const less = Math.exp(-dt * (over ? 16 : 2.6));
  g.vx *= less;
  g.vy *= less;
  if (Math.abs(g.vx) + Math.abs(g.vy) > 14) return;
  stage.glide = null;
  settle(stage);
}

function frame(stage: Stage, now: number) {
  "worklet";
  if (stage.asleep) {
    stage.running = false;
    return;
  }
  // Only the lights move: half as many pictures are as smooth, for half of the work.
  if (stage.slow && now - stage.last < 28) return void requestAnimationFrame(stage.tick);
  const went = stage.last ? (now - stage.last) / 1000 : 1 / 60, dt = between(went, 0, 0.05);
  stage.last = now;
  stage.clock += dt;
  stage.idle += dt;
  stage.busy = Math.max(0, stage.busy - dt);
  const alive = lively(stage), { hand, plan } = stage;
  if (alive) stage.beat += dt;

  // A finger that stays on a circle asks what it is.
  if (hand.mode === "press" && (hand.time += went) > 0.36) {
    hand.mode = "held";
    scheduleOnRN(stage.tell, "hold", hand.path, "");
  }
  if (stage.glide) glide(stage, dt);

  let moves = false;
  if (!plan.calm) {
    const all: Mover[] = [];
    let gone = false;
    for (const b of stage.balls) {
      if (b.ends > 0 && (b.ends -= dt) <= 0) {
        b.ends = -1;
        gone = true;
      } else all.push(b.m);
    }
    if (gone) stage.balls = stage.balls.filter((b) => b.ends >= 0);
    stepOn(all, dt);
    for (const m of all) if (m.wait > 0 || m.held || Math.abs(m.vx) + Math.abs(m.vy) > 1.2 || Math.abs(m.gv) > 0.02) moves = true;
  } else if (hand.mode === "pull") moves = true;
  const goes = hand.mode !== "pan" && hand.mode !== "pinch" && !stage.glide && lookOn(stage.eye, aim(stage), plan.calm ? 0.05 : dt);
  if (place(stage, dt)) moves = true;
  draw(stage);
  const on = moves || goes || !!stage.glide || (plan.loading && !plan.calm) || stage.busy > 0 || hand.mode === "press" || hand.mode === "pan" || hand.mode === "pinch";
  stage.slow = !on && alive;
  if (on || alive) requestAnimationFrame(stage.tick);
  else stage.running = false;
}

export function makeStage(view: number, camera: SharedValue<View>, tell: Told): Stage {
  "worklet";
  const stage: Stage = {
    view,
    plan: null as unknown as Plan,
    balls: [],
    eye: { x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0 },
    user: { x: 0, y: 0, z: 1 },
    told: { x: NaN, y: 0, z: 0 },
    due: null,
    camera,
    tell,
    away: false,
    clock: 0,
    beat: 30,
    busy: 0,
    idle: 0,
    loadFrom: 0,
    seen: false,
    running: false,
    asleep: false,
    slow: false,
    last: 0,
    glide: null,
    hand: { mode: "none", path: "", x0: 0, y0: 0, x: 0, y: 0, time: 0, born: 0, dx: 0, dy: 0, apart: 0, vx: 0, vy: 0, last: 0, onto: "", star: false, tapAt: -9, tapX: 0, tapY: 0 },
    dropped: null,
    ties: {},
    pen: null,
    picture: null,
    tick: () => {},
  };
  stage.tick = (now: number) => frame(stage, now);
  return stage;
}

/** What is open now has changed: the ones already here go to their new place, new ones start inside the open one, one after another. */
export function play(stage: Stage, plan: Plan) {
  "worklet";
  const { balls: was, plan: before } = stage;
  const early = was.length > 0;
  const next: Ball[] = [];
  const byPath: Record<string, Ball> = {}, old: Record<string, Ball> = {};
  for (const b of was) old[b.cast.path] = b;
  // New data can come while a circle is in the hand, or lies on the one that takes it while its question is open: it stays there.
  const { hand, dropped } = stage, on = dropped ? plan.casts.find((c) => c.path === dropped.on && c.takes) : undefined;
  if (hand.mode === "pull" && !plan.casts.some((c) => c.path === hand.path && c.role === "leaf")) {
    hand.mode = "none";
    hand.onto = "";
  }
  for (const cast of plan.casts) {
    const parent = cast.parent === null ? null : (byPath[cast.parent] ?? null);
    const b = old[cast.path];
    if (b) {
      const m = b.m;
      // Its size goes from what it is to what it will be.
      if (m.r !== cast.r) m.g = (m.g * m.r) / cast.r;
      const lies = on && dropped && dropped.path === cast.path && !b.ends ? on : null;
      m.hx = (lies ?? cast).x;
      m.hy = (lies ?? cast).y;
      m.r = cast.r;
      m.held = hand.mode === "pull" && hand.path === cast.path;
      if (lies && dropped) {
        // Its own place, for when the answer is no.
        dropped.x = cast.x;
        dropped.y = cast.y;
      } else if (b.ends > 0 || b.cast.role !== cast.role || (m.goal !== 1 && hand.path !== cast.path && hand.onto !== cast.path)) m.goal = 1;
      if (b.ends > 0) m.wait = 0;
      if (b.cast.role !== cast.role) b.bend = -1;
      if (b.cast.x !== cast.x || b.cast.y !== cast.y) b.bend = -1;
      b.cast = cast;
      b.parent = parent;
      b.ends = 0;
      // Its view may be a new one, that has heard nothing yet.
      b.told = { x: NaN, y: 0, s: 0, o: 0, f: 1 };
      next.push((byPath[cast.path] = b));
    } else {
      const leaf = cast.role === "leaf";
      const m: Mover = { hx: cast.x, hy: cast.y, r: cast.r, x: leaf ? 0 : cast.x, y: leaf ? 0 : cast.y, vx: 0, vy: 0, g: 1, gv: 0, goal: 1, wait: leaf ? (early ? (stage.seen ? 0.12 : 0.3) : 0.42) + cast.late * 0.03 : 0 };
      next.push((byPath[cast.path] = { cast, m, parent, x: 0, y: 0, size: cast.r, words: 0, out: false, ends: 0, told: { x: NaN, y: 0, s: 0, o: 0, f: 1 }, due: null, bend: -1 }));
    }
  }
  // What is no longer open goes back into the one it came out of, or into the one it was let go on.
  if (!plan.calm)
    for (const b of was) {
      if (byPath[b.cast.path] || b.ends < 0) continue;
      const into = stage.dropped?.path === b.cast.path ? byPath[stage.dropped.on] : undefined;
      b.m.hx = into?.m.hx ?? 0;
      b.m.hy = into?.m.hy ?? 0;
      b.m.goal = 0.2;
      b.m.wait = 0;
      b.m.held = false;
      if (!b.ends) b.ends = GONE;
      b.parent = b.cast.parent === null ? null : (byPath[b.cast.parent] ?? (b.parent && b.parent.ends ? b.parent : null));
      next.push(b);
    }
  stage.balls = next;
  if (dropped && (!on || !byPath[dropped.path])) stage.dropped = null;
  stage.plan = plan;
  if (!before || before.key !== plan.key) {
    stage.user = { x: 0, y: 0, z: 1 };
    stage.glide = null;
    say(stage, false);
  }
  if (before && before.look !== plan.look) {
    stage.pen?.free();
    stage.pen = null;
  }
  if (!early) {
    stage.eye.x = plan.base.x;
    stage.eye.y = plan.base.y;
    stage.eye.z = plan.base.z;
  }
  if (plan.loading && !stage.loadFrom) stage.loadFrom = stage.clock + 0.001;
  if (!plan.loading) stage.loadFrom = 0;
  stage.seen = !plan.loading;
  wake(stage, 1.6);
}

/** The app went to the background, or came back. */
export function rests(stage: Stage, asleep: boolean) {
  "worklet";
  stage.asleep = asleep;
  if (!asleep) wake(stage, 0.1);
}

export function leave(stage: Stage) {
  "worklet";
  stage.asleep = true;
  stage.balls = [];
  stage.picture?.dispose();
  stage.pen?.free();
  stage.picture = stage.pen = null;
}
