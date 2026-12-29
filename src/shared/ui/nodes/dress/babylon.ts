// Babylon: seals of glazed stone set in gold, on a fine double chain with beads of lapis. Behind the open one turns the
// eight-pointed star of Ishtar; the ring of the home is a band of gold with signs pressed into it.
import { arcs, disc, drawn, span, TURN, type Dress, type G } from "./base";

const LIGHT = "#f4d794", GOLD = "#d3a24a", DARK = "#7a541b", DEEP = "#06122b", LAPIS = "#2c5fb3";

/** The star: eight points of beaten metal, one side of each in the light, and thin rays between them. */
const star = (g: G, x: number, y: number, r: number, turn: number, strong: number) => {
  const long = r * 1.46, low = r * 0.97, half = 0.27;
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.globalAlpha = strong;
  g.strokeStyle = GOLD;
  g.lineWidth = 1.1;
  g.beginPath();
  for (let i = 0; i < 8; i++)
    for (const off of [-0.07, 0, 0.07]) {
      const a = ((i + 0.5) / 8) * TURN + off, far = r * (off ? 1.19 : 1.27);
      g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      g.lineTo(Math.cos(a) * far, Math.sin(a) * far);
    }
  g.stroke();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TURN;
      // The light comes from above, wherever the star has turned to.
      const shine = 0.5 - 0.5 * Math.sin(a + turn + side * 1.2);
      g.fillStyle = shine > 0.66 ? LIGHT : shine > 0.33 ? GOLD : DARK;
      g.beginPath();
      g.moveTo(Math.cos(a) * long, Math.sin(a) * long);
      g.lineTo(Math.cos(a + side * half) * low, Math.sin(a + side * half) * low);
      g.lineTo(Math.cos(a) * low * 0.9, Math.sin(a) * low * 0.9);
      g.fill();
    }
  }
  g.restore();
};

export const dress: Dress = {
  link(g, a, b, kind, t, seed) {
    const s = span(a, b, a.role === "hub" ? 3 : 1, b.role === "none" ? 0 : 1);
    if (s.long <= 2) return;
    const line = (off: number) => {
      g.moveTo(s.x - s.uy * off, s.y + s.ux * off);
      g.lineTo(s.x + s.ux * s.long - s.uy * off, s.y + s.uy * s.long + s.ux * off);
    };
    g.lineCap = "round";
    g.strokeStyle = GOLD;
    if (kind === "dash" || b.role === "dot") {
      g.globalAlpha = 0.85;
      g.lineWidth = b.role === "dot" ? 1 : 1.8;
      if (kind === "dash") g.setLineDash([1, 7]);
      g.beginPath();
      line(0);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
      return;
    }
    g.globalAlpha = kind === "soft" ? 0.5 : 1;
    g.strokeStyle = DEEP;
    g.lineWidth = 7;
    g.beginPath();
    line(0);
    g.stroke();
    g.strokeStyle = GOLD;
    g.lineWidth = 1.3;
    g.beginPath();
    line(-2.7);
    line(2.7);
    g.stroke();
    const n = Math.max(1, Math.floor(s.long / 26));
    // A gleam runs along the chain and lights bead after bead.
    const gleam = kind === "soft" ? -9 : ((t * 0.22 + seed * 0.37) % 1.7) * n;
    for (let i = 0; i < n; i++) {
      const at = (s.long * (i + 0.5)) / n, x = s.x + s.ux * at, y = s.y + s.uy * at;
      const near = Math.max(0, 1 - Math.abs(i + 0.5 - gleam) / 1.2);
      disc(g, x, y, 4.3, DARK);
      disc(g, x, y, 3.5, LIGHT);
      disc(g, x, y, 2.6, near > 0.5 ? "#dff0ff" : LAPIS);
      disc(g, x - 0.8, y - 0.9, 0.8, "#cfe2ff");
    }
    g.globalAlpha = 1;
  },
  knot(g, k, _from, t) {
    if (k.role === "hub") star(g, k.x, k.y, k.r, t * 0.06, 1);
    else if (k.role === "past") star(g, k.x, k.y, k.r, t * 0.06, 0.55);
  },
  ring(g, r, part, t) {
    g.strokeStyle = DEEP;
    g.lineWidth = 22;
    arcs(g, r, part);
    for (const [off, color, wide] of [[-11.5, DARK, 3], [-11.5, LIGHT, 1.2], [11.5, DARK, 3], [11.5, LIGHT, 1.2]] as const) {
      g.strokeStyle = color;
      g.lineWidth = wide;
      arcs(g, r + off, part);
    }
    // Pressed into it with a reed: wedges in groups, going round very slowly.
    const n = Math.round((TURN * r) / 9.5);
    g.fillStyle = GOLD;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      if (!drawn(i, n, part)) continue;
      const pick = Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
      if (pick > 0.86) continue;
      const a = (i / n) * TURN - Math.PI / 2 + (part > 0.99 ? t * 0.006 : 0);
      const wedge = (off: number, turn: number, long: number) => {
        const x = Math.cos(a) * (r + off), y = Math.sin(a) * (r + off);
        const u = a + turn, cx = Math.cos(u), cy = Math.sin(u);
        g.moveTo(x + cx * long - cy * 2.1, y + cy * long + cx * 2.1);
        g.lineTo(x + cx * long + cy * 2.1, y + cy * long - cx * 2.1);
        g.lineTo(x - cx * long, y - cy * long);
      };
      if (pick < 0.4) wedge(0, 0, 6);
      else if (pick < 0.62) {
        wedge(3.6, Math.PI / 2, 3.4);
        wedge(-3.6, Math.PI / 2, 3.4);
      } else {
        wedge(3.4, 0.5, 3.4);
        wedge(-3.6, -0.4, 3.4);
      }
    }
    g.fill();
  },
};
