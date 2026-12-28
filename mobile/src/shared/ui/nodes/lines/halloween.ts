// Halloween: everything hangs in one spider's web. Threads with drops of dew, a small spider on its way, lanterns that
// glow.
import type { Pen } from "../pen";
import { span, TURN, type Knot } from "./base";

const SILK = "#efe6f5", BLACK = "#0a0610";

function spider(pen: Pen, x: number, y: number, turn: number, s: number, t: number) {
  "worklet";
  const { c } = pen;
  c.save();
  c.translate(x, y);
  c.rotate((turn * 180) / Math.PI, 0, 0);
  pen.strokeStyle = pen.fillStyle = BLACK;
  pen.lineWidth = 1.3 * s;
  pen.round = true;
  pen.begin();
  for (const side of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const step = Math.sin(t * 9 + k * 1.7 + side) * 1.5 * s, out = (k - 1.5) * 4.2 * s;
      pen.move(0, 0);
      pen.quad(out * 0.6, side * 7 * s, out + step, side * 9.5 * s);
    }
  pen.stroke();
  pen.begin();
  pen.oval(-3.4 * s, 0, 4.8 * s, 3.9 * s, 0);
  pen.oval(2.3 * s, 0, 2.6 * s, 2.3 * s, 0);
  pen.fill();
  c.restore();
}

/** The small web round an open circle of the size 46. */
function web(pen: Pen) {
  "worklet";
  const r = 46, n = 14;
  const x = (i: number, far: number) => Math.cos((i / n) * TURN) * far, y = (i: number, far: number) => Math.sin((i / n) * TURN) * far;
  pen.strokeStyle = SILK;
  pen.lineWidth = 1;
  pen.round = false;
  pen.begin();
  for (let i = 0; i < n; i++) {
    pen.move(x(i, r), y(i, r));
    pen.line(x(i, r * 1.5), y(i, r * 1.5));
    for (const u of [1.14, 1.28, 1.42]) {
      pen.move(x(i, r * u), y(i, r * u));
      pen.quad(x(i + 0.5, r * (u - 0.08)), y(i + 0.5, r * (u - 0.08)), x(i + 1, r * u), y(i + 1, r * u));
    }
  }
  pen.stroke();
}

export function halloweenLink(pen: Pen, a: Knot, b: Knot, kind: Knot["arm"], t: number, seed: number) {
  "worklet";
  const s = span(a, b);
  if (s.long <= 2) return;
  const sway = Math.sin(t * 0.9 + seed * 1.3);
  const thread = (off: number, sag: number) => {
    const wide = off + sag, end = off * 0.3;
    pen.move(s.x - s.uy * end, s.y + s.ux * end);
    pen.quad(s.x + s.ux * s.long * 0.5 - s.uy * wide, s.y + s.uy * s.long * 0.5 + s.ux * wide, s.x + s.ux * s.long - s.uy * end, s.y + s.uy * s.long + s.ux * end);
  };
  const dot = b.role === "dot", strong = kind === "soft" ? 0.4 : dot ? 0.5 : 0.85;
  pen.strokeStyle = SILK;
  pen.globalAlpha = strong;
  pen.lineWidth = dot ? 0.9 : 1.5;
  pen.round = false;
  if (kind === "dash") pen.dash = "2,6";
  pen.begin();
  thread(0, sway * 1.5);
  pen.stroke();
  pen.dash = "";
  if (kind === "dash" || dot) {
    pen.globalAlpha = 1;
    return;
  }
  const high = Math.min(11, s.long * 0.16);
  pen.globalAlpha = strong * 0.6;
  pen.lineWidth = 0.9;
  pen.begin();
  thread(high, sway * 2);
  thread(-high, sway * 1.4);
  // Short threads across.
  const n = Math.max(2, Math.round(s.long / 17));
  for (let i = 1; i < n; i++) {
    const u = i / n, wide = 2 * u * (1 - u) * high + 1.2, x = s.x + s.ux * s.long * u, y = s.y + s.uy * s.long * u;
    pen.move(x - s.uy * wide, y + s.ux * wide);
    pen.quad(x - s.ux * 3, y - s.uy * 3, x + s.uy * wide, y - s.ux * wide);
  }
  pen.stroke();
  for (let i = 1; i < n; i += 2) {
    const at = (s.long * i) / n;
    pen.globalAlpha = 0.25 + Math.max(0, Math.sin(t * 1.1 + i * 1.9 + seed)) * 0.7;
    pen.disc(s.x + s.ux * at, s.y + s.uy * at, 1.5, "#ffffff");
  }
  pen.globalAlpha = 1;
  // On one thread in three a spider goes there and back.
  if (seed % 3 || kind === "soft" || s.long < 34) return;
  const turn = (t * 0.07 + seed * 0.21) % 2, there = turn < 1;
  const at = s.long * (0.1 + 0.8 * (there ? turn : 2 - turn));
  spider(pen, s.x + s.ux * at, s.y + s.uy * at, Math.atan2(s.uy, s.ux) + (there ? 0 : Math.PI), 0.9, t);
}

export function halloweenKnot(pen: Pen, k: Knot, t: number, seed: number) {
  "worklet";
  if (k.role === "hub" || k.role === "past") return pen.still("web", k.x, k.y, k.r / 46, 0, k.role === "hub" ? 0.6 : 0.35, web);
  if (k.role !== "leaf" || k.arm !== "ink") return;
  // A candle burns in it.
  pen.globalAlpha = 0.75 + 0.15 * Math.sin(t * 6.3 + seed * 2) + 0.1 * Math.sin(t * 15.1 + seed * 5);
  pen.glow(k.x, k.y, k.r * 0.8, k.r * 1.75, "rgba(255,158,52,0.55)");
  pen.globalAlpha = 1;
}
