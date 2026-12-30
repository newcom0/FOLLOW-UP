// The mafia: what hangs together is tied with a red thread between pins, as on the wall of whoever is after them. The
// circles are clay chips with stripes on their edge, round the open one turns the dial of a safe.
import type { Pen } from "../pen";
import { span, TURN, type Knot } from "./base";

const THREAD = "#c22a36", DEEP = "#6d1019", CREAM = "#f4e8d3", BRASS = "#d8a066", DARK = "#1a0f0a";

/** The pin that holds the thread, for a head of the size 4.4: its light, and the shadow it throws. */
function pin(pen: Pen) {
  "worklet";
  pen.disc(2.2, 3.5, 4.4, "rgba(0,0,0,0.5)");
  pen.disc(0, 0, 4.4, DEEP);
  pen.disc(-0.4, -0.5, 3.7, "#b52632");
  pen.disc(-0.9, -1, 2.4, "#d8323f");
  pen.disc(-1.5, -1.7, 1.1, "#ffb3ab");
}
/** The dial of a safe, for a circle of the size 46: fine marks all round, a longer one at every fifth and tenth. */
function dial(pen: Pen) {
  "worklet";
  const r = 46 * 1.05, long = 46 * 0.11;
  pen.strokeStyle = CREAM;
  pen.round = false;
  for (const [every, far, wide] of [[1, 0.5, 0.8], [5, 0.8, 1.1], [10, 1, 1.6]]) {
    pen.lineWidth = wide;
    pen.begin();
    for (let i = 0; i < 50; i += every) {
      const a = (i / 50) * TURN - Math.PI / 2, x = Math.cos(a), y = Math.sin(a);
      pen.move(x * r, y * r);
      pen.line(x * (r + long * far), y * (r + long * far));
    }
    pen.stroke();
  }
}
/** What stands still round the open one: its shadow, the dark ring, and the brass at its edge. */
function safe(pen: Pen) {
  "worklet";
  const r = 46 * 1.2;
  pen.disc(3, 6, r, "rgba(0,0,0,0.42)");
  pen.disc(0, 0, r, DARK);
  pen.strokeStyle = BRASS;
  pen.lineWidth = 1.5;
  pen.begin();
  pen.oval(0, 0, r, r, 0);
  pen.stroke();
}
/** Somebody opens it: to one number, a stop, back to another, a stop. */
function opened(t: number): number {
  "worklet";
  const at = (t / 7) % 4, i = Math.floor(at), u = Math.min(1, (at - i) / 0.55), go = u * u * (3 - 2 * u);
  const from = i === 1 ? 0.31 : i === 2 ? -0.14 : i === 3 ? 0.22 : 0, to = i === 0 ? 0.31 : i === 1 ? -0.14 : i === 2 ? 0.22 : 0;
  return (from + (to - from) * go) * TURN;
}
/** A chip under its circle, of the size 46: the clay, and eight stripes on its edge. */
function chip(pen: Pen, tone: string, strong: number) {
  "worklet";
  const r = 46, edge = 0.13;
  pen.disc(0, 0, r * (1 + edge), tone);
  pen.round = false;
  pen.strokeStyle = CREAM;
  pen.globalAlpha = strong;
  pen.lineWidth = r * edge;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TURN;
    pen.begin();
    pen.arc(0, 0, r * (1 + edge / 2), a, a + TURN / 8 / 2.4);
    pen.stroke();
  }
  pen.globalAlpha = 1;
}

export function mafiaLink(pen: Pen, a: Knot, b: Knot, kind: Knot["arm"], t: number, seed: number) {
  "worklet";
  const s = span(a, b);
  if (s.long < 4) return;
  const x2 = s.x + s.ux * s.long, y2 = s.y + s.uy * s.long;
  // It hangs a little, and moves as if a door had been opened.
  const sag = Math.min(26, s.long * 0.09) * (1 + 0.12 * Math.sin(t * 0.8 + seed * 1.7)), mx = (s.x + x2) / 2 + Math.sin(t * 0.6 + seed) * 1.6, my = (s.y + y2) / 2 + sag;
  pen.round = true;
  const way = (dy: number) => {
    pen.begin();
    pen.move(s.x, s.y + dy);
    pen.quad(mx, my + dy * 2, x2, y2 + dy);
  };
  if (b.role === "dot") {
    way(0);
    pen.strokeStyle = THREAD;
    pen.globalAlpha = 0.55;
    pen.lineWidth = 1;
    pen.stroke();
    pen.globalAlpha = 1;
    return;
  }
  // Its shadow on the wall.
  way(4);
  pen.strokeStyle = "rgba(0,0,0,0.42)";
  pen.lineWidth = 2.4;
  pen.stroke();
  way(0);
  if (kind === "dash") pen.dash = "7,7";
  pen.strokeStyle = kind === "soft" ? "#6f5a4c" : DEEP;
  pen.lineWidth = 2.8;
  pen.stroke();
  // Two strands turned round each other.
  if (kind !== "dash") pen.dash = "3.4,3";
  pen.strokeStyle = kind === "soft" ? "#a08a78" : "#e0434f";
  pen.lineWidth = 1.7;
  pen.stroke();
  pen.dash = "";
  if (b.role !== "none") pen.still("pin", x2, y2, 0.9, 0, 1, pin);
  if (a.role !== "none") pen.still("pin", s.x, s.y, 0.9, 0, 1, pin);
}

export function mafiaKnot(pen: Pen, k: Knot, t: number, seed: number) {
  "worklet";
  if (k.role === "dot") {
    pen.disc(k.x, k.y, k.r, k.tone);
    pen.disc(k.x, k.y, k.r * 0.45, CREAM);
    return;
  }
  if (k.role === "leaf") {
    if (k.arm === "dash") {
      pen.strokeStyle = BRASS;
      pen.lineWidth = 1.5;
      pen.round = false;
      pen.dash = "5,5";
      pen.begin();
      pen.oval(k.x, k.y, k.r * 1.08, k.r * 1.08, 0);
      pen.stroke();
      pen.dash = "";
      return;
    }
    const soft = k.arm === "soft", tone = soft ? "#5d4c42" : k.tone;
    // The shadow stays under it, however the chip is turned.
    pen.disc(k.x + 1.5, k.y + 4, k.r * 1.13, "rgba(0,0,0,0.42)");
    pen.still(`chip${tone}`, k.x, k.y, k.r / 46, seed * 0.7 + 0.05 * Math.sin(t * 0.5 + seed), 1, (own) => chip(own, tone, soft ? 0.4 : 0.95));
    return;
  }
  const open = k.role === "hub";
  pen.still("safe", k.x, k.y, k.r / 46, 0, 1, safe);
  pen.still("dial", k.x, k.y, k.r / 46, open ? opened(t + seed) : 0, open ? 0.9 : 0.45, dial);
  if (!open) return;
  // The mark it is read at.
  pen.fillStyle = THREAD;
  pen.begin();
  pen.move(k.x, k.y - k.r * 1.19);
  pen.line(k.x - k.r * 0.055, k.y - k.r * 1.31);
  pen.line(k.x + k.r * 0.055, k.y - k.r * 1.31);
  pen.close();
  pen.fill();
}
