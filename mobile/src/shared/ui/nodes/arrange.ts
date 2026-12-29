// Where everything stands on a phone's map: the way back at the top, the open circle under it, and what it holds over
// the whole height that is free. Plain numbers, found once for what is open (node-map.tsx) and handed to the thread that
// draws (engine.ts). The website does this in its engine's show().
import { dots, round, type Place, type Rect } from "./layout";
import { breakUp, widthOf } from "./words";
import { RIM, spread, UNDER, type Item, type Room } from "./spread";
import type { Act, Twig } from "./engine";

/** What a priority's plate adds to its name: at both sides together, and over and under it with the line round the circle. */
export const PLATE_W = 20, PLATE_H = 12;
/** The bar at the top of the app, and the line with the open path under it. */
export const BAR = 56, TRAIL = 28;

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
/** From one open circle to the next, and from the top of the free height to the middle of the last one behind. */
const GAP = 114, HEAD = 62;
/** What a window that is let down still takes of the foot. */
const LOW = 76;
/** Wider than this, a window stands beside its circle. */
export const SHEET_W = 860;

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
  const beside = w >= SHEET_W && !!panel;
  const over = !!panel && !low && !beside;
  const floor = panel && low && !beside ? LOW : 0;
  // A tablet is laid out like a phone, only larger.
  const large = Math.min(1.5, Math.max(1, w / 520));
  const wide = (beside ? w * 0.62 : w) / large;
  const plain = (p: Omit<Place, "up">): Spot0 => ({ up: false, ...p, w: 0, h: 0, lines: 0, crossed: false });

  // The open circles, one under the other: each leans to the side on which it stood.
  const hubs = chain.map(() => ({ x: 0, y: 0 }));
  for (let i = 1; i < chain.length; i++) {
    const held = (heldBy.get(chain[i - 1].path) ?? []).filter((t) => t.arm !== "dash");
    const at = held.findIndex((t) => t.path === chain[i].path);
    const lean = held.length > 1 && at >= 0 ? (at / (held.length - 1) - 0.5) * 2 : 0;
    hubs[i] = { x: hubs[i - 1].x + (mirror ? -1 : 1) * lean * 30, y: hubs[i - 1].y + GAP };
  }
  const end = chain.length - 1, hub = hubs[end] ?? { x: 0, y: 0 }, open = chain[end], home = end <= 0;
  const leaves = open ? (heldBy.get(open.path) ?? []) : [];

  // The free height, and where the open circle stands in it.
  const free = (h - frame.top - frame.bottom - floor) / large;
  const r = home ? HOME : HUB;
  const hubY = home ? free / 2 + 4 : HEAD + GAP;
  // With a window over them they keep their places: it is only let down over the map.
  const under = home ? free - hubY : (h - frame.top - frame.bottom - floor) / large - HEAD - GAP;
  const room: Room = { x0: -wide / 2, x1: wide / 2, y0: home ? -hubY + 2 : -HUB - 2, y1: Math.max(270, under) - 6 };
  const most = nameRoom(leaves.length);
  const items = leaves.map((t): Item & { lines: number; text: string } => {
    const { label, note, mark } = words(t.path), plate = mark?.on ? 1 : 0, name = breakUp(label, NAME * text, most * text - plate * PLATE_W);
    // In steps, so that a number that changes in a note moves nothing.
    const w = Math.ceil(Math.max(name.w + plate * PLATE_W, note ? Math.min(most, widthOf(note, NOTE, true)) * text : 0) / 8) * 8;
    return { weight: t.weight, w, h: Math.round((name.lines * NAME_H + (note ? NOTE_H : 0)) * text) + 2 + plate * PLATE_H, kids: (heldBy.get(t.path) ?? []).length, lines: name.lines, text: name.text };
  });
  const found = spread(items.map(({ weight, w, h, kids }) => ({ weight, w, h, kids })), room, r, home, mirror);
  leaves.forEach((t, i) => {
    const at = found.places[i], item = items[i];
    places.set(t.path, { ...at, w: item.w, h: item.h, lines: item.lines, text: item.text, crossed: crossed(found.places, i, item) });
    const small = heldBy.get(t.path) ?? [];
    round(small.length, at).forEach((p, k) => places.set(small[k].path, plain(p)));
  });

  chain.forEach((t, i) => {
    const from = i ? hubs[i - 1] : hubs[0];
    places.set(t.path, { ...plain({ x: hubs[i].x - from.x, y: hubs[i].y - from.y, r: i < end ? PAST : over ? OVER : r }), w: 104, h: NAME_H * 2, lines: 2 });
    if (i === end) return;
    const held = (heldBy.get(t.path) ?? []).filter((x) => x.role === "dot"), ring = dots(held.length, PAST, "down");
    held.forEach((x, k) => places.set(x.path, plain(ring[k])));
  });

  // Never so small that a name can't be read: the last ones are then a pull of the map away.
  const z = large * (over ? 1 : Math.min(1, Math.max(0.86, under / Math.max(under, found.low + 8))));
  // Over a window it stands in the middle of what is left.
  const y = over ? frame.top + Math.max(OVER + 8, (window - frame.top) * 0.48) : frame.top + hubY * (home ? large : z);
  const base = { x: hub.x + (beside ? ((mirror ? -1 : 1) * (w * 0.38)) / 2 / z : 0), y: hub.y + (h / 2 - y) / z, z };
  const xs = [hub.x, base.x, ...hubs.map((p) => p.x), ...found.places.map((p) => hub.x + p.x)], ys = [hub.y, base.y, ...hubs.map((p) => p.y), ...found.places.map((p) => hub.y + p.y)];
  return { places, base, reach: { l: Math.min(...xs) - 30, r: Math.max(...xs) + 30, t: Math.min(...ys) - 30, b: Math.max(...ys) + 30 }, window };
}

/** Does the line to another circle pass behind these words? */
function crossed(all: Place[], i: number, item: Item): boolean {
  const q = all[i], rim = item.kids ? RIM : 0;
  const top = q.up ? q.y - q.r - UNDER - item.h : q.y + q.r + rim + UNDER, foot = top + item.h, half = item.w / 2;
  return all.some((p, j) => {
    if (j === i || !p.y) return false;
    const from = Math.max(Math.min(0, p.y), top), to = Math.min(Math.max(0, p.y), foot);
    if (from >= to) return false;
    const a = (from / p.y) * p.x, b = (to / p.y) * p.x;
    return Math.max(a, b) > q.x - half - 2 && Math.min(a, b) < q.x + half + 2;
  });
}
