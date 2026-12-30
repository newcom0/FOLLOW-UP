// Makes the pictures of public/scenes from what trace.mjs gathered:
//   node scripts/scenes/mix.mjs baghdad --size 1920x1080 --name wide --from <the folder of the raw numbers>
// First the noise is taken out: each point is mixed with those round it that are the same thing (its colour, how far it is)
// and as bright, as far as the noise there lets one tell. How noisy a place is, the two halves say by how much they differ.
//   --out <folder>   somewhere else     --png   to look at one closely     --raw   with its noise
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { SCENES } from "./scenes.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const [scene, ...rest] = process.argv.slice(2);
const flag = (name, or) => { const i = rest.indexOf(`--${name}`); return i < 0 ? or : (rest[i + 1] ?? "").startsWith("--") || rest[i + 1] === undefined ? true : rest[i + 1]; };
const [W, H] = flag("size", "1280x720").split("x").map(Number), N = W * H;
const name = flag("name", "wide"), from = path.resolve(flag("from", "raw")), out = path.resolve(flag("out", path.join(here, "../../public/scenes")));
const { files, layers } = SCENES[scene];

/** A light: its mean (three numbers a point, from the top left), and how far off that may be, squared. */
function read(layer) {
  const b = readFileSync(path.join(from, `${scene}-${name}-${W}x${H}-${layer}.raw`)), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const mean = new Float32Array(N * 3), off = new Float32Array(N);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = ((H - 1 - y) * W + x) * 4, o = y * W + x, a = Math.max(1, f[i + 3]), c = Math.max(1, f[N * 4 + i + 3]);
      let d = 0;
      for (let k = 0; k < 3; k++) {
        mean[o * 3 + k] = (f[i + k] + f[N * 4 + i + k]) / (a + c);
        d += (f[i + k] / a - f[N * 4 + i + k] / c) / 6;
      }
      off[o] = d * d;
    }
  return { mean, off };
}
const light = (m, i) => (m[i * 3] + m[i * 3 + 1] + m[i * 3 + 2]) / 3;
/** The mean over a small square round each point. */
function round(a, r) {
  const one = new Float32Array(N), two = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) if (x + k >= 0 && x + k < W) { s += a[y * W + x + k]; n++; } one[y * W + x] = s / n; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) if (y + k >= 0 && y + k < H) { s += one[(y + k) * W + x]; n++; } two[y * W + x] = s / n; }
  return two;
}
const SPREAD = [1 / 16, 1 / 4, 3 / 8, 1 / 4, 1 / 16];
function clean(layer, colors, air) {
  let { mean, off } = read(layer);
  if (flag("raw", false)) return mean;
  // One point that is far brighter than all those round it is a stray look, not a thing.
  const calm = mean.slice();
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, l = light(mean, i);
      let second = 0, first = 0;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (u || v) { const q = light(mean, i + v * W + u); if (q > first) { second = first; first = q; } else if (q > second) second = q; }
      if (l > second * 1.6 + 1e-4) for (let k = 0; k < 3; k++) calm[i * 3 + k] *= (second * 1.2 + 1e-5) / l;
    }
  mean = calm;
  off = round(off, 3);
  for (let turn = 0; turn < 5; turn++) {
    const step = 1 << turn, next = new Float32Array(N * 3), left = new Float32Array(N), seen = round(off, 1);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x, l = light(mean, i), sure = 1 / (2.6 * Math.sqrt(seen[i]) + 1e-5 + l * 0.006);
        let r = 0, g = 0, b = 0, all = 0, var_ = 0;
        for (let v = -2; v <= 2; v++) {
          const yy = y + v * step;
          if (yy < 0 || yy >= H) continue;
          for (let u = -2; u <= 2; u++) {
            const xx = x + u * step;
            if (xx < 0 || xx >= W) continue;
            const j = yy * W + xx;
            const c = Math.abs(colors[i * 3] - colors[j * 3]) + Math.abs(colors[i * 3 + 1] - colors[j * 3 + 1]) + Math.abs(colors[i * 3 + 2] - colors[j * 3 + 2]);
            const like = c / (0.006 + 0.30 * (colors[i * 3] + colors[i * 3 + 1] + colors[i * 3 + 2])) + (Math.abs(air[i * 3] - air[j * 3]) * 140) / (1 + step * 0.5) + Math.abs(light(mean, j) - l) * sure;
            const w = SPREAD[u + 2] * SPREAD[v + 2] * Math.exp(-like);
            r += mean[j * 3] * w; g += mean[j * 3 + 1] * w; b += mean[j * 3 + 2] * w;
            var_ += off[j] * w * w;
            all += w;
          }
        }
        next[i * 3] = r / all; next[i * 3 + 1] = g / all; next[i * 3 + 2] = b / all;
        left[i] = var_ / (all * all);
      }
    mean = next;
    off = left;
  }
  return mean;
}

const done = new Map();
/** From 8 on a layer is no light, and has no noise to take out. */
const of = (layer) => done.get(layer) ?? done.set(layer, layers[layer].id >= 8 ? read(layer).mean : clean(layer, of("colors"), of("air"))).get(layer);
const browser = await chromium.launch({ channel: "chrome" }), page = await browser.newPage(), png = !!flag("png", false);
mkdirSync(out, { recursive: true });
for (const [file, { light: whole, much = 1, parts, even, fine = 0.94 }] of Object.entries(files)) {
  const sheet = Buffer.alloc(N * 4, 255), high = [0, 0, 0];
  const from3 = whole ? [0, 1, 2].map((c) => [of(whole), c, much]) : parts.map((p) => p && [of(p[0]), p[1], p[2]]);
  from3.forEach((p, c) => {
    const some = [];
    for (let i = 0; i < N; i++) {
      const v = p ? Math.max(0, p[0][i * 3 + p[1]] * p[2]) : 0;
      if (i % 53 === 0) some.push(v);
      sheet[i * 4 + c] = Math.min(255, 255 * (even ? v : v ** (1 / 2.2)) + 0.5);
    }
    some.sort((a, b) => a - b);
    high[c] = some[Math.floor(some.length * 0.99)];
  });
  const text = await page.evaluate(async ([t, W, H, kind, fine]) => {
    const bytes = Uint8ClampedArray.from(atob(t), (c) => c.charCodeAt(0)), sheet = new OffscreenCanvas(W, H);
    sheet.getContext("2d").putImageData(new ImageData(bytes, W, H), 0, 0);
    const b = new Uint8Array(await (await sheet.convertToBlob({ type: kind, quality: fine })).arrayBuffer());
    let s = "";
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return btoa(s);
  }, [sheet.toString("base64"), W, H, png ? "image/png" : "image/webp", fine]);
  const to = path.join(out, `${scene}-${name}-${file}.${png ? "png" : "webp"}`);
  writeFileSync(to, Buffer.from(text, "base64"));
  console.log(`${path.basename(to)}: ${(Buffer.byteLength(text, "base64") / 1024).toFixed(0)} KB; the brightest hundredth is over ${high.map((v) => v.toFixed(3)).join(", ")}`);
}
await browser.close();
