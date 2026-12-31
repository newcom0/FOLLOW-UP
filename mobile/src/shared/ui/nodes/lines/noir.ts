// Noir: the circles hang on the cables of a lift, each drawn as the edge of a caption in a comic: a cream line, black ink,
// and short gold bars that run along it. A circle is a button with a broken gold ring that turns; the open one is the moon,
// and thin rings leave it.
import type { Pen } from "../pen";
import { span, stroke, TURN, type Knot } from "./base";

const GOLD = "#f5b915", CREAM = "#fbf5e6", INK = "#080705", GREY = "#7d776a";

/** The broken ring round a button: long and short pieces, `turn` further on. */
function broken(pen: Pen, x: number, y: number, r: number, turn: number, wide: number) {
  "worklet";
  const pieces = [0, 0.9, 1.14, 0.34, 1.72, 1.3, 3.3, 0.5, 4.05, 1.55];
  pen.strokeStyle = GOLD;
  pen.lineWidth = wide;
  for (let i = 0; i < pieces.length; i += 2) {
    pen.begin();
    pen.arc(x, y, r, pieces[i] + turn, pieces[i] + pieces[i + 1] + turn);
    pen.stroke();
  }
}

export function noirLink(pen: Pen, a: Knot, b: Knot, kind: Knot["arm"], t: number, seed: number) {
  "worklet";
  const s = span(a, b, 0, 0);
  if (s.long <= 2) return;
  const line = (across: number, color: string, wide: number) => {
    pen.strokeStyle = color;
    pen.lineWidth = wide;
    stroke(pen, s.x - s.uy * across, s.y + s.ux * across, s.x + s.ux * s.long - s.uy * across, s.y + s.uy * s.long + s.ux * across);
  };
  pen.round = false;
  if (b.role === "dot") return line(0, "rgba(251,245,230,0.6)", 1);
  if (kind === "dash") {
    pen.dash = "9,6";
    line(0, CREAM, 1.8);
    pen.dash = "";
    return;
  }
  if (kind === "soft") {
    line(0, INK, 6);
    line(0, GREY, 1.6);
    return;
  }
  line(0, INK, 11);
  line(-2.6, CREAM, 1.7);
  line(2.6, "rgba(251,245,230,0.5)", 1);
  // The bars go outwards, from the open one to what hangs on it.
  const room = Math.round(Math.max(84, s.long * 0.5)), gone = t * 38 + seed * 47;
  pen.dash = `22,${room - 22}`;
  pen.dashAt = -(gone % room);
  line(-2.6, GOLD, 4.2);
  pen.dash = `9,${room - 9}`;
  pen.dashAt = -((gone - 30 + room) % room);
  line(2.6, GOLD, 3);
  pen.dash = "";
  pen.dashAt = 0;
}

export function noirKnot(pen: Pen, k: Knot, t: number, seed: number) {
  "worklet";
  if (k.role === "dot") return pen.disc(k.x, k.y, k.r, k.tone);
  pen.round = false;
  if (k.role === "leaf") {
    pen.disc(k.x, k.y, k.r + 8, INK);
    if (k.arm === "dash") return;
    pen.strokeStyle = k.arm === "soft" ? GREY : CREAM;
    pen.lineWidth = 1.5;
    pen.begin();
    pen.oval(k.x, k.y, k.r + 7.4, k.r + 7.4, 0);
    pen.stroke();
    if (k.arm === "ink") broken(pen, k.x, k.y, k.r + 4, (t * 0.22 + seed * 1.3) % TURN, 2.6);
    return;
  }
  const open = k.role === "hub", r = k.r;
  pen.disc(k.x, k.y, r * 1.07 + 2, INK);
  pen.strokeStyle = CREAM;
  pen.lineWidth = 1.2;
  for (let i = 0; i < (open ? 3 : 1); i++) {
    const u = (i + ((t * 0.12) % 1)) / 3, far = r * (1.14 + u * 0.5);
    pen.globalAlpha = (open ? 0.55 : 0.3) * Math.min(1, u * 8) * (1 - u);
    pen.begin();
    pen.oval(k.x, k.y, far, far, 0);
    pen.stroke();
  }
  pen.globalAlpha = 1;
  broken(pen, k.x, k.y, r * 1.09 + 1, (t * (open ? 0.16 : 0.06) + seed) % TURN, open ? 3.6 : 2.4);
}
