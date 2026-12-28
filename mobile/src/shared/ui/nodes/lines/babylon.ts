// Babylon: seals of glazed stone set in gold, on a fine double chain with beads of lapis. Behind the open one turns the
// eight-pointed star of Ishtar.
import type { Pen } from "../pen";
import { span, stroke, TURN, type Knot } from "./base";

const LIGHT = "#f4d794", GOLD = "#d3a24a", DARK = "#7a541b", DEEP = "#06122b", LAPIS = "#2c5fb3";

/** The star, for a circle of the size 46: eight points of beaten metal, one side of each in the light, and thin rays between them. */
function star(pen: Pen, turn: number) {
  "worklet";
  const r = 46, long = r * 1.46, low = r * 0.97, half = 0.27;
  pen.strokeStyle = GOLD;
  pen.lineWidth = 1.1;
  pen.begin();
  for (let i = 0; i < 8; i++)
    for (const off of [-0.07, 0, 0.07]) {
      const a = ((i + 0.5) / 8) * TURN + off, far = r * (off ? 1.19 : 1.27);
      pen.move(Math.cos(a) * r, Math.sin(a) * r);
      pen.line(Math.cos(a) * far, Math.sin(a) * far);
    }
  pen.stroke();
  for (const side of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TURN;
      // The light comes from above, wherever the star has turned to.
      const shine = 0.5 - 0.5 * Math.sin(a + turn + side * 1.2);
      pen.fillStyle = shine > 0.66 ? LIGHT : shine > 0.33 ? GOLD : DARK;
      pen.begin();
      pen.move(Math.cos(a) * long, Math.sin(a) * long);
      pen.line(Math.cos(a + side * half) * low, Math.sin(a + side * half) * low);
      pen.line(Math.cos(a) * low * 0.9, Math.sin(a) * low * 0.9);
      pen.close();
      pen.fill();
    }
}

function bead(pen: Pen) {
  "worklet";
  pen.disc(0, 0, 4.3, DARK);
  pen.disc(0, 0, 3.5, LIGHT);
  pen.disc(0, 0, 2.6, LAPIS);
  pen.disc(-0.8, -0.9, 0.8, "#cfe2ff");
}

export function babylonLink(pen: Pen, a: Knot, b: Knot, kind: Knot["arm"], t: number, seed: number) {
  "worklet";
  const s = span(a, b, a.role === "hub" ? 3 : 1, b.role === "none" ? 0 : 1);
  if (s.long <= 2) return;
  const ex = s.x + s.ux * s.long, ey = s.y + s.uy * s.long;
  pen.round = true;
  pen.strokeStyle = GOLD;
  if (kind === "dash" || b.role === "dot") {
    pen.globalAlpha = 0.85;
    pen.lineWidth = b.role === "dot" ? 1 : 1.8;
    if (kind === "dash") pen.dash = "1,7";
    stroke(pen, s.x, s.y, ex, ey);
    pen.dash = "";
    pen.globalAlpha = 1;
    return;
  }
  const strong = kind === "soft" ? 0.5 : 1;
  pen.globalAlpha = strong;
  pen.strokeStyle = DEEP;
  pen.lineWidth = 7;
  stroke(pen, s.x, s.y, ex, ey);
  pen.strokeStyle = GOLD;
  pen.lineWidth = 1.3;
  pen.begin();
  for (const off of [-2.7, 2.7]) {
    pen.move(s.x - s.uy * off, s.y + s.ux * off);
    pen.line(ex - s.uy * off, ey + s.ux * off);
  }
  pen.stroke();
  const n = Math.max(1, Math.floor(s.long / 26));
  // A gleam runs along the chain and lights bead after bead.
  const gleam = kind === "soft" ? -9 : ((t * 0.22 + seed * 0.37) % 1.7) * n;
  for (let i = 0; i < n; i++) {
    const at = (s.long * (i + 0.5)) / n, x = s.x + s.ux * at, y = s.y + s.uy * at;
    pen.still("bead", x, y, 1, 0, strong, bead);
    if (1 - Math.abs(i + 0.5 - gleam) / 1.2 > 0.5) pen.disc(x, y, 2.6, "#dff0ff");
  }
  pen.globalAlpha = 1;
}

export function babylonKnot(pen: Pen, k: Knot, t: number) {
  "worklet";
  if (k.role !== "hub" && k.role !== "past") return;
  // The light on its sides changes with the turn, in small steps; between them it is only turned.
  const turn = (t * 0.06) % TURN, step = Math.round(turn / 0.13) * 0.13;
  pen.still(`star${step.toFixed(2)}`, k.x, k.y, k.r / 46, turn, k.role === "hub" ? 1 : 0.55, (own) => star(own, step));
}
