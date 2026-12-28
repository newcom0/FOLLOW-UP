// Christmas: strings of lights, baubles, a wreath round the open circle.
import type { Pen } from "../pen";
import { span, TURN, type Knot } from "./base";

const LIGHTS = ["#ff5a52", "#ffc94d", "#6fd6ff", "#7fe08a", "#ff8fc4"];
const HALOS = ["rgba(255,90,82,0.19)", "rgba(255,201,77,0.19)", "rgba(111,214,255,0.19)", "rgba(127,224,138,0.19)", "rgba(255,143,196,0.19)"];
const WIRE = "#6d9a94", GOLD = "#f2bf4b";
const FIR = ["#1d6b4d", "#2a8560", "#14523b"];

function light(pen: Pen, x: number, y: number, i: number, t: number, s: number, off: boolean) {
  "worklet";
  const on = !off && ((t * 0.8 + (i % 5) / 5) % 1 < 0.62 || Math.floor(t / 6) % 3 === 2);
  if (on) pen.disc(x, y, s * 2.1, HALOS[i % 5]);
  pen.globalAlpha = on ? 1 : 0.38;
  pen.disc(x, y, s, LIGHTS[i % 5]);
  pen.globalAlpha = 1;
}

/** The fir and its bow never move: drawn once for a circle of the size 46. */
function fir(pen: Pen) {
  "worklet";
  const r = 46, wide = r * 0.17, n = Math.round((TURN * r) / (wide * 1.15));
  for (const [row, off] of [[0, 0.75], [1, 1.35], [2, 0.95]])
    for (let i = 0; i < n; i++) {
      const a = ((i + row / 3) / n) * TURN, far = r + wide * off * 0.62;
      pen.fillStyle = FIR[(i + row) % 3];
      pen.begin();
      pen.oval(Math.cos(a) * far, Math.sin(a) * far, wide, wide * 0.42, a + (row - 1) * 0.9 + Math.PI / 4);
      pen.fill();
    }
  const by = r + wide * 0.7, s = wide * 1.35;
  pen.fillStyle = "#d8304a";
  for (const side of [-1, 1]) {
    pen.begin();
    pen.move(0, by);
    pen.cubic(side * s, by - s * 1.2, side * s * 1.9, by - s * 0.5, side * s * 1.6, by + s * 0.3);
    pen.quad(side * s * 0.9, by + s * 0.5, 0, by);
    pen.close();
    pen.move(0, by);
    pen.line(side * s * 0.95, by + s * 1.5);
    pen.line(side * s * 0.35, by + s * 1.45);
    pen.close();
    pen.fill();
  }
  pen.disc(0, by, s * 0.4, "#8c1d2c");
}

/** The cap of a bauble, for a string that comes from the right. */
function cap(pen: Pen) {
  "worklet";
  const s = 6;
  pen.pill(-s * 0.5, -s, s * 1.35, s * 2, 2, GOLD);
  pen.strokeStyle = GOLD;
  pen.lineWidth = 1.6;
  pen.begin();
  pen.oval(s * 1.3, 0, s * 0.5, s * 0.5, 0);
  pen.stroke();
}

export function christmasLink(pen: Pen, a: Knot, b: Knot, kind: Knot["arm"], t: number, seed: number) {
  "worklet";
  const s = span(a, b, a.role === "hub" ? 4 : 0, b.role === "none" ? 0 : 3);
  if (s.long <= 2) return;
  const small = b.role === "dot";
  // The string hangs a little, and swings.
  const sag = small || b.role === "none" ? 0 : Math.min(16, s.long * 0.12) * (1 + 0.16 * Math.sin(t * 1.3 + seed));
  const drift = Math.sin(t * 0.9 + seed) * sag * 0.18;
  const x = (u: number) => s.x + s.ux * s.long * u + drift * Math.sin(u * Math.PI), y = (u: number) => s.y + s.uy * s.long * u + 4 * u * (1 - u) * sag;
  pen.strokeStyle = WIRE;
  pen.lineWidth = small ? 1 : 1.7;
  pen.round = false;
  if (kind === "dash") pen.dash = "2,6";
  pen.begin();
  pen.move(s.x, s.y);
  const ex = x(1), ey = y(1);
  pen.quad(2 * x(0.5) - (s.x + ex) / 2, 2 * y(0.5) - (s.y + ey) / 2, ex, ey);
  pen.stroke();
  pen.dash = "";
  if (kind === "dash" || small) return;
  const n = Math.floor(s.long / 23);
  for (let i = 0; i < n; i++) light(pen, x((i + 0.6) / n), y((i + 0.6) / n) + 3, i + seed, t, 3.3, kind === "soft");
}

export function christmasKnot(pen: Pen, k: Knot, from: Knot | null, t: number) {
  "worklet";
  if (k.role === "hub" || k.role === "past") {
    pen.still("fir", k.x, k.y, k.r / 46, 0, 1, fir);
    const wide = k.r * 0.17, far = k.r + wide * 0.7, berries = Math.max(5, Math.round(k.r / 8));
    for (let i = 0; i < berries; i++) {
      const a = ((i + 0.5) / berries) * TURN + 0.3;
      light(pen, k.x + Math.cos(a) * far, k.y + Math.sin(a) * far, i, t, wide * 0.3, false);
    }
    return;
  }
  if (k.role !== "leaf" || !from) return;
  const a = Math.atan2(from.y - k.y, from.x - k.x);
  pen.still("cap", k.x + Math.cos(a) * k.r, k.y + Math.sin(a) * k.r, Math.max(3, k.r * 0.2) / 6, a, 1, cap);
}
