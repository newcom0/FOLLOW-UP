// Baghdad: what hangs together is joined by a bridge, as the two sides of the city are: a deck on cables between two
// towers, with its lamps and what drives over it. The circles are glazed tiles in a rim of yellow brick, the open one
// makes rings on the water.
import type { Pen } from "../pen";
import { span, TURN, type Knot } from "./base";

const BRICK = "#d9b178", SHADE = "#8a5f33", TILE = "#1f97a0", CREAM = "#f6ecd8", COPPER = "#c8743c", LAMP = "#ffd48a";

/** A rim of bricks for a circle of the size 46: each a short piece with its joint. */
function bricks(pen: Pen, r: number, wide: number) {
  "worklet";
  const n = Math.max(12, Math.round((TURN * r) / 11)), one = (TURN * r) / n;
  pen.round = false;
  pen.begin();
  pen.oval(0, 0, r, r, 0);
  pen.strokeStyle = SHADE;
  pen.lineWidth = wide + 1.6;
  pen.stroke();
  pen.strokeStyle = BRICK;
  pen.lineWidth = wide;
  pen.dash = `${(one * 0.84).toFixed(2)},${(one * 0.16).toFixed(2)}`;
  pen.stroke();
  pen.dash = "";
}
/** A tile in its rim, and its shadow. */
function tile(pen: Pen) {
  "worklet";
  pen.disc(1.5, 4.5, 46 * 1.14, "rgba(0,0,0,0.34)");
  bricks(pen, 46 * 1.075, 46 * 0.11);
}
/** The open one: glaze, a thicker rim, and the teeth of a wall round it. */
function wall(pen: Pen) {
  "worklet";
  const r = 46, n = 20;
  pen.disc(1.5, 5, r * 1.2, "rgba(0,0,0,0.34)");
  pen.disc(0, 0, r * 1.09, TILE);
  bricks(pen, r * 1.14, r * 0.1);
  pen.strokeStyle = BRICK;
  pen.lineWidth = r * 0.07;
  for (let i = 0; i < n; i++) {
    const from = (i / n) * TURN;
    pen.begin();
    pen.arc(0, 0, r * 1.22, from, from + TURN / n / 2);
    pen.stroke();
  }
}

