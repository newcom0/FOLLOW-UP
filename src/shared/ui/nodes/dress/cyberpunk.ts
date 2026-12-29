// Cyberpunk: cells of six sides with a burning edge, tied by the tracks of a circuit. Signals run along them; round the
// open one a reader turns, and the ring of the home is an instrument.
import { corner } from "../layout";
import { arcs, disc, TURN, type Dress, type G } from "./base";

const YELLOW = "#fcee0a", CYAN = "#19e3ff", PINK = "#ff2a86", INSIDE = "#0b0918";

const cell = (g: G, x: number, y: number, r: number) => {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
};
/** A line that burns: wide and faint, then thin and bright. */
const burn = (g: G, color: string, wide: number) => {
  g.strokeStyle = color;
  g.globalAlpha = 0.16;
  g.lineWidth = wide * 5;
  g.stroke();
  g.globalAlpha = 0.3;
  g.lineWidth = wide * 2.6;
  g.stroke();
  g.globalAlpha = 1;
  g.lineWidth = wide;
  g.stroke();
};

export const dress: Dress = {
  ways: 3,
  link(g, a, b, kind, t, seed, bend) {
    const c = b.role === "none" ? null : corner(a.x, a.y, b.x, b.y, bend);
    const color = b.role === "none" ? YELLOW : b.tone;
    g.lineCap = "butt";
    g.lineJoin = "miter";
    g.beginPath();
    g.moveTo(a.x, a.y);
    if (c) g.lineTo(c.x, c.y);
    g.lineTo(b.x, b.y);
    if (b.role === "dot") {
      g.strokeStyle = color;
      g.globalAlpha = 0.6;
      g.lineWidth = 1;
      g.stroke();
      g.globalAlpha = 1;
      return;
    }
    if (kind !== "ink") {
      g.strokeStyle = kind === "soft" ? "#66708c" : color;
      g.lineWidth = 1.6;
      if (kind === "dash") g.setLineDash([5, 6]);
      g.stroke();
      g.setLineDash([]);
      return;
    }
    burn(g, color, 1.8);
    // The signals: short bright marks on their way out, one or two at a time.
    const long = c ? Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y) : Math.hypot(b.x - a.x, b.y - a.y);
    g.setLineDash([16, Math.max(90, long * 0.7)]);
    g.lineDashOffset = -((t * 120 + seed * 57) % 100000);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 3;
    g.stroke();
    g.setLineDash([]);
    g.lineDashOffset = 0;
    if (c) disc(g, c.x, c.y, 2.6, color);
  },
  knot(g, k, _from, t, seed) {
    if (k.role === "dot") {
      cell(g, k.x, k.y, k.r);
      g.fillStyle = k.tone;
      g.globalAlpha = 0.8;
      g.fill();
      g.globalAlpha = 1;
      return;
    }
    if (k.role === "leaf") {
      cell(g, k.x, k.y, k.r * 1.1);
      g.fillStyle = INSIDE;
      g.fill();
      if (k.arm === "dash") {
        g.strokeStyle = k.tone;
        g.lineWidth = 1.8;
        g.setLineDash([6, 5]);
        g.stroke();
        g.setLineDash([]);
      } else burn(g, k.arm === "soft" ? "#66708c" : k.tone, 2);
      // Now and then one of them loses the signal for a moment.
      if (k.arm === "ink" && Math.sin(t * 0.7 + seed * 2.1) > 0.985) {
        g.fillStyle = k.tone;
        g.globalAlpha = 0.35;
        g.fillRect(k.x - k.r * 1.3, k.y - k.r * 0.3 + Math.sin(t * 40) * k.r * 0.5, k.r * 2.6, k.r * 0.16);
        g.globalAlpha = 1;
      }
      return;
    }
    // The reader round the open one: three arcs that turn against each other, and four marks.
    const r = k.r, open = k.role === "hub";
    g.lineCap = "butt";
    for (const [far, from, size, pace, color, wide] of [[1.12, 0, 1.5, 0.5, CYAN, 2], [1.12, Math.PI, 0.9, 0.5, CYAN, 2], [1.24, 1, 0.7, -0.35, PINK, 3], [1.24, 3.4, 0.35, -0.35, PINK, 3]] as const) {
      if (!open && far > 1.2) continue;
      g.beginPath();
      g.arc(k.x, k.y, r * far, from + t * pace, from + t * pace + size);
      burn(g, color, wide);
    }
    if (!open) return;
    g.strokeStyle = YELLOW;
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TURN;
      g.moveTo(k.x + Math.cos(a) * r * 1.3, k.y + Math.sin(a) * r * 1.3);
      g.lineTo(k.x + Math.cos(a) * r * 1.42, k.y + Math.sin(a) * r * 1.42);
    }
    g.stroke();
  },
  ring(g, r, part, t) {
    g.lineCap = "butt";
    g.strokeStyle = CYAN;
    g.lineWidth = 1.4;
    g.globalAlpha = 0.8;
    arcs(g, r, part);
    g.globalAlpha = 0.14;
    g.lineWidth = 9;
    arcs(g, r, part);
    g.globalAlpha = 0.75;
    // Its scale: a short mark for each step, a long one for each tenth.
    const n = 240;
    for (const [every, long, wide] of [[1, 6, 1], [10, 13, 1.8]] as const) {
      g.lineWidth = wide;
      g.beginPath();
      for (let i = 0; i < n; i += every) {
        if (((i / n) * 2) % 1 > part) continue;
        const a = (i / n) * TURN - Math.PI / 2, x = Math.cos(a), y = Math.sin(a);
        g.moveTo(x * (r + 5), y * (r + 5));
        g.lineTo(x * (r + 5 + long), y * (r + 5 + long));
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    if (part < 0.99) return;
    for (const [far, from, size, pace, color] of [[-7, 0, 0.5, 0.09, YELLOW], [-7, 2.6, 0.2, 0.09, YELLOW], [-7, 4.2, 0.8, -0.06, PINK]] as const) {
      g.beginPath();
      g.arc(0, 0, r + far, from + t * pace, from + t * pace + size);
      burn(g, color, 2.4);
    }
  },
};
