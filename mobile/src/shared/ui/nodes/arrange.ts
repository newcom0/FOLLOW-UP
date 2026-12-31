// Where everything stands on the map of a phone or a tablet: the open circle in the middle, what it holds on a ring round
// it (ring.ts), and the way back always at the top. Plain numbers, found once for what is open (node-map.tsx) and handed to
// the thread that draws (engine.ts). The website does this in its engine's show().
import { dots, round, type Place, type Rect } from "./layout";
import { breakUp, widthOf } from "./words";
import { ring, UNDER, type Item } from "./ring";
import type { Act, Twig } from "./engine";

/** What a priority's plate adds to its name: at both sides together, and over and under it with the line round the circle. */
export const PLATE_W = 20, PLATE_H = 12;
/** The bar at the top of the app, and the line with the open path under it. */
export const BAR = 56, TRAIL = 28;
/** How many nodes stand round one hub at a time, with the ones always there, so that all can still be read; the rest are
    behind "more" (one more than this is shown too: "more" would take its place). `w`, `h`: the free part of the screen. */
export const fullOf = (w: number, h: number) => (h < 460 ? 5 : h < 560 ? 7 : w < 600 || h < 700 ? 8 : 10);

/** The words of a circle: what is under it, and how much room they take. */
export interface Words {
  label: string;
  note?: string;
  /** A priority: its name stands on a plate, lower by the line round the circle. */
  mark?: { on: boolean };
}
/** A circle's place from the one it came out of, and the room of its words. */
export interface Spot0 extends Place {
  w: number;
  h: number;
  lines: number;
  /** Its name, broken into its lines. */
  text?: string;
  crossed: boolean;
}
export interface Laid {
  places: Map<string, Spot0>;
  /** Where the camera belongs, and how far its middle may go. */
  base: { x: number; y: number; z: number };
  reach: Rect;
  /** On the screen: where the window begins. */
  window: number;
}
/** The map's box, and how much of its top and foot lies under the bars. */
export interface Frame {
  w: number;
  h: number;
  top: number;
  bottom: number;
  /** How much of the foot the open window covers. */
  covered: number;
  /** How much larger than usual the phone writes. */
  text: number;
}

export const NAME = 13, NOTE = 12;
const NAME_H = Math.round(NAME * 1.32), NOTE_H = Math.round(NOTE * 1.4);
const HUB = 48, HOME = 56, PAST = 25, OVER = 32;
/** From one open circle behind to the next. */
const GAP = 114;
/** What a window that is let down still takes of the foot. */
const LOW = 76;
/** On a tablet the camera is nearer than on a phone, but never so near that a screen is full of a few large circles. */
const nearest = (w: number, h: number) => (Math.min(w, h) >= 600 ? 1.2 : 1);

/** How wide a name may be: the more circles, the narrower. */
const nameRoom = (count: number) => (count <= 5 ? 134 : count <= 8 ? 118 : 104);

