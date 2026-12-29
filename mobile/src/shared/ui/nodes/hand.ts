// The hand on the map, on the thread that draws: a circle answers the finger at once, one finger moves the map, two make
// it larger, and a circle that is held can be pulled off its place. The app is only told what came of it.
import { scheduleOnRN } from "react-native-worklets";
import { aim, ballOf, FARTHEST, NEAREST, say, settle, wake, type Ball, type Stage } from "./stage";

export interface Finger {
  id: number;
  x: number;
  y: number;
}

/** A finger may tremble so far before it moves anything. */
const STILL = 9;
/** Two taps within so many milliseconds are one double tap. */
const TWICE = 300;

const mapX = (stage: Stage, x: number) => {
  "worklet";
  return (x - stage.plan.w / 2) / stage.eye.z + stage.eye.x;
};
const mapY = (stage: Stage, y: number) => {
  "worklet";
  return (y - stage.plan.h / 2) / stage.eye.z + stage.eye.y;
};

/** The circle under a finger: at least a thumb wide, its words belong to it, and of two the nearer one. */
export function under(stage: Stage, sx: number, sy: number): Ball | null {
  "worklet";
  if (sy < stage.plan.top - 24) return null;
  const x = mapX(stage, sx), y = mapY(stage, sy), thumb = 25 / stage.eye.z;
  let best: Ball | null = null, least = Infinity;
  for (const b of stage.balls) {
    const { cast } = b;
    if (b.ends || cast.role === "dot" || b.m.wait > 0) continue;
    const dx = x - b.x, dy = y - b.y, d = Math.sqrt(dx * dx + dy * dy);
    let over = Infinity;
    if (cast.kid) {
      // The small ones stand close: only right on them, and never instead of the one they belong to.
      const own = b.parent ? Math.sqrt((x - b.parent.x) ** 2 + (y - b.parent.y) ** 2) - b.parent.size : 9;
      if (d <= 13 && own > 3) over = d - 60;
    } else if (d <= Math.max(b.size + 6, thumb) || (cast.role === "past" && d <= b.size + 30)) over = d - b.size;
    else if (b.words > 0.5 && cast.role === "leaf") {
      const from = cast.up ? -b.size - 6 - cast.h : b.size, to = cast.up ? -b.size : b.size + 8 + cast.h;
      if (Math.abs(dx) <= cast.w / 2 + 5 && dy >= from && dy <= to) over = Math.abs(dy) - b.size;
    } else if (b.words > 0.5 && cast.role === "past" && Math.abs(dy) < 24 && dx > 0 && dx < b.size + 34 + cast.w) over = 1;
    if (over < least) {
      least = over;
      best = b;
    }
  }
  return best;
}

/** From the middle of a circle to its star, in parts of its size. */
export const STAR = 0.74;
/** The circle on whose star the finger is. */
function starred(stage: Stage, sx: number, sy: number): Ball | null {
  "worklet";
  const x = mapX(stage, sx), y = mapY(stage, sy), thumb = 22 / stage.eye.z;
  for (const b of stage.balls) if (b.cast.star && !b.ends && Math.sqrt((x - b.x - b.cast.star * STAR * b.size) ** 2 + (y - b.y + STAR * b.size) ** 2) <= thumb) return b;
  return null;
}

function swell(b: Ball | null, on: boolean) {
  "worklet";
  if (!b || b.ends) return;
  b.m.goal = !on ? 1 : b.cast.kid ? 1.7 : b.cast.role === "hub" ? 1.07 : 1.17;
  // It answers the finger at once: the spring gets a push, not only a new end.
  if (on) b.m.gv = Math.max(b.m.gv, b.cast.role === "hub" ? 0.9 : 2.4);
}

/** The circle goes with the finger; over one that takes it (the completed ones, a folder), that one opens. */
function pull(stage: Stage, x: number, y: number) {
  "worklet";
  const { hand } = stage, b = ballOf(stage, hand.path);
  hand.x = x;
  hand.y = y;
  if (!b?.parent) return;
  const { m, parent } = b;
  m.held = true;
  m.x = mapX(stage, x) + hand.dx - parent.x;
  m.y = mapY(stage, y) + hand.dy - parent.y;
  m.vx = m.vy = 0;
  const bx = parent.x + m.x, by = parent.y + m.y;
  let taker: Ball | undefined, far = Infinity;
  for (const o of b.cast.goes ? stage.balls : []) {
    if (o === b || !o.cast.takes || o.ends || o.cast.parent !== b.cast.parent) continue;
    const d = Math.sqrt((o.x - bx) ** 2 + (o.y - by) ** 2);
    if (d < far) [taker, far] = [o, d];
  }
  const onto = taker && far < taker.m.r * 1.25 + b.size * 0.6 ? taker.cast.path : "";
  if (onto !== hand.onto) {
    const was = hand.onto ? ballOf(stage, hand.onto) : undefined;
    if (was) was.m.goal = 1;
    hand.onto = onto;
    if (onto) {
      taker!.m.goal = 1.35;
      scheduleOnRN(stage.tell, "over", hand.path, onto);
    }
  }
  wake(stage, 0.4);
}

