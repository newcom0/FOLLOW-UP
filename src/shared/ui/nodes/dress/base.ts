// How the map is drawn in a world (shared/lib/look.ts), in place of the sticky arms: the lines between the circles, what
// is round a circle, and the ring of the home. The circles themselves are elements of the page (app/world-*.css). Each
// world has a file here, loaded only by those who wear it (./index.ts).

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
}
export interface Dress {
  /** The line between two circles. `soft`: finished. `dash`: to something that can be made. `bend`: see `bend`. */
  link: (g: G, from: Knot, to: Knot, kind: Knot["arm"], t: number, seed: number, bend: number) => void;
  /** Round a circle, under it. `from`: the one it hangs on. */
  knot?: (g: G, at: Knot, from: Knot | undefined, t: number, seed: number) => void;
  /** The ring of the home, `part` of it drawn. */
  ring: (g: G, r: number, part: number, t: number) => void;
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