export function arrange(scene: Act, words: (path: string) => Words, frame: Frame): Laid {
  const { twigs, panel, low, mirror } = scene, { w, h, text } = frame;
  // Until the window has said it: three quarters of the map.
  const window = h - (frame.covered || h * 0.74);
  const places = new Map<string, Spot0>();
  const chain = twigs.filter((t) => t.role === "hub" || t.role === "past");
  const heldBy = new Map<string, Twig[]>();
  for (const t of twigs) {
    if (t.parent === null) continue;
    const all = heldBy.get(t.parent);
    if (all) all.push(t);
    else heldBy.set(t.parent, [t]);
  }
  const over = !!panel && !low, floor = panel && low ? LOW : 0;
  const plain = (p: Omit<Place, "up">): Spot0 => ({ up: false, ...p, w: 0, h: 0, lines: 0, crossed: false });

  const end = chain.length - 1, open = chain[end], home = end <= 0;
  const leaves = open ? (heldBy.get(open.path) ?? []) : [];
  const r = home ? HOME : HUB;
  // (Also in a low, wide window: a name of two lines has no room over its circle there.)
  const most = nameRoom(leaves.length) + (nearest(w, h) > 1 || w >= 700 ? 16 : 0);
  const items = leaves.map((t): Item & { lines: number; text: string } => {
    const { label, note, mark } = words(t.path), plate = mark?.on ? 1 : 0, name = breakUp(label, NAME * text, most * text - plate * PLATE_W);
    // In steps, so that a number that changes in a note moves nothing.
    const w = Math.ceil(Math.max(name.w + plate * PLATE_W, note ? Math.min(most, widthOf(note, NOTE, true)) * text : 0) / 8) * 8;
    return { weight: t.weight, w, h: Math.round((name.lines * NAME_H + (note ? NOTE_H : 0)) * text) + 2 + plate * PLATE_H, kids: (heldBy.get(t.path) ?? []).length, lines: name.lines, text: name.text };
  });
  const found = ring(items.map(({ weight, w, h, kids }) => ({ weight, w, h, kids })), { w, h: Math.max(320, h - frame.top - frame.bottom - floor), near: nearest(w, h), hub: r, back: home ? 0 : PAST, mirror });
  // The open circles behind this one stand over it on one line, the last of them at the top of the screen.
  const up = found.y - PAST - 8, hubs = chain.map((_, i) => ({ x: 0, y: i === end ? 0 : -up - GAP * (end - 1 - i) })), hub = { x: 0, y: 0 };
  leaves.forEach((t, i) => {
    const at = found.places[i], item = items[i];
    places.set(t.path, { ...at, w: item.w, h: item.h, lines: item.lines, text: item.text, crossed: crossed(found.places, i, item) });
    const small = heldBy.get(t.path) ?? [];
    // Off its words, which stand over it in the upper half.
    round(small.length, at.up ? { ...at, y: -at.y } : at).forEach((p, k) => places.set(small[k].path, plain(at.up ? { ...p, y: -p.y } : p)));
  });

  chain.forEach((t, i) => {
    const from = i ? hubs[i - 1] : hubs[i];
    places.set(t.path, { ...plain({ x: 0, y: hubs[i].y - from.y, r: i < end ? PAST : over ? OVER : r }), w: 104, h: NAME_H * 2, lines: 2 });
    if (i === end) return;
    const held = (heldBy.get(t.path) ?? []).filter((x) => x.role === "dot"), ring = dots(held.length, PAST, "down");
    held.forEach((x, k) => places.set(x.path, plain(ring[k])));
  });

  const { z } = found;
  // Over a window it stands in the middle of what is left.
  const y = over ? frame.top + Math.max(OVER + 8, (window - frame.top) * 0.48) : frame.top + found.y * z;
  // (The camera's place is measured from the first of all, like everything on the map.)
  const zero = hubs[0]?.y ?? 0, base = { x: 0, y: hub.y - zero + (h / 2 - y) / z, z };
  const xs = [0, ...found.places.map((p) => p.x)], ys = [base.y, ...hubs.map((p) => p.y - zero), ...found.places.map((p) => p.y - zero)];
  return { places, base, reach: { l: Math.min(...xs) - 30, r: Math.max(...xs) + 30, t: Math.min(...ys) - 30, b: Math.max(...ys) + 30 }, window };
}

/** Does the line to another circle pass behind these words? */
function crossed(all: Place[], i: number, item: Item): boolean {
  const q = all[i];
  const top = q.up ? q.y - q.r - UNDER - item.h : q.y + q.r + UNDER, foot = top + item.h, half = item.w / 2;
  return all.some((p, j) => {
    if (j === i || !p.y) return false;
    const from = Math.max(Math.min(0, p.y), top), to = Math.min(Math.max(0, p.y), foot);
    if (from >= to) return false;
    const a = (from / p.y) * p.x, b = (to / p.y) * p.x;
    return Math.max(a, b) > q.x - half - 2 && Math.min(a, b) < q.x + half + 2;
  });
}