/** Back to where the map belongs. */
export function centre(stage: Stage) {
  "worklet";
  stage.user = { x: 0, y: 0, z: 1 };
  stage.glide = null;
  say(stage, false);
  wake(stage, 0.9);
}

/** The question was answered with no: the circle goes back to its place. */
export function back(stage: Stage, path: string) {
  "worklet";
  const was = stage.dropped, b = ballOf(stage, path);
  if (was?.path !== path) return;
  stage.dropped = null;
  if (!b || b.ends) return;
  b.m.hx = was.x;
  b.m.hy = was.y;
  b.m.goal = 1;
  wake(stage, 0.9);
}

export function down(stage: Stage, all: Finger[], ms: number) {
  "worklet";
  const { hand } = stage;
  if (!stage.plan) return;
  // The question stands before the map: a finger here says that it is over. What still lies there was not taken.
  if (stage.dropped) back(stage, stage.dropped.path);
  stage.idle = 0;
  stage.glide = null;
  if (all.length >= 2) {
    if (hand.mode === "pull") return;
    if (hand.mode === "press" || hand.mode === "held") swell(ballOf(stage, hand.path), false);
    // The map moves under it now: a card that stands beside a circle would stay behind.
    if (hand.mode === "held") scheduleOnRN(stage.tell, "empty", "", "");
    const [a, b] = all;
    hand.mode = "pinch";
    hand.path = "";
    hand.apart = Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
    hand.x = (a.x + b.x) / 2;
    hand.y = (a.y + b.y) / 2;
    hand.vx = hand.vy = 0;
    return;
  }
  const { x, y } = all[0], star = starred(stage, x, y), b = star ?? under(stage, x, y);
  hand.x0 = hand.x = x;
  hand.y0 = hand.y = y;
  hand.vx = hand.vy = 0;
  hand.time = 0;
  hand.born = ms;
  hand.last = 0;
  hand.path = b?.cast.path ?? "";
  hand.star = !!star;
  hand.mode = b ? "press" : "wait";
  if (b) {
    hand.dx = b.x - mapX(stage, x);
    hand.dy = b.y - mapY(stage, y);
    swell(b, true);
  }
  scheduleOnRN(stage.tell, b ? "touch" : "empty", hand.path, "");
  // The map may still be on its way: the hand stops it where it is.
  wake(stage, 0.5);
}

/** True once the map has the finger for itself. */
export function moved(stage: Stage, all: Finger[], ms: number): boolean {
  "worklet";
  const { hand, eye, user, plan } = stage;
  if (!plan || hand.mode === "none") return false;
  stage.idle = 0;
  if (hand.mode === "pinch") {
    if (all.length < 2) return true;
    const [a, b] = all, now = Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    // The place between the fingers stays between them.
    const z = Math.min(NEAREST, Math.max(FARTHEST, eye.z * (hand.apart > 8 ? now / hand.apart : 1)));
    const wx = mapX(stage, hand.x), wy = mapY(stage, hand.y);
    eye.z = z;
    eye.x = wx - (x - plan.w / 2) / z;
    eye.y = wy - (y - plan.h / 2) / z;
    eye.vx = eye.vy = eye.vz = 0;
    user.x = eye.x - plan.base.x;
    user.y = eye.y - plan.base.y;
    user.z = z / plan.base.z;
    hand.apart = now;
    hand.x = x;
    hand.y = y;
    wake(stage, 0.3);
    return true;
  }
  const { x, y } = all[0], far = Math.sqrt((x - hand.x0) ** 2 + (y - hand.y0) ** 2);
  if (hand.mode === "pull") {
    pull(stage, x, y);
    return true;
  }
  if (hand.mode === "held") {
    if (far < STILL) return true;
    const b = ballOf(stage, hand.path);
    if (!b || b.cast.role !== "leaf" || !b.parent) return true;
    hand.mode = "pull";
    scheduleOnRN(stage.tell, "lift", hand.path, "");
    pull(stage, x, y);
    return true;
  }
  if (hand.mode === "press" || hand.mode === "wait") {
    if (far < STILL) return false;
    swell(ballOf(stage, hand.path), false);
    hand.mode = "pan";
    hand.path = "";
    // It starts from where the finger is now, or the map would jump.
    hand.x = x;
    hand.y = y;
    hand.last = ms;
    // Where the camera was going is no matter any more.
    user.x = eye.x - plan.base.x;
    user.y = eye.y - plan.base.y;
    user.z = eye.z / plan.base.z;
    eye.vx = eye.vy = eye.vz = 0;
    return true;
  }
  let dx = x - hand.x, dy = y - hand.y;
  const dt = Math.max(1, ms - hand.last) / 1000;
  // Speed for the way it goes on by itself: the last few moves count.
  const part = Math.min(1, dt / 0.05);
  hand.vx += (dx / dt - hand.vx) * part;
  hand.vy += (dy / dt - hand.vy) * part;
  hand.last = ms;
  hand.x = x;
  hand.y = y;
  // Beyond the edge of the map it follows more and more slowly.
  const { reach, base } = plan, cx = base.x + user.x, cy = base.y + user.y;
  if ((cx < reach.l && dx > 0) || (cx > reach.r && dx < 0)) dx *= 0.35;
  if ((cy < reach.t && dy > 0) || (cy > reach.b && dy < 0)) dy *= 0.35;
  user.x -= dx / eye.z;
  user.y -= dy / eye.z;
  eye.x -= dx / eye.z;
  eye.y -= dy / eye.z;
  wake(stage, 0.2);
  return true;
}

