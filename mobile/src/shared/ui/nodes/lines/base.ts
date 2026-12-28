// How the map is drawn in a world (shared/lib/look.ts), in place of the sticky arms: the lines between the circles and
// what is round a circle, on the drawing thread (../stage.ts). The circles themselves are views (./disc.tsx). The
// drawings are the website's (src/shared/ui/nodes/dress, one name for one name), with the pen of the phone (../pen.ts).
import type { Pen } from "../pen";

export const TURN = Math.PI * 2;

/** A circle on the picture: where it is, its size, what it is, and its colour. */
export interface Knot {
  x: number;
  y: number;
  r: number;
  /** hub: the open one. past: an open one behind it. leaf: what the hub holds. dot: small, what a past one holds. none: the edge of a window. */
  role: "hub" | "past" | "leaf" | "dot" | "none";
  tone: string;
  /** The line it hangs on: ink, soft (finished) or dash (something that can be made). */
  arm: "ink" | "soft" | "dash";
  /** The person in the middle of the home. */
  root: boolean;
}

/** Along the line between the edges of two circles: its ends, its length and its direction. */
export function span(a: Knot, b: Knot, gapA = 0, gapB = 0) {
  "worklet";
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
  const ux = dx / d, uy = dy / d;
  const from = a.r + gapA, to = d - b.r - gapB;
  return { ux, uy, from, long: to - from, x: a.x + ux * from, y: a.y + uy * from };
}

/** layout.ts, corner(), as a worklet: the corner of a line from a to b, 0 half corner first, 1 straight first, 2 none. */
export function cornerOn(ax: number, ay: number, bx: number, by: number, bend: number): { x: number; y: number } | null {
  "worklet";
  const dx = bx - ax, dy = by - ay;
  const slant = Math.min(Math.abs(dx), Math.abs(dy));
  if (bend === 2 || slant < 6 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 6) return null;
  const sx = Math.sign(dx), sy = Math.sign(dy);
  if (bend === 0) return { x: ax + sx * slant, y: ay + sy * slant };
  return { x: bx - sx * slant, y: by - sy * slant };
}

/** A line of the pen's own colour from one place to another. */
export function stroke(pen: Pen, x0: number, y0: number, x1: number, y1: number) {
  "worklet";
  pen.begin();
  pen.move(x0, y0);
  pen.line(x1, y1);
  pen.stroke();
}
