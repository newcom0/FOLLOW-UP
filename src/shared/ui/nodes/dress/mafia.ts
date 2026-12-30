// The mafia: what hangs together is tied with a red thread between pins, as on the wall of whoever is after them. The
// circles are clay chips with stripes on their edge, round the open one turns the dial of a safe, and so does the home's.
import { disc, span, TURN, type Dress, type G, type Knot } from "./base";

const THREAD = "#c22a36", DEEP = "#6d1019", CREAM = "#f4e8d3", BRASS = "#d8a066", DARK = "#1a0f0a";

/** The pin that holds the thread: a red head with its light, and the shadow it throws. */
const pin = (g: G, x: number, y: number, r: number) => {
  disc(g, x + r * 0.5, y + r * 0.8, r, "rgb(0 0 0 / 0.5)");
  const head = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  head.addColorStop(0, "#ffb3ab");
  head.addColorStop(0.35, "#d8323f");
  head.addColorStop(1, DEEP);
  g.fillStyle = head;
  g.beginPath();
  g.arc(x, y, r, 0, TURN);
  g.fill();
};
/** The dial of a safe: fine marks all round, a longer one at every fifth, and a number at every tenth. */
const dial = (g: G, r: number, turned: number, long: number, part = 1, count = 100) => {
  for (const [every, far, wide] of [[1, 0.5, 1], [5, 0.8, 1.4], [10, 1, 2]] as const) {
    g.lineWidth = wide;
    g.beginPath();
    for (let i = 0; i < count * part; i += every) {
      const a = (i / count) * TURN - Math.PI / 2 + turned, x = Math.cos(a), y = Math.sin(a);
      g.moveTo(x * r, y * r);
      g.lineTo(x * (r + long * far), y * (r + long * far));
    }
    g.stroke();
  }
};
/** Somebody opens it: to one number, a stop, back to another, a stop. */
const opened = (t: number) => {
  const stops = [0, 0.31, -0.14, 0.22, 0], at = (t / 7) % 4, i = Math.floor(at), u = Math.min(1, (at - i) / 0.55), go = u * u * (3 - 2 * u);
  return (stops[i] + (stops[i + 1] - stops[i]) * go) * TURN;
};
/** The stripes on the edge of a chip. */
const stripes = (g: G, k: Knot, out: number, n: number, turned: number) => {
  g.lineCap = "butt";
  g.strokeStyle = CREAM;
  g.lineWidth = k.r * out;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TURN + turned;
    g.beginPath();
    g.arc(k.x, k.y, k.r * (1 + out / 2), a, a + TURN / n / 2.4);
    g.stroke();
  }
};

export const dress: Dress = {
  link(g, a, b, kind, t, seed) {
    const s = span(a, b);
    if (s.long < 4) return;
    const x2 = s.x + s.ux * s.long, y2 = s.y + s.uy * s.long;
    // It hangs a little, and moves as if a door had been opened.
    const sag = Math.min(26, s.long * 0.09) * (1 + 0.12 * Math.sin(t * 0.8 + seed * 1.7)), mx = (s.x + x2) / 2 + Math.sin(t * 0.6 + seed) * 1.6, my = (s.y + y2) / 2 + sag;
    const way = (dy: number) => {
      g.beginPath();
      g.moveTo(s.x, s.y + dy);
      g.quadraticCurveTo(mx, my + dy * 2, x2, y2 + dy);
    };
    g.lineCap = "round";
    if (b.role === "dot") {
      way(0);
      g.strokeStyle = THREAD;
      g.globalAlpha = 0.55;
      g.lineWidth = 1;
      g.stroke();
      g.globalAlpha = 1;
      return;
    }
    // Its shadow on the wall.
    way(5);
    g.strokeStyle = "rgb(0 0 0 / 0.42)";
    g.lineWidth = 2.6;
    g.stroke();
    way(0);
    if (kind === "dash") g.setLineDash([7, 7]);
    g.strokeStyle = kind === "soft" ? "#6f5a4c" : DEEP;
    g.lineWidth = 3;
    g.stroke();
    // Two strands turned round each other.
    if (kind !== "dash") g.setLineDash([3.4, 3]);
    g.strokeStyle = kind === "soft" ? "#a08a78" : "#e0434f";
    g.lineWidth = 1.8;
    g.stroke();
    g.setLineDash([]);
    if (b.role !== "none") pin(g, x2, y2, 4.4);
    if (a.role !== "none") pin(g, s.x, s.y, 4.4);
  },
  knot(g, k, _from, t, seed) {
    if (k.role === "dot") {
      disc(g, k.x, k.y, k.r, k.tone);
      disc(g, k.x, k.y, k.r * 0.45, CREAM);
      return;
    }
    if (k.role === "leaf") {
      const edge = 0.13;
      if (k.arm === "dash") {
        g.strokeStyle = BRASS;
        g.lineWidth = 1.6;
        g.setLineDash([5, 5]);
        g.beginPath();
        g.arc(k.x, k.y, k.r * 1.08, 0, TURN);
        g.stroke();
        g.setLineDash([]);
        return;
      }
      disc(g, k.x + 2, k.y + 5, k.r * (1 + edge), "rgb(0 0 0 / 0.42)");
      disc(g, k.x, k.y, k.r * (1 + edge), k.arm === "soft" ? "#5d4c42" : k.tone);
      g.globalAlpha = k.arm === "soft" ? 0.4 : 0.95;
      stripes(g, k, edge, 8, seed * 0.7 + 0.05 * Math.sin(t * 0.5 + seed));
      g.globalAlpha = 1;
      return;
    }
    const open = k.role === "hub";
    disc(g, k.x + 3, k.y + 7, k.r * 1.2, "rgb(0 0 0 / 0.42)");
    disc(g, k.x, k.y, k.r * 1.2, DARK);
    g.save();
    g.translate(k.x, k.y);
    g.strokeStyle = BRASS;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(0, 0, k.r * 1.2, 0, TURN);
    g.stroke();
    g.strokeStyle = CREAM;
    g.globalAlpha = open ? 0.9 : 0.45;
    dial(g, k.r * 1.05, open ? opened(t + seed) : 0, k.r * 0.11, 1, k.r > 60 ? 100 : 50);
    g.globalAlpha = 1;
    // The mark it is read at.
    if (open) {
      g.fillStyle = THREAD;
      g.beginPath();
      g.moveTo(0, -k.r * 1.19);
      g.lineTo(-k.r * 0.055, -k.r * 1.31);
      g.lineTo(k.r * 0.055, -k.r * 1.31);
      g.fill();
    }
    g.restore();
  },
  ring(g, r, part, t) {
    const turned = part < 0.99 ? 0 : opened(t) * 0.35;
    g.strokeStyle = BRASS;
    for (const [far, wide, strong] of [[0, 1.6, 0.9], [24, 1, 0.5]] as const) {
      g.lineWidth = wide;
      g.globalAlpha = strong;
      g.beginPath();
      g.arc(0, 0, r + far, -Math.PI / 2, -Math.PI / 2 + TURN * part);
      g.stroke();
    }
    g.strokeStyle = CREAM;
    g.globalAlpha = 0.62;
    dial(g, r + 4, turned, 14, part, 200);
    // Its numbers stand outside.
    g.fillStyle = CREAM;
    g.globalAlpha = 0.7;
    g.font = '600 13px "Readex Pro Variable", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (let i = 0; i < 20 * part; i++) {
      g.save();
      g.rotate((i / 20) * TURN + turned);
      g.fillText(String(i * 5), 0, -(r + 38));
      g.restore();
    }
    g.globalAlpha = 1;
  },
};
