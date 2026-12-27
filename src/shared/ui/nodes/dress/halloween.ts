// Halloween: everything hangs in one spider's web. Threads with drops of dew, a small spider on its way, lanterns that
// glow, and round the home a web from edge to edge.
import { arcs, disc, drawn, span, TURN, type Dress, type G } from "./base";

const SILK = "#efe6f5", BLACK = "#0a0610";

const spider = (g: G, x: number, y: number, turn: number, s: number, t: number) => {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.strokeStyle = g.fillStyle = BLACK;
  g.lineWidth = 1.3 * s;
  g.lineCap = "round";
  g.beginPath();
  for (const side of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const step = Math.sin(t * 9 + k * 1.7 + side) * 1.5 * s;
      const out = (k - 1.5) * 4.2 * s;
      g.moveTo(0, 0);
      g.quadraticCurveTo(out * 0.6, side * 7 * s, out + step, side * 9.5 * s);
    }
  g.stroke();
  g.beginPath();
  g.ellipse(-3.4 * s, 0, 4.8 * s, 3.9 * s, 0, 0, TURN);
  g.ellipse(2.3 * s, 0, 2.6 * s, 2.3 * s, 0, 0, TURN);
  g.fill();
  g.restore();
};

export const dress: Dress = {
  link(g, a, b, kind, t, seed) {
    const s = span(a, b, 0, 0);
    if (s.long <= 2) return;
    const sway = Math.sin(t * 0.9 + seed * 1.3);
    const thread = (off: number, sag: number) => {
      const mx = s.x + s.ux * s.long * 0.5 - s.uy * (off + sag), my = s.y + s.uy * s.long * 0.5 + s.ux * (off + sag);
      g.moveTo(s.x - s.uy * off * 0.3, s.y + s.ux * off * 0.3);
      g.quadraticCurveTo(mx, my, s.x + s.ux * s.long - s.uy * off * 0.3, s.y + s.uy * s.long + s.ux * off * 0.3);
    };
    g.strokeStyle = SILK;
    g.globalAlpha = kind === "soft" ? 0.4 : b.role === "dot" ? 0.5 : 0.85;
    g.lineWidth = b.role === "dot" ? 0.9 : 1.5;
    if (kind === "dash") g.setLineDash([2, 6]);
    g.beginPath();
    thread(0, sway * 1.5);
    g.stroke();
    g.setLineDash([]);
    if (kind === "dash" || b.role === "dot") {
      g.globalAlpha = 1;
      return;
    }
    const high = Math.min(11, s.long * 0.16);
    g.globalAlpha *= 0.6;
    g.lineWidth = 0.9;
    g.beginPath();
    thread(high, sway * 2);
    thread(-high, sway * 1.4);
    // Short threads across.
    const n = Math.max(2, Math.round(s.long / 17));
    for (let i = 1; i < n; i++) {
      const u = i / n, wide = 2 * u * (1 - u) * high + 1.2, at = s.long * u;
      const x = s.x + s.ux * at, y = s.y + s.uy * at;
      g.moveTo(x - s.uy * wide, y + s.ux * wide);
      g.quadraticCurveTo(x - s.ux * 3, y - s.uy * 3, x + s.uy * wide, y - s.ux * wide);
    }
    g.stroke();
    g.globalAlpha = 1;
    for (let i = 1; i < n; i += 2) {
      const bright = Math.max(0, Math.sin(t * 1.1 + i * 1.9 + seed));
      const at = (s.long * i) / n;
      g.globalAlpha = 0.25 + bright * 0.7;
      disc(g, s.x + s.ux * at, s.y + s.uy * at, 1.5, "#ffffff");
    }
    g.globalAlpha = 1;
    // On one thread in three a spider goes there and back.
    if (seed % 3 || kind === "soft" || s.long < 34) return;
    const turn = (t * 0.07 + seed * 0.21) % 2, there = turn < 1;
    const at = s.long * (0.1 + 0.8 * (there ? turn : 2 - turn));
    spider(g, s.x + s.ux * at, s.y + s.uy * at, Math.atan2(s.uy, s.ux) + (there ? 0 : Math.PI), 0.9, t);
  },
  knot(g, k, _from, t, seed) {
    if (k.role === "hub" || k.role === "past") {
      // Its own small web.
      const far = k.r * 1.5, n = 14;
      g.strokeStyle = SILK;
      g.globalAlpha = k.role === "hub" ? 0.6 : 0.35;
      g.lineWidth = 1;
      g.beginPath();
      const at = (i: number, r: number) => [k.x + Math.cos((i / n) * TURN) * r, k.y + Math.sin((i / n) * TURN) * r] as const;
      for (let i = 0; i < n; i++) {
        g.moveTo(...at(i, k.r));
        g.lineTo(...at(i, far));
        for (const u of [1.14, 1.28, 1.42]) {
          g.moveTo(...at(i, k.r * u));
          g.quadraticCurveTo(...at(i + 0.5, k.r * (u - 0.08)), ...at(i + 1, k.r * u));
        }
      }
      g.stroke();
      g.globalAlpha = 1;
      return;
    }
    if (k.role !== "leaf" || k.arm !== "ink") return;
    // A candle burns in it.
    const glow = 0.75 + 0.15 * Math.sin(t * 6.3 + seed * 2) + 0.1 * Math.sin(t * 15.1 + seed * 5);
    const r = k.r * 1.75;
    const light = g.createRadialGradient(k.x, k.y, k.r * 0.8, k.x, k.y, r);
    light.addColorStop(0, "rgb(255 158 52 / 0.55)");
    light.addColorStop(1, "rgb(255 158 52 / 0)");
    g.globalAlpha = glow;
    g.fillStyle = light;
    g.fillRect(k.x - r, k.y - r, r * 2, r * 2);
    g.globalAlpha = 1;
  },
  ring(g, r, part, t) {
    g.strokeStyle = SILK;
    g.lineWidth = 1.6;
    g.globalAlpha = 0.85;
    arcs(g, r, part);
    const n = 28;
    g.lineWidth = 1;
    g.globalAlpha = 0.5;
    g.beginPath();
    const at = (i: number, far: number) => [Math.cos((i / n) * TURN - Math.PI / 2) * far, Math.sin((i / n) * TURN - Math.PI / 2) * far] as const;
    for (let i = 0; i < n; i++) {
      if (!drawn(i, n, part)) continue;
      g.moveTo(...at(i, r - 26));
      g.lineTo(...at(i, r + 16));
      for (const off of [-10, -20]) {
        g.moveTo(...at(i, r + off));
        g.quadraticCurveTo(...at(i + 0.5, r + off - 9), ...at(i + 1, r + off));
      }
      g.moveTo(...at(i, r + 11));
      g.quadraticCurveTo(...at(i + 0.5, r + 5), ...at(i + 1, r + 11));
    }
    g.stroke();
    g.globalAlpha = 1;
    if (part < 0.99) return;
    for (const [from, pace] of [[0.6, 0.035], [3.4, -0.028]] as const) {
      const a = from + t * pace;
      spider(g, Math.cos(a) * r, Math.sin(a) * r, a + (pace > 0 ? Math.PI / 2 : -Math.PI / 2), 1.25, t);
    }
  },
};