/** A finger has left; `all` are the ones still down. */
export function up(stage: Stage, all: Finger[], ms: number, cancelled: boolean) {
  "worklet";
  const { hand } = stage;
  if (!stage.plan || hand.mode === "none") return;
  if (all.length) {
    // One finger is left of two: the map goes on from there.
    if (hand.mode !== "pinch" || all.length > 1) return;
    hand.mode = "pan";
    hand.x = all[0].x;
    hand.y = all[0].y;
    hand.vx = hand.vy = 0;
    hand.last = 0;
    return;
  }
  const { mode, path } = hand, b = ballOf(stage, path);
  hand.mode = "none";
  if (mode === "press" && b && !cancelled && ms - hand.born > 600) {
    // It stayed long enough to ask, but the phone was too busy to say so while it did.
    swell(b, false);
    scheduleOnRN(stage.tell, "hold", path, "");
  } else if (mode === "press" && b && !cancelled) {
    // It opens; it stays large until the map has changed, or goes back when nothing came of it.
    swell(b, false);
    scheduleOnRN(stage.tell, hand.star ? "mark" : "open", path, "");
  } else if (mode === "held") swell(b, false);
  else if (mode === "press") swell(b, false);
  else if (mode === "pull" && b) {
    b.m.held = false;
    b.m.goal = 1;
    const on = hand.onto ? ballOf(stage, hand.onto) : null;
    hand.onto = "";
    if (on) {
      on.m.goal = 1;
      if (!cancelled) {
        // Small, on the middle of it, while the question is open.
        stage.dropped = { path, on: on.cast.path, x: b.m.hx, y: b.m.hy };
        b.m.hx = on.m.hx;
        b.m.hy = on.m.hy;
        b.m.goal = 0.5;
        scheduleOnRN(stage.tell, "drop", path, on.cast.path);
      }
    }
  } else if (mode === "pan" || mode === "pinch") {
    // Calm: it stays where it was put.
    if (!cancelled && mode === "pan" && !stage.plan.calm && Math.abs(hand.vx) + Math.abs(hand.vy) > 90) {
      const most = 3200, fast = Math.max(1, Math.sqrt(hand.vx ** 2 + hand.vy ** 2) / most);
      stage.glide = { vx: hand.vx / fast, vy: hand.vy / fast };
      say(stage, true);
    } else settle(stage);
  } else if (mode === "wait" && !cancelled) {
    const again = ms - hand.tapAt < TWICE && Math.abs(hand.x0 - hand.tapX) + Math.abs(hand.y0 - hand.tapY) < 40;
    hand.tapAt = again ? -TWICE : ms;
    hand.tapX = hand.x0;
    hand.tapY = hand.y0;
    if (again) centre(stage);
  }
  hand.path = "";
  wake(stage, 0.9);
}

/** Nearer or further, from the middle of the screen. */
export function zoom(stage: Stage, by: number) {
  "worklet";
  const from = aim(stage);
  stage.user.z = Math.min(NEAREST, Math.max(FARTHEST, from.z * by)) / stage.plan.base.z;
  settle(stage);
}

/** Under the keyboard or a screen reader a circle grows like under a finger. */
export function grow(stage: Stage, path: string, on: boolean) {
  "worklet";
  swell(ballOf(stage, path), on);
  wake(stage, 0.5);
}
