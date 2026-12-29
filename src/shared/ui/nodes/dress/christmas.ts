// Christmas: strings of lights, baubles, a wreath round the open circle.
import { arcs, disc, drawn, span, TURN, type Dress, type G } from "./base";

const LIGHTS = ["#ff5a52", "#ffc94d", "#6fd6ff", "#7fe08a", "#ff8fc4"];
const WIRE = "#6d9a94";
const FIR = ["#1d6b4d", "#2a8560", "#14523b"];

const light = (g: G, x: number, y: number, i: number, t: number, s: number, off: boolean) => {
  const on = !off && ((t * 0.8 + (i % 5) / 5) % 1 < 0.62 || Math.floor(t / 6) % 3 === 2);
  if (on) disc(g, x, y, s * 2.1, `${LIGHTS[i % 5]}30`);
  g.globalAlpha = on ? 1 : 0.38;
  disc(g, x, y, s, LIGHTS[i % 5]);
  g.globalAlpha = 1;
};
const wreath = (g: G, x: number, y: number, r: number, t: number) => {
  const wide = Math.max(4, Math.min(11, r * 0.17));
  const n = Math.round((TURN * r) / (wide * 1.15));
  for (const [row, off] of [[0, 0.75], [1, 1.35], [2, 0.95]] as const)
    for (let i = 0; i < n; i++) {
      const a = ((i + row / 3) / n) * TURN;
      const far = r + wide * off * 0.62;
      g.fillStyle = FIR[(i + row) % 3];
      g.beginPath();
      g.ellipse(x + Math.cos(a) * far, y + Math.sin(a) * far, wide, wide * 0.42, a + (row - 1) * 0.9 + Math.PI / 4, 0, TURN);
      g.fill();
    }
  const berries = Math.max(5, Math.round(r / 8));
  for (let i = 0; i < berries; i++) {
    const a = ((i + 0.5) / berries) * TURN + 0.3;
    light(g, x + Math.cos(a) * (r + wide * 0.7), y + Math.sin(a) * (r + wide * 0.7), i, t, wide * 0.3, false);
  }
  // Its bow.
  const by = y + r + wide * 0.7, s = wide * 1.35;
  g.fillStyle = "#d8304a";
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(x, by);
    g.bezierCurveTo(x + side * s, by - s * 1.2, x + side * s * 1.9, by - s * 0.5, x + side * s * 1.6, by + s * 0.3);
    g.quadraticCurveTo(x + side * s * 0.9, by + s * 0.5, x, by);
    g.moveTo(x, by);
    g.lineTo(x + side * s * 0.95, by + s * 1.5);
    g.lineTo(x + side * s * 0.35, by + s * 1.45);
    g.fill();
  }
  disc(g, x, by, s * 0.4, "#8c1d2c");
};
export const dress: Dress = {
  link(g, a, b, kind, t, seed) {
    const s = span(a, b, a.role === "hub" ? 4 : 0, b.role === "none" ? 0 : 3);
    if (s.long <= 2) return;
    const small = b.role === "dot";
    // The string hangs a little, and swings.
    const sag = small || b.role === "none" ? 0 : Math.min(16, s.long * 0.12) * (1 + 0.16 * Math.sin(t * 1.3 + seed));
    const at = (u: number) => ({ x: s.x + s.ux * s.long * u + Math.sin(t * 0.9 + seed) * sag * 0.18 * Math.sin(u * Math.PI), y: s.y + s.uy * s.long * u + 4 * u * (1 - u) * sag });
    g.strokeStyle = WIRE;
    g.lineWidth = small ? 1 : 1.7;
    if (kind === "dash") g.setLineDash([2, 6]);
    g.beginPath();
    g.moveTo(s.x, s.y);
    const m = at(0.5), e = at(1);
    g.quadraticCurveTo(2 * m.x - (s.x + e.x) / 2, 2 * m.y - (s.y + e.y) / 2, e.x, e.y);
    g.stroke();
    g.setLineDash([]);
    if (kind === "dash" || small) return;
    const n = Math.floor(s.long / 23);
    for (let i = 0; i < n; i++) {
      const p = at((i + 0.6) / n);
      light(g, p.x, p.y + 3, i + seed, t, 3.3, kind === "soft");
    }
  },
  knot(g, k, from, t) {
    if (k.role === "hub" || k.role === "past") return wreath(g, k.x, k.y, k.r, t);
    if (k.role !== "leaf" || !from) return;
    // The cap of a bauble, on the side of its string.
    const a = Math.atan2(from.y - k.y, from.x - k.x);
    const s = Math.max(3, k.r * 0.2);
    g.save();
    g.translate(k.x + Math.cos(a) * k.r, k.y + Math.sin(a) * k.r);
    g.rotate(a);
    g.fillStyle = "#f2bf4b";
    g.beginPath();
    g.roundRect(-s * 0.5, -s, s * 1.35, s * 2, 2);
    g.fill();
    g.strokeStyle = "#f2bf4b";
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(s * 1.3, 0, s * 0.5, 0, TURN);
    g.stroke();
    g.restore();
  },
  ring(g, r, part, t) {
    g.lineCap = "round";
    for (const [i, color] of FIR.entries()) {
      g.strokeStyle = color;
      g.lineWidth = 9 - i * 2.4;
      g.setLineDash([3 + i, 4 + i * 1.5]);
      g.lineDashOffset = i * 3;
      arcs(g, r + (i - 1) * 1.6, part);
    }
    g.setLineDash([]);
    g.lineDashOffset = 0;
    const n = Math.round((TURN * r) / 34);
    for (let i = 0; i < n; i++) if (drawn(i, n, part)) light(g, Math.cos((i / n) * TURN - Math.PI / 2) * r, Math.sin((i / n) * TURN - Math.PI / 2) * r, i, t, 3.8, false);
  },
};
