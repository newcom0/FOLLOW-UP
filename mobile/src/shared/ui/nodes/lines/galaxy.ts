// The galaxy on the usual map: planets on fine ways of light. The app does not show it now: this theme has a map of its
// own, where one flies from planet to planet (galaxy-map.tsx).
import type { Pen } from "../pen";
import { span, stroke, TURN, type Knot } from "./base";

const STAR = "#e9e2ff";

/** The way of the small stones round an open planet of the size 46. */
function orbit(pen: Pen) {
  "worklet";
  pen.strokeStyle = STAR;
  pen.lineWidth = 0.9;
  pen.globalAlpha = 0.42;
  pen.begin();
  pen.oval(0, 0, 46 * 1.26, 46 * 1.26, 0);
  pen.stroke();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TURN + Math.sin(i * 5.1) * 0.08, far = 46 * (1.26 + Math.sin(i * 12.9) * 0.05);
    pen.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(i * 3.7));
    pen.disc(Math.cos(a) * far, Math.sin(a) * far, 0.7 + (i % 4) * 0.28, STAR);
  }
}

export function galaxyLink(pen: Pen, a: Knot, b: Knot, kind: Knot["arm"], t: number, seed: number) {
  "worklet";
  const s = span(a, b, a.role === "hub" ? 5 : 2, b.role === "none" ? 0 : 3);
  if (s.long <= 2) return;
  const small = b.role === "dot", color = b.role === "none" || kind === "soft" ? STAR : b.tone;
  pen.round = true;
  pen.strokeStyle = color;
  pen.lineWidth = small ? 0.9 : 1.5;
  pen.globalAlpha = kind === "soft" || small ? 0.32 : 0.62;
  pen.dash = kind === "dash" ? "1.5,6" : "";
  stroke(pen, s.x, s.y, s.x + s.ux * s.long, s.y + s.uy * s.long);
  pen.dash = "";
  if (kind === "ink" && !small) {
    // A light on its way out.
    const at = ((t * 0.16 + seed * 0.29) % 1) * s.long, x = s.x + s.ux * at, y = s.y + s.uy * at;
    pen.globalAlpha = 0.22;
    pen.disc(x, y, 5, color);
    pen.globalAlpha = 1;
    pen.disc(x, y, 1.9, "#ffffff");
  }
  pen.globalAlpha = 1;
}

export function galaxyKnot(pen: Pen, k: Knot, t: number) {
  "worklet";
  if (k.role === "hub" || k.role === "past") pen.still("orbit", k.x, k.y, k.r / 46, (t * 0.03) % TURN, k.role === "hub" ? 1 : 0.6, orbit);
}