export function baghdadLink(pen: Pen, a: Knot, b: Knot, kind: Knot["arm"], t: number, seed: number) {
  "worklet";
  const s = span(a, b, 1, 1), { long } = s;
  if (long < 4) return;
  // Along the bridge, and up from it: the towers stand up, whichever way it goes.
  const flip = s.ux < -0.06 ? -1 : 1, vx = -s.uy * flip, vy = s.ux * flip;
  const px = (u: number, v: number) => s.x + s.ux * u + vx * v, py = (u: number, v: number) => s.y + s.uy * u + vy * v;
  const line = (u0: number, v0: number, u1: number, v1: number) => {
    pen.move(px(u0, v0), py(u0, v0));
    pen.line(px(u1, v1), py(u1, v1));
  };
  const deck = (v: number, wide: number, color: string) => {
    pen.strokeStyle = color;
    pen.lineWidth = wide;
    pen.begin();
    line(0, v, long, v);
    pen.stroke();
  };
  pen.round = true;
  if (b.role === "dot") return deck(0, 1.1, "rgba(246,236,216,0.5)");
  if (kind === "dash") {
    // Not built yet: only where it will go.
    pen.dash = "3,7";
    deck(0, 2, CREAM);
    pen.dash = "";
    return;
  }
  const strong = kind === "soft" ? 0.5 : 1;
  pen.globalAlpha = strong;
  deck(4, 2.8, "rgba(0,0,0,0.3)");
  deck(0.8, 4, SHADE);
  deck(0, 2.7, kind === "soft" ? "#cdbd9f" : CREAM);
  if (long > 56) {
    const one = long * 0.23, two = long * 0.77, tall = Math.min(24, long * 0.17) * (0.62 + 0.38 * Math.abs(s.ux));
    const hang = (u: number) => -3 - (tall - 3) * (2 * u - 1) * (2 * u - 1);
    pen.strokeStyle = CREAM;
    pen.lineWidth = 1.4;
    pen.begin();
    pen.move(px(3, 0), py(3, 0));
    pen.quad(px(one * 0.62, -tall * 0.42), py(one * 0.62, -tall * 0.42), px(one, -tall), py(one, -tall));
    // Between the towers the cable is one curve: its lowest place is 3 over the deck.
    pen.quad(px(long / 2, tall - 6), py(long / 2, tall - 6), px(two, -tall), py(two, -tall));
    pen.quad(px(long - one * 0.62, -tall * 0.42), py(long - one * 0.62, -tall * 0.42), px(long - 3, 0), py(long - 3, 0));
    pen.stroke();
    // What the deck hangs on.
    const n = Math.max(5, Math.round((two - one) / 10));
    pen.lineWidth = 0.8;
    pen.globalAlpha = strong * 0.62;
    pen.begin();
    for (let i = 1; i < n; i++) line(one + ((two - one) * i) / n, 0, one + ((two - one) * i) / n, hang(i / n));
    pen.stroke();
    pen.globalAlpha = strong;
    pen.round = false;
    for (const x of [one, two]) {
      pen.begin();
      line(x, 5, x, -tall - 1.5);
      pen.strokeStyle = SHADE;
      pen.lineWidth = 4.2;
      pen.stroke();
      pen.strokeStyle = COPPER;
      pen.lineWidth = 2.6;
      pen.stroke();
      pen.disc(px(x, -tall - 3), py(x, -tall - 3), 1.9, LAMP);
    }
    // A lamp on the cable, now this one a little brighter, now that one.
    if (kind === "ink")
      for (let i = 1; i < 6; i++) {
        const u = one + ((two - one) * i) / 6;
        pen.globalAlpha = 0.55 + 0.45 * Math.sin(t * 1.7 + i * 1.9 + seed);
        pen.disc(px(u, hang(i / 6)), py(u, hang(i / 6)), 1.4, LAMP);
      }
  }
  // Somebody drives over it, one each way.
  if (kind === "ink" && long > 34)
    for (const way of [1, -1]) {
      const u = (t * (0.09 + 0.02 * way) + seed * 0.37) % 1, x = way > 0 ? u * long : (1 - u) * long;
      pen.globalAlpha = Math.min(1, u * 8, (1 - u) * 8);
      pen.disc(px(x, -1.6), py(x, -1.6), 1.8, way > 0 ? "#fff4d6" : "#ff7a52");
    }
  pen.globalAlpha = 1;
}

export function baghdadKnot(pen: Pen, k: Knot, t: number, seed: number) {
  "worklet";
  if (k.role === "dot") return pen.disc(k.x, k.y, k.r, k.tone);
  if (k.role === "leaf") {
    if (k.arm === "dash") {
      pen.strokeStyle = BRICK;
      pen.lineWidth = 1.7;
      pen.round = false;
      pen.dash = "5,6";
      pen.begin();
      pen.oval(k.x, k.y, k.r * 1.09, k.r * 1.09, 0);
      pen.stroke();
      pen.dash = "";
      return;
    }
    pen.still("tile", k.x, k.y, k.r / 46, 0, k.arm === "soft" ? 0.55 : 1, tile);
    return;
  }
  const open = k.role === "hub";
  // The rings that it makes on the water.
  if (open) {
    pen.strokeStyle = "#dff4f2";
    pen.round = false;
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.17 + i / 3 + seed * 0.1) % 1, r = k.r * (1.22 + 0.42 * u);
      pen.globalAlpha = 0.5 * (1 - u) ** 1.6 * Math.min(1, u * 7);
      pen.lineWidth = 2.2 - 1.4 * u;
      pen.begin();
      pen.oval(k.x, k.y, r, r, 0);
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }
  pen.still("wall", k.x, k.y, k.r / 46, 0, open ? 1 : 0.7, wall);
}
