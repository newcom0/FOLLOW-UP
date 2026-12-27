// What the night scenes share: clouds and fog made of noise, bare trees, and a soft light.
import { disc, rnd, TURN } from "./stage";

/** A strip of cloud in one colour, thin at its edges; it repeats from side to side. */
export function mist(color: readonly [number, number, number], seed: number, thick: number, w = 512, h = 160): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const g = canvas.getContext("2d");
  if (!g) return canvas;
  const image = g.createImageData(w, h);
  const noise = (x: number, y: number, cells: number, rows: number, k: number) => {
    const u = (x / w) * cells, v = (y / h) * rows;
    const i = Math.floor(u), j = Math.floor(v);
    const s = (u - i) ** 2 * (3 - 2 * (u - i)), t = (v - j) ** 2 * (3 - 2 * (v - j));
    const c = (a: number, b: number) => rnd(((i + a) % cells) * 31 + (j + b) * 17, seed + k);
    return (c(0, 0) * (1 - s) + c(1, 0) * s) * (1 - t) + (c(0, 1) * (1 - s) + c(1, 1) * s) * t;
  };
  for (let y = 0; y < h; y++) {
    const edge = Math.sin((y / h) * Math.PI);
    for (let x = 0; x < w; x++) {
      const n = noise(x, y, 4, 3, 1) * 0.5 + noise(x, y, 9, 6, 2) * 0.28 + noise(x, y, 20, 13, 3) * 0.15 + noise(x, y, 44, 28, 4) * 0.07;
      const a = Math.max(0, (n - 1 + thick) / thick) * edge;
      image.data.set([color[0], color[1], color[2], 255 * Math.min(1, a * a * 2.4)], (y * w + x) * 4);
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}
/** Draws a strip of it across the screen, moved by `x`. */
export function drift(g: CanvasRenderingContext2D, strip: HTMLCanvasElement, x: number, y: number, wide: number, high: number, w: number) {
  const from = -((((x % wide) + wide) % wide));
  for (let at = from; at < w; at += wide) g.drawImage(strip, at, y, wide + 1, high);
}

/** A bare tree, branch by branch, in one stroke for each thickness. */
export function bareTree(g: CanvasRenderingContext2D, x: number, y: number, tall: number, seed: number, color: string, lean = 0) {
  g.strokeStyle = color;
  g.lineCap = "round";
  let n = 0;
  const branch = (px: number, py: number, turn: number, long: number, wide: number, depth: number) => {
    // A branch is never straight: it bends twice on its way.
    let bx = px, by = py, a = turn;
    for (let k = 0; k < 3; k++) {
      a += (rnd(n++, seed) - 0.5) * 0.42;
      const ex = bx + Math.sin(a) * (long / 3), ey = by - Math.cos(a) * (long / 3);
      g.lineWidth = wide * (1 - k * 0.16);
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(ex, ey);
      g.stroke();
      if (depth < 6 && k > 0 && rnd(n++, seed) > 0.42) branch(ex, ey, a + (rnd(n++, seed) > 0.5 ? 1 : -1) * (0.5 + rnd(n++, seed) * 0.5), long * 0.56, wide * 0.5, depth + 1);
      bx = ex;
      by = ey;
    }
    if (depth >= 6 || long < 5) return;
    const split = 0.24 + rnd(n++, seed) * 0.34;
    branch(bx, by, a - split, long * (0.62 + rnd(n++, seed) * 0.18), wide * 0.62, depth + 1);
    branch(bx, by, a + split, long * (0.58 + rnd(n++, seed) * 0.2), wide * 0.58, depth + 1);
  };
  branch(x, y, lean, tall * 0.34, tall * 0.055, 0);
}

const fade = (g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, power: number) => {
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, a] of [[0, 1], [0.25, 0.5], [0.55, 0.16], [1, 0]] as const) light.addColorStop(at, `color-mix(in srgb, ${color} ${Math.round(a * power * 100)}%, transparent)`);
  g.fillStyle = light;
  g.fillRect(x - r, y - r, r * 2, r * 2);
};
const lights = new Map<string, HTMLCanvasElement>();
/** A round light that ends softly. The small ones are drawn once for each colour and copied. */
export function halo(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, power = 1) {
  if (r > 130) return fade(g, x, y, r, color, power);
  const key = color + power;
  let one = lights.get(key);
  if (!one) {
    one = Object.assign(document.createElement("canvas"), { width: 96, height: 96 });
    const c = one.getContext("2d");
    if (c) fade(c, 48, 48, 48, color, power);
    lights.set(key, one);
  }
  g.drawImage(one, x - r, y - r, r * 2, r * 2);
}

