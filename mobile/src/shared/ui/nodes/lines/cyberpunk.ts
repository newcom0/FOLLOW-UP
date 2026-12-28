// Cyberpunk: cells of six sides with a burning edge, tied by the tracks of a circuit. Signals run along them; round the
// open one a reader turns.
import type { Pen } from "../pen";
import { cornerOn, TURN, type Knot } from "./base";

const YELLOW = "#fcee0a", CYAN = "#19e3ff", PINK = "#ff2a86", INSIDE = "#0b0918", GREY = "#66708c";

function cell(pen: Pen, x: number, y: number, r: number) {
  "worklet";
  pen.begin();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN;
    if (i) pen.line(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else pen.move(x + r, y);
  }
  pen.close();
}
/** A line that burns: wide and faint, then thin and bright. */
function burn(pen: Pen, color: string, wide: number) {
  "worklet";
  pen.strokeStyle = color;
  pen.globalAlpha = 0.16;
  pen.lineWidth = wide * 5;
  pen.stroke();
  pen.globalAlpha = 0.3;
  pen.lineWidth = wide * 2.6;
  pen.stroke();
  pen.globalAlpha = 1;
  pen.lineWidth = wide;
  pen.stroke();
}

export function cyberpunkLink(pen: Pen, a: Knot, b: Knot, kind: Knot["arm"], t: number, seed: number, bend: number) {
  "worklet";
  const c = b.role === "none" ? null : cornerOn(a.x, a.y, b.x, b.y, bend);
  const color = b.role === "none" ? YELLOW : b.tone;
  pen.round = false;
  pen.begin();
  pen.move(a.x, a.y);
  if (c) pen.line(c.x, c.y);
  pen.line(b.x, b.y);
  if (b.role === "dot") {
    pen.strokeStyle = color;
    pen.globalAlpha = 0.6;
    pen.lineWidth = 1;
    pen.stroke();
    pen.globalAlpha = 1;
    return;
  }
  if (kind !== "ink") {
    pen.strokeStyle = kind === "soft" ? GREY : color;
    pen.lineWidth = 1.6;
    if (kind === "dash") pen.dash = "5,6";
    pen.stroke();
    pen.dash = "";
    return;
  }
  burn(pen, color, 1.8);
  // The signals: short bright marks on their way out, one or two at a time.
  const far = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
  const long = c ? far(a.x, a.y, c.x, c.y) + far(c.x, c.y, b.x, b.y) : far(a.x, a.y, b.x, b.y);
  const gap = Math.round(Math.max(90, long * 0.7));
  pen.dash = `16,${gap}`;
  pen.dashAt = 16 + gap - ((t * 120 + seed * 57) % (16 + gap));
  pen.strokeStyle = "#ffffff";
  pen.lineWidth = 3;
  pen.stroke();
  pen.dash = "";
  pen.dashAt = 0;
  if (c) pen.disc(c.x, c.y, 2.6, color);
}

export function cyberpunkKnot(pen: Pen, k: Knot, t: number, seed: number) {
  "worklet";
  if (k.role === "dot") {
    cell(pen, k.x, k.y, k.r);
    pen.fillStyle = k.tone;
    pen.globalAlpha = 0.8;
    pen.fill();
    pen.globalAlpha = 1;
    return;
  }
  if (k.role === "leaf") {
    cell(pen, k.x, k.y, k.r * 1.1);
    pen.fillStyle = INSIDE;
    pen.fill();
    pen.round = false;
    if (k.arm === "dash") {
      pen.strokeStyle = k.tone;
      pen.lineWidth = 1.8;
      pen.dash = "6,5";
      pen.stroke();
      pen.dash = "";
    } else burn(pen, k.arm === "soft" ? GREY : k.tone, 2);
    // Now and then one of them loses the signal for a moment.
    if (k.arm === "ink" && Math.sin(t * 0.7 + seed * 2.1) > 0.985) {
      pen.fillStyle = k.tone;
      pen.globalAlpha = 0.35;
      pen.rect(k.x - k.r * 1.3, k.y - k.r * 0.3 + Math.sin(t * 40) * k.r * 0.5, k.r * 2.6, k.r * 0.16);
      pen.globalAlpha = 1;
    }
    return;
  }
  // The reader round the open one: three arcs that turn against each other, and four marks.
  const { r } = k, open = k.role === "hub";
  pen.round = false;
  for (const [far, from, size, pace, wide] of [[1.12, 0, 1.5, 0.5, 2], [1.12, Math.PI, 0.9, 0.5, 2], [1.24, 1, 0.7, -0.35, 3], [1.24, 3.4, 0.35, -0.35, 3]]) {
    if (!open && far > 1.2) continue;
    pen.begin();
    pen.arc(k.x, k.y, r * far, from + t * pace, from + t * pace + size);
    burn(pen, wide === 2 ? CYAN : PINK, wide);
  }
  if (!open) return;
  pen.strokeStyle = YELLOW;
  pen.lineWidth = 2;
  pen.begin();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TURN, x = Math.cos(a) * r, y = Math.sin(a) * r;
    pen.move(k.x + x * 1.3, k.y + y * 1.3);
    pen.line(k.x + x * 1.42, k.y + y * 1.42);
  }
  pen.stroke();
}
