// How the map is drawn in a world (shared/lib/look.ts), in place of the sticky arms: the lines between the circles, what
// is round a circle, and the ring of the home. The circles themselves are elements of the page (app/world-*.css). Each
// world has a file here, loaded only by those who wear it (./index.ts).

import type { Camera, M3, V3 } from "@/shared/space/flight";
import type { KindKey } from "@/shared/space/kinds";
import type { Down } from "@/shared/space/lands";
import type { FreeMap } from "../free-map";

export type G = CanvasRenderingContext2D;
export const TURN = Math.PI * 2;

/** A circle on the canvas: where it is, its size, what it is, and its colour. */
export interface Knot {
  x: number;
  y: number;
  r: number;
  /** hub: the open one. past: an open one behind it. leaf: what the hub holds. dot: small, what a past one holds. none: the edge of a window. */
  role: "hub" | "past" | "leaf" | "dot" | "none";
  tone: string;
  /** The line it hangs on: ink, soft (finished) or dash (something that can be made). */
  arm: "ink" | "soft" | "dash";
  /** In free space: how much of it is there, 0 to 1. */
  show?: number;
}
/** A circle for a world that draws them itself. */
export interface Orb extends Knot {
  path: string;
  /** Its colour, one of six; none for the person in the middle. */
  hue?: number;
  /** Finished. */
  done?: boolean;
  /** The second main circle of the home. */
  second?: boolean;
  /** The mouse is on it. */
  felt: boolean;
  show: number;
  /** How far away it is, and its place from the camera in its own radius. */
  far: number;
  place: V3;
  /** It goes round another one. */
  moon?: boolean;
  /** It is in the hand, or waits for what is in the hand: before everything else. */
  held?: boolean;
  /** Its words stand between these two, from the middle of the map: nothing passes behind them. */
  words?: readonly [number, number] | null;
}
/** A piece of mist in space: its place from the camera, half of its width, how thick it is. */
export interface Mist {
  place: V3;
  size: number;
  show: number;
  seed: number;
}
/** The canvas of a world that draws the circles itself, and the camera: now, and `dt` seconds ago. */
export interface View {
  w: number;
  h: number;
  dpr: number;
  /** Where the middle of the map is, from the middle of the canvas (straight ahead), and how many pixels one step is at a distance of one. */
  x: number;
  y: number;
  f: number;
  cam: Camera;
  was: Camera;
  dt: number;
  /** How fast it goes, 0 to 1. */
  rush: number;
  mists: readonly Mist[];
  /** How the camera is turned at the stop where it rests, and the ones beside that on the way. */
  turn: M3;
  soon: readonly Orb[];
  /** The ground we are on, the clouds we fall through, and the grounds that may be needed next. */
  down: Down | null;
  clouds: { kind: KindKey; thick: number; fallen: number; hot: number } | null;
  next: readonly KindKey[];
}
/** The circles of a world that are drawn by the graphics card, on a canvas of their own over the lines. */
export interface Layer {
  /** Draws this moment; true while it has more to get ready. */
  draw: (all: readonly Orb[], view: View, t: number, dt: number) => boolean;
  /** It draws this one; the others are left to `Dress.knot`. */
  holds: (k: Orb) => boolean;
  /** The ground of this planet is made. */
  landed?: (kind: KindKey) => boolean;
  free: () => void;
}
export interface Dress {
  /** The line between two circles. `soft`: finished. `dash`: to something that can be made. `bend`: see `bend`. */
  link: (g: G, from: Knot, to: Knot, kind: Knot["arm"], t: number, seed: number, bend: number) => void;
  /** Round a circle, under it. `from`: the one it hangs on. */
  knot?: (g: G, at: Knot, from: Knot | undefined, t: number, seed: number) => void;
  /** The ring of the home, `part` of it drawn. */
  ring: (g: G, r: number, part: number, t: number) => void;
  /** Its circles stand free in space, without lines, and a camera goes from one to the next (../free-map.ts). */
  free?: () => FreeMap;
  /** It draws the circles itself: null where the computer has no graphics card. */
  layer?: (canvas: HTMLCanvasElement) => Layer | null;
  /** Its lines go round a corner: the ways they can take, best first, for the one that stays clear of the other circles. */
  ways?: number;
}

export const disc = (g: G, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TURN);
  g.fill();
};
/** Along the line between the edges of two circles: its ends, its length and its direction. */
export function span(a: Knot, b: Knot, gapA = 0, gapB = 0) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
  const from = a.r + gapA, to = d - b.r - gapB;
  return { ux, uy, from, long: to - from, x: a.x + ux * from, y: a.y + uy * from };
}
export const arcs = (g: G, r: number, part: number) => {
  g.beginPath();
  for (const from of [-Math.PI / 2, Math.PI / 2]) {
    g.moveTo(Math.cos(from) * r, Math.sin(from) * r);
    g.arc(0, 0, r, from, from + Math.PI * part);
  }
  g.stroke();
};
/** Is this place of the ring drawn already? Two halves grow at once. */
export const drawn = (i: number, n: number, part: number) => ((i / n) * 2) % 1 <= part;