/** The full moon with its seas and craters. `side`: where its light comes from. */
export function moonAt(g: CanvasRenderingContext2D, x: number, y: number, r: number, side: number, c: { face: string; sea: readonly [number, number, number]; edge: string; glow: string }) {
  halo(g, x, y, r * 3.6, c.glow, 0.5);
  halo(g, x, y, r * 1.75, c.face, 0.5);
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, TURN);
  g.clip();
  g.fillStyle = c.face;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 0.75;
  g.drawImage(mist(c.sea, 3, 0.72, 256, 256), x - r * 1.1, y - r * 1.25, r * 2.4, r * 2.4);
  g.globalAlpha = 1;
  for (let i = 0; i < 26; i++) {
    const a = rnd(i, 41) * TURN, d = Math.sqrt(rnd(i, 42)) * r * 0.92, size = (0.012 + rnd(i, 43) ** 3 * 0.075) * r;
    const cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d;
    disc(g, cx, cy, size, `rgb(${c.sea.join(" ")} / 0.34)`);
    disc(g, cx + size * 0.22, cy + size * 0.22, size * 0.82, "rgb(255 250 236 / 0.4)");
  }
  const edge = g.createRadialGradient(x - side * r * 0.3, y - r * 0.3, r * 0.4, x, y, r);
  edge.addColorStop(0, "transparent");
  edge.addColorStop(1, c.edge);
  g.fillStyle = edge;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

/** A fir, row over row of hanging branches: `lit` on the side of the moon (`side`), `dark` on the other, with snow on them. */
export function fir(g: CanvasRenderingContext2D, x: number, y: number, tall: number, wide: number, seed: number, dark: string, lit: string, side: number, snow: number) {
  g.fillStyle = "#1a1412";
  g.fillRect(x - tall * 0.018, y - tall * 0.14, tall * 0.036, tall * 0.14);
  // From the dark side to the one in the moon, without an edge.
  const across = [dark, dark, lit].map((color, i) => [i / 2, color] as const);
  const skin = g.createLinearGradient(x - side * wide * 0.9, 0, x + side * wide * 0.9, 0);
  for (const [at, color] of across) skin.addColorStop(at, color);
  const deep = g.createLinearGradient(x - side * wide * 0.9, 0, x + side * wide * 0.9, 0);
  for (const [at, color] of across) deep.addColorStop(at, `color-mix(in srgb, ${color} 62%, ${dark})`);
  const rows = Math.round(Math.min(30, Math.max(8, tall / 13)));
  const high = (tall * 0.9) / rows;
  for (let i = 0; i < rows; i++) {
    const v = i / rows, cy = y - tall * 0.08 - v * tall * 0.9;
    for (const s of [-side, side]) {
      const half = wide * (1 - v) ** 0.88 * (0.8 + rnd(i * 2 + (s > 0 ? 1 : 0), seed) * 0.34) + tall * 0.012;
      const tip = cy + high * (0.55 + rnd(i, seed + 1) * 0.5);
      const teeth = Math.max(3, Math.min(9, Math.round(half / 9)));
      g.fillStyle = i % 2 ? skin : deep;
      g.beginPath();
      g.moveTo(x - s * half * 0.12, cy - high * 1.25);
      g.quadraticCurveTo(x + s * half * 0.5, cy - high * 0.5, x + s * half, tip);
      // The underside hangs in needles.
      for (let k = 1; k <= teeth; k++) {
        const u = 1 - k / (teeth + 1);
        const base = cy + (tip - cy) * u * u;
        g.lineTo(x + s * half * (u + 0.5 / (teeth + 1)), base + high * 0.02);
        g.lineTo(x + s * half * u, base + high * (0.42 + rnd(k + i * 9, seed + 2) * 0.4));
      }
      g.lineTo(x - s * half * 0.12, cy + high * 0.3);
      g.fill();
      if (!snow || rnd(i * 2 + (s > 0 ? 1 : 0), seed + 3) < 0.22) continue;
      // Snow on the back of the branch.
      const from = 0.2 + rnd(i, seed + 4) * 0.25;
      const on = (u: number, off: number) => [x + s * half * u, cy - high * 1.25 * (1 - u) ** 2 - high * u * (1 - u) + tip * 0 + (tip - cy) * u * u + off] as const;
      g.fillStyle = s === side ? `rgb(228 241 247 / ${snow})` : `rgb(142 178 196 / ${snow * 0.85})`;
      g.beginPath();
      g.moveTo(...on(from, 0));
      for (let k = 1; k <= 5; k++) g.lineTo(...on(from + (1 - from) * (k / 5), -high * 0.1 * Math.sin((k / 5) * Math.PI)));
      for (let k = 4; k >= 1; k--) g.lineTo(...on(from + (1 - from) * (k / 5), high * (0.16 + rnd(k + i, seed + 5) * 0.22)));
      g.fill();
    }
  }
}
