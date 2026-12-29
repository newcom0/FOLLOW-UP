// The national day of Iraq: a silk ribbon ties the circles and moves in the wind, in the colours of the flag and in their
// order: red, white with green in its middle, black. The
// open one stands on a star of eight points; the main one, at home, is the flag itself (./flag.ts), and round it hang
// pennants on a cord.
import { arcs, drawn, span, TURN, type Dress, type G } from "./base";
import { flag } from "./flag";

const RED = "#ce1126", WHITE = "#ffffff", BLACK = "#0a0b0e", GREEN = "#0b8a4a", GOLD = "#e3b457";
/** Across the ribbon, and how wide each is. */
const STRANDS = [[-3.6, RED, 3], [-1.4, WHITE, 2.2], [1.4, WHITE, 2.2], [0, GREEN, 1.5], [3.6, BLACK, 3]] as const;
const PENNANTS = [RED, WHITE, GREEN, BLACK];

/** Two squares, one turned on the other. */
const star = (g: G, x: number, y: number, r: number, turn: number) => {
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TURN + turn, far = i % 2 ? r * 0.7654 : r;
    g.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
  }
  g.closePath();
};

export const dress: Dress = {
  link(g, a, b, kind, t, seed) {
    const s = span(a, b, 0, 0);
    if (s.long <= 2) return;
    g.lineCap = "butt";
    if (kind === "dash" || b.role === "dot") {
      g.strokeStyle = b.role === "dot" ? "#c9d3da" : WHITE;
      g.lineWidth = b.role === "dot" ? 1.1 : 2;
      if (kind === "dash") g.setLineDash([3, 6]);
      g.beginPath();
      g.moveTo(s.x, s.y);
      g.lineTo(s.x + s.ux * s.long, s.y + s.uy * s.long);
      g.stroke();
      g.setLineDash([]);
      return;
    }
    const steps = Math.max(8, Math.round(s.long / 7));
    const high = Math.min(7, s.long * 0.07);
    g.globalAlpha = kind === "soft" ? 0.45 : 1;
    // The wind runs along it; the strands turn over each other a little, as silk does.
    const strand = (across: number, color: string, wide: number) => {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const wave = Math.sin(u * s.long * 0.045 - t * 2.4 + seed * 1.7);
        const fold = 0.72 + 0.28 * Math.cos(u * s.long * 0.045 - t * 2.4 + seed * 1.7 + 0.7);
        const off = Math.sin(Math.PI * u) * wave * high + across * fold;
        const x = s.x + s.ux * s.long * u - s.uy * off, y = s.y + s.uy * s.long * u + s.ux * off;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    };
    strand(0, "rgb(255 255 255 / 0.28)", 11.4);
    for (const [across, color, wide] of STRANDS) strand(across, color, wide);
    g.globalAlpha = 1;
  },
  knot(g, k, from, t) {
    if (k.role !== "hub" && k.role !== "past") return;
    const turn = t * 0.05;
    g.globalAlpha = k.role === "hub" ? 1 : 0.6;
    star(g, k.x, k.y, k.r * 1.4, turn);
    g.fillStyle = GREEN;
    g.fill();
    g.strokeStyle = GOLD;
    g.lineWidth = 2;
    g.stroke();
    star(g, k.x, k.y, k.r * 1.27, turn);
    g.strokeStyle = WHITE;
    g.lineWidth = 1;
    g.stroke();
    g.globalAlpha = 1;
    if (k.role === "hub" && !from) flag(g, k.x, k.y, k.r, t);
  },
  ring(g, r, part, t) {
    g.strokeStyle = GOLD;
    g.lineWidth = 2;
    arcs(g, r, part);
    const n = Math.round((TURN * r) / 30 / 4) * 4;
    for (let i = 0; i < n; i++) {
      if (!drawn(i, n, part)) continue;
      // Each pennant hangs inwards from the cord and swings.
      const a = ((i + 0.5) / n) * TURN - Math.PI / 2, half = ((TURN / n) * 0.82) / 2;
      const swing = Math.sin(t * 1.7 + i * 0.55) * 0.022;
      g.fillStyle = PENNANTS[i % 4];
      g.beginPath();
      g.moveTo(Math.cos(a - half) * r, Math.sin(a - half) * r);
      g.quadraticCurveTo(Math.cos(a) * (r + 1.5), Math.sin(a) * (r + 1.5), Math.cos(a + half) * r, Math.sin(a + half) * r);
      g.lineTo(Math.cos(a + swing) * (r - 24), Math.sin(a + swing) * (r - 24));
      g.fill();
      g.strokeStyle = "rgb(255 255 255 / 0.25)";
      g.lineWidth = 0.8;
      g.stroke();
    }
  },
};
