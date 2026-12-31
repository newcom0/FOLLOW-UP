// Noir: the circles hang on the cables of a lift. A cable is drawn as the edge of a caption in a comic: a cream line, black
// ink, and short gold bars that run along it. Round the open one are the moon's thin rings and a broken gold one that
// turns, and the ring of the home is the dial over the door of a lift.
import { arcs, disc, drawn, span, TURN, type Dress, type G } from "./base";

const GOLD = "#f5b915", CREAM = "#fbf5e6", INK = "#080705", GREY = "#7d776a";

/** The broken ring round a button: long and short pieces, `turn` further on. */
const PIECES = [[0, 0.9], [1.14, 0.34], [1.72, 1.3], [3.3, 0.5], [4.05, 1.55]] as const;
function broken(g: G, x: number, y: number, r: number, turn: number, wide: number, color: string) {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.beginPath();
  for (const [from, long] of PIECES) {
    g.moveTo(x + Math.cos(from + turn) * r, y + Math.sin(from + turn) * r);
    g.arc(x, y, r, from + turn, from + turn + long);
  }
  g.stroke();
}

export const dress: Dress = {
  link(g, a, b, kind, t, seed) {
    const s = span(a, b, 0, 0);
    if (s.long <= 2) return;
    const line = (across: number, color: string, wide: number, from = 0, to = 1) => {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.beginPath();
      g.moveTo(s.x + s.ux * s.long * from - s.uy * across, s.y + s.uy * s.long * from + s.ux * across);
      g.lineTo(s.x + s.ux * s.long * to - s.uy * across, s.y + s.uy * s.long * to + s.ux * across);
      g.stroke();
    };
    g.lineCap = "butt";
    if (b.role === "dot") {
      g.globalAlpha = 0.6;
      line(0, CREAM, 1);
      g.globalAlpha = 1;
      return;
    }
    if (kind === "dash") {
      g.setLineDash([9, 6]);
      line(0, CREAM, 1.8);
      g.setLineDash([]);
      return;
    }
    if (kind === "soft") {
      line(0, INK, 6);
      line(0, GREY, 1.6);
      return;
    }
    line(0, INK, 11);
    line(-2.6, CREAM, 1.7);
    line(2.6, "rgb(251 245 230 / 0.5)", 1);
    // The bars go outwards, from the open one to what hangs on it.
    const room = Math.max(84, s.long * 0.5);
    g.setLineDash([22, room - 22]);
    g.lineDashOffset = -((t * 38 + seed * 47) % 100000);
    line(-2.6, GOLD, 4.2);
    g.setLineDash([9, room - 9]);
    g.lineDashOffset = -((t * 38 + seed * 47 - 30) % 100000);
    line(2.6, GOLD, 3);
    g.setLineDash([]);
    g.lineDashOffset = 0;
  },
  knot(g, k, _from, t, seed) {
    if (k.role === "dot") return disc(g, k.x, k.y, k.r, k.tone);
    if (k.role === "leaf") {
      // A button of the lift: black round it, then its cream edge, and a gold one that is broken and turns.
      disc(g, k.x, k.y, k.r + 8, INK);
      if (k.arm === "dash") return;
      g.strokeStyle = k.arm === "soft" ? GREY : CREAM;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(k.x, k.y, k.r + 7.4, 0, TURN);
      g.stroke();
      if (k.arm === "ink") broken(g, k.x, k.y, k.r + 4, t * 0.22 + seed * 1.3, 2.6, GOLD);
      return;
    }
    const open = k.role === "hub", r = k.r;
    disc(g, k.x, k.y, r * 1.07 + 2, INK);
    g.lineCap = "butt";
    // The rings that leave the moon, one after the other.
    for (let i = 0; i < (open ? 3 : 1); i++) {
      const u = (i + ((t * 0.12) % 1)) / 3;
      g.globalAlpha = (open ? 0.55 : 0.3) * Math.min(1, u * 8) * (1 - u);
      g.strokeStyle = CREAM;
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(k.x, k.y, r * (1.14 + u * 0.5), 0, TURN);
      g.stroke();
    }
    g.globalAlpha = 1;
    broken(g, k.x, k.y, r * 1.09 + 1, t * (open ? 0.16 : 0.06) + seed, open ? 3.6 : 2.4, GOLD);
  },
  ring(g, r, part, t) {
    g.lineCap = "butt";
    g.strokeStyle = CREAM;
    g.lineWidth = 1.6;
    arcs(g, r, part);
    g.globalAlpha = 0.5;
    g.lineWidth = 1;
    arcs(g, r - 6, part);
    // The dial's floors: a mark for each, a gold gem for every tenth.
    const n = 100, floor = ((t * 0.9) % n) | 0;
    g.globalAlpha = 0.8;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      if (!drawn(i, n, part) || i % 10 === 0) continue;
      const a = (i / n) * TURN - Math.PI / 2, x = Math.cos(a), y = Math.sin(a), long = i % 5 ? 6 : 10;
      g.moveTo(x * (r + 5), y * (r + 5));
      g.lineTo(x * (r + 5 + long), y * (r + 5 + long));
    }
    g.stroke();
    g.globalAlpha = 1;
    for (let i = 0; i < n; i += 10) {
      if (!drawn(i, n, part)) continue;
      const a = (i / n) * TURN - Math.PI / 2, x = Math.cos(a) * (r + 11), y = Math.sin(a) * (r + 11);
      g.fillStyle = GOLD;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9);
      g.lineTo(x - Math.sin(a) * 4, y + Math.cos(a) * 4);
      g.lineTo(x - Math.cos(a) * 9, y - Math.sin(a) * 9);
      g.lineTo(x + Math.sin(a) * 4, y - Math.cos(a) * 4);
      g.fill();
    }
    if (part < 0.99) return;
    // Where the lift is now.
    g.strokeStyle = GOLD;
    g.lineWidth = 5;
    g.beginPath();
    for (const half of [0, Math.PI]) {
      const a = (floor / n) * TURN - Math.PI / 2 + half;
      g.moveTo(Math.cos(a) * (r - 3), Math.sin(a) * (r - 3));
      g.arc(0, 0, r - 3, a, a + TURN * 0.055);
    }
    g.stroke();
  },
};
