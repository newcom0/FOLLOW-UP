// The website's sky (src/shared/scenes/sky.ts) on the phone. Only the clouds are made in another way: the site asks for the
// chance of each of 80,000 points sixteen times, half a second for one cloud here. The chances of the few corners are the
// same numbers; here they are taken once, and a row of points is read between them.
import { disc, rnd, TURN } from "@/shared/scenes/stage";
import { halo } from "@web/shared/scenes/sky";
export { bareTree, drift, fir, halo } from "@web/shared/scenes/sky";

/** The sizes of the noise: how many cells across and down, and its share. */
const SIZES = [[4, 3, 0.5], [9, 6, 0.28], [20, 13, 0.15], [44, 28, 0.07]] as const;
/** Clouds already made: the sign-in page and the map have the same ones. */
const made = new Map<string, HTMLCanvasElement>();

/** A strip of cloud in one colour, thin at its edges; it repeats from side to side. */
export function mist(color: readonly [number, number, number], seed: number, thick: number, w = 512, h = 160): HTMLCanvasElement {
  const key = [color, seed, thick, w, h].join();
  const known = made.get(key);
  if (known) return known;
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = canvas.getContext("2d")!;
  const image = g.createImageData(w, h), points = new Uint32Array(image.data.buffer), ink = color[0] | (color[1] << 8) | (color[2] << 16);
  const rows = Array.from({ length: h }, () => new Float32Array(w));
  SIZES.forEach(([cells, down, share], k) => {
    const at = new Float32Array((cells + 1) * (down + 2));
    for (let j = 0; j < down + 2; j++) for (let i = 0; i <= cells; i++) at[j * (cells + 1) + i] = share * rnd((i % cells) * 31 + j * 17, seed + k + 1);
    // Where each point of a row lies between its two corners: the same for all rows.
    const cell = new Uint8Array(w), way = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      const u = (x / w) * cells, i = Math.floor(u);
      cell[x] = i;
      way[x] = (u - i) ** 2 * (3 - 2 * (u - i));
    }
    const line = new Float32Array(cells + 1);
    for (let y = 0; y < h; y++) {
      const v = (y / h) * down, j = Math.floor(v), t = (v - j) ** 2 * (3 - 2 * (v - j)), from = j * (cells + 1), next = from + cells + 1, row = rows[y];
      for (let i = 0; i <= cells; i++) line[i] = at[from + i] * (1 - t) + at[next + i] * t;
      for (let x = 0; x < w; x++) {
        const i = cell[x], a = line[i];
        row[x] += a + (line[i + 1] - a) * way[x];
      }
    }
  });
  for (let y = 0; y < h; y++) {
    const edge = Math.sin((y / h) * Math.PI) / thick, row = rows[y], first = y * w, least = 1 - thick;
    for (let x = 0; x < w; x++) {
      const n = row[x] - least;
      if (n <= 0) continue;
      const a = n * edge, alpha = a * a * 612;
      points[first + x] = ink | ((alpha > 255 ? 255 : alpha) << 24);
    }
  }
  g.putImageData(image, 0, 0);
  made.set(key, canvas);
  return canvas;
}

/** The full moon with its seas and craters, as on the website. `side`: where its light comes from. */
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
