// The national day of Iraq: a silk ribbon ties the circles and moves in the wind, in the colours of the flag and in their
// order: red, white with green in its middle, black. The open one stands on a star of eight points; the main one, at
// home, is the flag itself (./flag.ts).
import type { Pen } from "../pen";
import { span, stroke, TURN, type Knot } from "./base";
import { flag } from "./flag";

const RED = "#ce1126", WHITE = "#ffffff", BLACK = "#0a0b0e", GREEN = "#0b8a4a", GOLD = "#e3b457";
/** Across the ribbon, its colour, and how wide each is; the first is the light round all of it. */
const STRANDS: [number, string, number][] = [[0, "rgba(255,255,255,0.28)", 11.4], [-3.6, RED, 3], [-1.4, WHITE, 2.2], [1.4, WHITE, 2.2], [0, GREEN, 1.5], [3.6, BLACK, 3]];

/** Two squares, one turned on the other. */
function points(pen: Pen, r: number) {
  "worklet";
  pen.begin();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TURN, far = i % 2 ? r * 0.7654 : r;
    if (i) pen.line(Math.cos(a) * far, Math.sin(a) * far);
    else pen.move(far, 0);
  }
  pen.close();
}
function star(pen: Pen) {
  "worklet";
  points(pen, 46 * 1.4);
  pen.fillStyle = GREEN;
  pen.fill();
  pen.strokeStyle = GOLD;
  pen.lineWidth = 2;
  pen.stroke();
  points(pen, 46 * 1.27);
  pen.strokeStyle = WHITE;
  pen.lineWidth = 1;
  pen.stroke();
}

export function iraqLink(pen: Pen, a: Knot, b: Knot, kind: Knot["arm"], t: number, seed: number) {
  "worklet";
  const s = span(a, b);
  if (s.long <= 2) return;
  pen.round = false;
  if (kind === "dash" || b.role === "dot") {
    pen.strokeStyle = b.role === "dot" ? "#c9d3da" : WHITE;
    pen.lineWidth = b.role === "dot" ? 1.1 : 2;
    if (kind === "dash") pen.dash = "3,6";
    stroke(pen, s.x, s.y, s.x + s.ux * s.long, s.y + s.uy * s.long);
    pen.dash = "";
    return;
  }
  // Fewer steps than on the website, each a curve: as smooth, for less work.
  const steps = Math.max(4, Math.round(s.long / 16)), high = Math.min(7, s.long * 0.07);
  pen.globalAlpha = kind === "soft" ? 0.45 : 1;
  // The wind runs along it; the strands turn over each other a little, as silk does.
  const waves: number[] = [], folds: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, phase = u * s.long * 0.045 - t * 2.4 + seed * 1.7;
    waves.push(Math.sin(Math.PI * u) * Math.sin(phase) * high);
    folds.push(0.72 + 0.28 * Math.cos(phase + 0.7));
  }
  for (const [across, color, wide] of STRANDS) {
    pen.strokeStyle = color;
    pen.lineWidth = wide;
    pen.begin();
    let px = 0, py = 0;
    for (let i = 0; i <= steps; i++) {
      const at = (s.long * i) / steps, off = waves[i] + across * folds[i];
      const x = s.x + s.ux * at - s.uy * off, y = s.y + s.uy * at + s.ux * off;
      if (!i) pen.move(x, y);
      else if (i === steps) pen.quad(px, py, x, y);
      else if (i > 1) pen.quad(px, py, (px + x) / 2, (py + y) / 2);
      px = x;
      py = y;
    }
    pen.stroke();
  }
  pen.globalAlpha = 1;
}

export function iraqKnot(pen: Pen, k: Knot, t: number) {
  "worklet";
  if (k.role !== "hub" && k.role !== "past") return;
  pen.still("star", k.x, k.y, k.r / 46, t * 0.05, k.role === "hub" ? 1 : 0.6, star);
  if (k.role === "hub" && k.root) flag(pen, k.x, k.y, k.r, t);
}
