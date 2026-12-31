// Noir (Yasser's video of 31 December 2026, "I want this as a new premium theme"): a night city drawn in ink, only black,
// cream and gold. A large moon with thin rings, and before it a golden tower built of patterned tiles, with a crystal
// burning in its lantern. The drawing is our own; from the video come the ink, the three colours and the mood.
// The graphics card draws the sky (SHADER): its light is made of pen strokes that grow wider where it is brighter, so the
// tower's beam is seen as strokes that fill and empty again. The city is drawn here once, and what lives in it on every
// picture: the lift's light in the tower, windows, a train, birds, splinters of crystal. Nothing follows the mouse; only
// the tile or the window under it lights up.
import { between, ease, rnd, shape, touch, TURN, type MakePainter, type Point } from "./stage";

type G = CanvasRenderingContext2D;
export const GOLD = "#f5b915", DEEP = "#9c6a06", CREAM = "#fbf5e6", INK = "#080705";

const SHADER = `
/** The moon: its middle and its radius. */
uniform vec3 uMoon;
/** The lantern: its middle, and where its beam points. */
uniform vec3 uLamp;
/** Where the sky ends, how dark the middle of the page is kept, and how bright the whole is. */
uniform vec3 uSky;
uniform vec3 uPress;
/** 1: a low moon of old gold, for a page whose words stand before it. */
uniform float uGold;
const vec3 INK = vec3(0.030, 0.026, 0.020);
const vec3 AMBER = vec3(0.655, 0.405, 0.020);
const vec3 LIGHT = vec3(0.965, 0.730, 0.100);
const vec3 CREAM = vec3(0.985, 0.960, 0.900);
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float cloud(vec2 p) {
  return 0.52 * soft(p) + 0.30 * soft(p * 2.1 + 7.7) + 0.18 * soft(p * 4.3 + 3.1);
}
/** How far this place is from the middle of a pen stroke: 0 on it, 1 half way to the next one. */
float stroke(float d) {
  return abs(fract(d) - 0.5) * 2.0;
}
/** Four tones of ink, and between two of them strokes that grow wider: the way a pen shades. */
float pen(float light, float line, float edge) {
  float f = clamp(light, 0.0, 0.999) * 4.0, low = floor(f);
  return (low + smoothstep(line - edge, line + edge, (f - low) * (1.0 + 2.0 * edge) - edge)) / 4.0;
}
void main() {
  float r = uMoon.z, u = r / 150.0;
  vec2 q = at - uMoon.xy;
  float far = length(q), up = at.y / uSky.x;
  vec2 v = at / r;

  // The light of the sky: the glow over the roofs, the ring of light round the moon, and slow clouds in both.
  float drift = cloud(vec2(v.x * 0.52 - uTime * 0.010, v.y * 1.05));
  float light = 0.62 * smoothstep(0.26, 1.05, up + (drift - 0.5) * 0.42) + 0.46 * exp(-max(far - r, 0.0) / (r * 0.95));
  light += (drift - 0.5) * 0.34 * smoothstep(-0.1, 0.6, up);
  // The lantern's beam, and its fainter other end.
  vec2 b = at - uLamp.xy;
  float turn = atan(b.y, b.x) - uLamp.z;
  float off = atan(sin(turn), cos(turn)), back = atan(-sin(turn), -cos(turn));
  light += (0.50 * exp(-off * off * 150.0) + 0.22 * exp(-back * back * 210.0)) * exp(-length(b) / (r * 4.6)) * smoothstep(0.0, r * 0.3, length(b));
  // A press: a ring of light that opens in the strokes.
  float ring = (distance(at, uPress.xy) - uPress.z * r * 3.4) / (r * 0.34);
  light += 0.42 * exp(-ring * ring) * (1.0 - uPress.z) * step(0.001, uPress.z);
  // The middle of the page is kept dark: words stand there.
  vec2 c = (at - uSize * vec2(0.5, 0.52)) / (uSize * vec2(0.44, 0.50));
  light *= (1.0 - uSky.y * smoothstep(1.15, 0.1, length(c))) * uSky.z;

  // The strokes run round the moon, a little unsteady, and break here and there as a hand's do.
  float space = max(5.6 * u, 4.4), d = far / space + soft(v * 1.7) * 1.7;
  float line = mix(stroke(d), 1.0, 0.46 * soft(vec2(atan(q.y, q.x) * 21.0, floor(d) * 0.73)));
  float edge = 0.9 / (space * uPoints);
  float tone = pen(light, line, edge);
  vec3 paint = mix(INK, AMBER, min(tone * 1.12, 1.0));
  paint = mix(paint, LIGHT, 0.62 * smoothstep(0.74, 1.0, tone));

  // The rings that leave the moon.
  for (int k = 0; k < 4; k++) {
    float s = (float(k) + fract(uTime * 0.022)) / 4.0;
    float near = smoothstep(1.3, 0.2, abs(far - r * (1.08 + 1.5 * s)));
    paint += CREAM * near * 0.34 * smoothstep(0.0, 0.1, s) * (1.0 - s) * uSky.z;
  }

  // The moon: flat and pale, its seas a shade darker, and pen strokes on the side away from the light.
  float disc = smoothstep(r + 0.8, r - 0.8, far);
  if (disc > 0.0) {
    vec2 m = q / r;
    float sea = 0.0, soft_ = 1.6 / r;
    const vec3 SEAS[7] = vec3[7](vec3(0.40, -0.34, 0.215), vec3(0.62, 0.06, 0.11), vec3(0.20, 0.10, 0.085), vec3(-0.46, 0.40, 0.17), vec3(-0.16, 0.66, 0.09), vec3(-0.60, -0.16, 0.075), vec3(-0.22, -0.60, 0.12));
    for (int i = 0; i < 7; i++) sea = max(sea, smoothstep(SEAS[i].z + soft_, SEAS[i].z - soft_, distance(m, SEAS[i].xy)));
    float shade = smoothstep(0.15, 1.35, dot(m, vec2(-0.55, 0.83)) + 0.45 * length(m));
    float lines = stroke((m.x * 0.83 + m.y * 0.55) * r / max(4.6 * u, 3.8) + 0.5 * soft(m * 5.0));
    float dark = smoothstep(lines - 0.22, lines + 0.22, shade * 0.86);
    vec3 face = mix(CREAM, vec3(0.835, 0.800, 0.730), sea);
    face = mix(face, vec3(0.700, 0.610, 0.430), dark * 0.62);
    face *= mix(vec3(1.0), vec3(0.42, 0.28, 0.085), uGold);
    paint = mix(paint, face * mix(0.74, 1.0, uSky.z), disc);
  }

  // Clouds of ink that pass before the moon, with the moon's light on their upper edge.
  float bank = cloud(vec2(v.x * 0.62 - uTime * 0.017, v.y * 2.3) + 11.0);
  float low = smoothstep(-0.55, 0.75, q.y / r) * smoothstep(2.6, 1.1, abs(q.y / r - 0.5));
  float body = bank * 0.86 + low * 0.20 - 0.625;
  // In points of the screen from the cloud's edge: cut with a knife, and a line of one width drawn along it.
  float inside = body / max(fwidth(body) * uPoints, 1e-5);
  float mask = smoothstep(-0.7, 0.7, inside * uPoints);
  float rim = mask * smoothstep(1.9, 1.2, inside) * exp(-max(far - r, 0.0) / (r * 0.8));
  float shine = pen(0.34 * exp(-far / (r * 1.5)), stroke(at.y / space + bank * 3.0), edge);
  paint = mix(paint, mix(INK * 0.8, AMBER, shine * 0.9), mask * 0.94);
  paint = mix(paint, CREAM, rim * 0.85 * uSky.z);

  // Paper.
  paint += (hash(gl_FragCoord.xy + 3.0) - 0.5) * 0.020;
  color = vec4(paint, 1.0);
}`;

/** The signs on the tower's tiles. */
const SIGNS = ["gem", "eye", "gem", "bars", "rings", "slant", "rings", "bars", "eye", "slant", "sun", "gem"] as const;
type Sign = (typeof SIGNS)[number];
/** One tile, `s` wide and high, its middle at x, y. `lit`: 0 dark, 1 with the lift's light behind it. */
export function tile(g: G, sign: Sign, x: number, y: number, s: number, lit: number) {
  const r = s / 2, on = lit > 0.5, ground = on ? CREAM : "#0c0a07", mark = on ? "#120e07" : GOLD;
  g.fillStyle = ground;
  g.fillRect(x - r, y - r, s, s);
  g.fillStyle = g.strokeStyle = mark;
  if (sign === "gem") {
    shape(g, [[x, y - r * 0.8], [x + r * 0.5, y], [x, y + r * 0.8], [x - r * 0.5, y]], mark);
    shape(g, [[x, y - r * 0.8], [x, y + r * 0.8], [x - r * 0.5, y]], on ? "#4a3a16" : CREAM);
  } else if (sign === "eye") {
    g.beginPath();
    g.moveTo(x - r * 0.84, y);
    g.quadraticCurveTo(x, y - r * 0.98, x + r * 0.84, y);
    g.quadraticCurveTo(x, y + r * 0.98, x - r * 0.84, y);
    g.fill();
    g.fillStyle = ground;
    g.beginPath();
    g.arc(x, y, r * 0.34, 0, TURN);
    g.fill();
    g.fillStyle = mark;
    g.beginPath();
    g.arc(x, y, r * 0.14, 0, TURN);
    g.fill();
  } else if (sign === "bars") {
    for (let i = 0; i < 5; i++) {
      const tall = r * (0.5 + 1.1 * rnd(i, 3));
      g.fillRect(x - r * 0.76 + i * r * 0.32, y + r * 0.76 - tall, r * 0.22, tall);
    }
  } else if (sign === "rings" || sign === "sun") {
    g.lineWidth = Math.max(0.8, r * 0.13);
    for (const k of [0.8, 0.52, 0.24]) {
      g.beginPath();
      g.arc(x, y, r * k, 0, TURN);
      if (sign === "sun" && k < 0.6) g.fill();
      else g.stroke();
    }
  } else {
    g.lineWidth = Math.max(0.9, r * 0.17);
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      const c = i * r * 0.42, from = Math.max(-r * 0.8, c - r * 0.8), to = Math.min(r * 0.8, c + r * 0.8);
      g.moveTo(x + from, y + (c - from) * 1);
      g.lineTo(x + to, y + (c - to) * 1);
    }
    g.stroke();
  }
}

/** Strokes of a pen over a box, all one way; inside the clip that is set. */
function hatch(g: G, x: number, y: number, w: number, h: number, space: number, color: string, wide: number, seed: number) {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.beginPath();
  for (let k = 0, n = Math.ceil((w + h) / space); k < n; k++) {
    // A hand stops and starts again.
    const c = k * space, from = rnd(k, seed) * 0.3, to = 1 - rnd(k, seed + 1) * 0.3;
    const x0 = x + Math.min(w, c), y0 = y + Math.max(0, c - w), x1 = x + Math.max(0, c - h), y1 = y + Math.min(h, c);
    g.moveTo(x0 + (x1 - x0) * from, y0 + (y1 - y0) * from);
    g.lineTo(x0 + (x1 - x0) * to, y0 + (y1 - y0) * to);
  }
  g.stroke();
}

/** Each row of the city: its faces (before, at the side), its line, its lit windows and how many of them are lit. */
const ROWS = [
  { front: "#2a1e08", side: "#3a2a0a", line: "#4d380d", window: "#a87a14", lit: 0.2 },
  { front: "#16120a", side: "#231b0c", line: "#3f3214", window: "#e0a617", lit: 0.17 },
  { front: "#090806", side: "#13100a", line: "#8d8264", window: GOLD, lit: 0.13 },
] as const;
interface Pane {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  on: boolean;
}

export const noir: MakePainter = (stage) => {
  const { w, h, small, light, mirror, place, pane, hand } = stage;
  const door = place === "door", site = place === "site";
  const unit = between(Math.min(w / 1100, h / 820), 0.52, 1.7), power = site ? 0.72 : 1;
  // On an upright screen, and on every page of the app, words stand right before the scene: there it is quieter.
  const quiet = !door && (small || w < h || !!light);
  // The tower stands on the far side of the page, the moon behind its lantern.
  const far = small || quiet ? 0.92 : door ? 0.83 : 0.86, tx = (mirror ? 1 - far : far) * w;
  // On a phone the words of the sign-in page fill its upper half, as wide as the page: there the moon rises under them.
  const moon = { x: tx + (mirror ? 1 : -1) * 26 * unit, y: h * (small ? (door ? 0.71 : 0.24) : 0.3), r: (small ? 92 : 148) * unit };
  const foot = h, wide = (small ? 42 : 52) * unit;
  const lamp = { x: tx, y: moon.y - moon.r * 0.36, h: 128 * unit, w: 42 * unit };
  const glass = pane(SHADER);
  const panes: Pane[] = [];
  let press: (Point & { age: number }) | null = null;

  /** The parts of the tower from the lantern down: where each begins and ends, and how wide it is there. */
  const top = lamp.y + lamp.h * 0.5;
  const parts = [0, 0.27, 0.6, 1].map((v, i) => ({ y: top + (foot - top) * v, w: wide * [0.4, 0.62, 0.86, 1.1][i] }));
  const tiles: { x: number; y: number; s: number; sign: Sign }[] = [];
  for (let i = 0; i < 3; i++) {
    const a = parts[i], b = parts[i + 1];
    for (let y = a.y + (i ? 20 * unit : 7 * unit); ; ) {
      const s = (a.w + ((b.w - a.w) * (y - a.y)) / (b.y - a.y)) * 0.52;
      if (y + s > b.y - 9 * unit) break;
      tiles.push({ x: tx, y: y + s / 2, s, sign: SIGNS[tiles.length % SIGNS.length] });
      y += s * 1.16;
    }
  }

  /** What stands here hides the windows behind it: they don't light up through it. */
  const hide = (x: number, y: number, wide: number) => {
    for (let i = panes.length; i--; ) if (panes[i].x + panes[i].w > x && panes[i].x < x + wide && panes[i].y + panes[i].h > y) panes.splice(i, 1);
  };
  function building(g: G, row: 0 | 1 | 2, x: number, bw: number, tall: number, seed: number) {
    const { front, side, line, window, lit } = ROWS[row], y = foot - tall, u = unit * [0.7, 0.86, 1.1][row];
    // The side that looks at the tower takes its light.
    const to = tx > x + bw / 2 ? 1 : -1, deep = bw * (0.16 + 0.14 * rnd(seed, 9)), fx = to > 0 ? x : x + deep, fw = bw - deep, sx = to > 0 ? x + fw : x;
    const slope = deep * 0.34, kind = Math.floor(rnd(seed, 11) * 6);
    g.lineWidth = row === 2 ? 1.2 : 0.8;
    // What stands on the roof.
    g.fillStyle = front;
    g.strokeStyle = line;
    const mx = fx + fw / 2;
    hide(x, y, bw);
    if (kind < 2 || kind === 4) hide(mx - fw * 0.36, y - 46 * u, fw * 0.72);
    if (kind === 0) {
      // Steps, one on the other, and a needle.
      for (const [part, high] of [[0.72, 12], [0.44, 26], [0.2, 40]] as const) g.fillRect(mx - (fw * part) / 2, y - high * u, fw * part, high * u);
      g.beginPath();
      g.moveTo(mx, y - 40 * u);
      g.lineTo(mx, y - 86 * u);
      g.stroke();
    } else if (kind === 1 && row) {
      // A tank of water on its legs.
      const r = Math.min(13 * u, fw * 0.24);
      g.beginPath();
      for (const leg of [-1, 0, 1]) {
        g.moveTo(mx + leg * r * 0.8, y);
        g.lineTo(mx + leg * r * 0.7, y - 13 * u);
      }
      g.stroke();
      g.fillRect(mx - r, y - 34 * u, r * 2, 21 * u);
      shape(g, [[mx - r * 1.12, y - 34 * u], [mx, y - 46 * u], [mx + r * 1.12, y - 34 * u]], front);
      g.strokeRect(mx - r, y - 34 * u, r * 2, 21 * u);
    } else if (kind === 2) {
      g.beginPath();
      g.moveTo(mx, y);
      g.lineTo(mx, y - 46 * u);
      for (const [up, half] of [[18, 9], [28, 6.5], [37, 4]] as const) {
        g.moveTo(mx - half * u, y - up * u);
        g.lineTo(mx + half * u, y - up * u);
      }
      g.stroke();
    } else if (kind === 3) g.fillRect(fx + fw * 0.12, y - 9 * u, fw * 0.4, 9 * u);
    else if (kind === 4 && row < 2) shape(g, [[fx, y], [mx, y - fw * 0.55], [fx + fw, y]], front);

    g.fillStyle = front;
    g.fillRect(fx, y, fw, tall);
    const face: [number, number][] = to > 0 ? [[sx, y], [sx + deep, y + slope], [sx + deep, foot], [sx, foot]] : [[sx + deep, y], [sx, y + slope], [sx, foot], [sx + deep, foot]];
    shape(g, face, side);
    // Ink on the face that is turned away.
    g.save();
    g.beginPath();
    g.rect(fx, y, fw, tall);
    g.clip();
    const shade = fw * 0.42;
    hatch(g, to > 0 ? fx : fx + fw - shade, y, shade, Math.min(tall, 300 * u), 5.5 * u, row === 2 ? "rgb(251 245 230 / 0.075)" : "rgb(0 0 0 / 0.5)", 1, seed);
    g.restore();

    // The windows, in both faces.
    const size = [4.6, 6.4, 9.5][row] * u, gap = size * (1.5 + 0.7 * rnd(seed, 2)), rise = size * (2 + 0.6 * rnd(seed, 4)), high = size * (rnd(seed, 6) > 0.5 ? 1.5 : 1);
    const cols = Math.max(1, Math.floor((fw - gap * 0.6) / (size + gap * 0.62))), step = fw / cols, down = Math.min(26, Math.floor((tall - 16 * u) / rise));
    for (let j = 0; j < down; j++)
      for (let i = 0; i < cols; i++) {
        const v = rnd(i * 31 + j, seed + 21), px = fx + step * (i + 0.5) - size / 2, py = y + 12 * u + j * rise;
        const on = v < lit, pale = rnd(i + j * 17, seed + 5) > 0.82;
        // Those that can be seen change now and then, and answer the hand.
        if (row && v < lit + 0.05) panes.push({ x: px, y: py, w: size, h: high, color: pale ? CREAM : window, on });
        g.fillStyle = on ? (pale ? CREAM : window) : row === 2 ? "#1b1812" : "rgb(0 0 0 / 0.34)";
        g.fillRect(px, py, size, high);
      }
    if (deep > 12 * u)
      for (let j = 0; j < down; j++) {
        if (rnd(j, seed + 40) > lit * 1.5) continue;
        const a = deep * 0.3, py = y + slope * 0.5 + 12 * u + j * rise;
        g.fillStyle = window;
        g.globalAlpha = 0.75;
        g.fillRect(sx + a, py, deep * 0.4, high);
        g.globalAlpha = 1;
      }
    // Its line, brightest on the corner that looks at the light.
    g.strokeStyle = line;
    g.globalAlpha = row === 2 ? 0.55 : 0.8;
    g.beginPath();
    g.moveTo(to > 0 ? fx : fx + fw, foot);
    g.lineTo(to > 0 ? fx : fx + fw, y);
    g.lineTo(to > 0 ? fx + fw : fx, y);
    g.lineTo(to > 0 ? sx + deep : sx, y + slope);
    g.lineTo(to > 0 ? sx + deep : sx, foot);
    g.stroke();
    g.globalAlpha = 1;
    g.strokeStyle = row === 2 ? CREAM : GOLD;
    g.globalAlpha = [0.3, 0.42, 0.8][row];
    g.beginPath();
    g.moveTo(to > 0 ? fx + fw : fx, y);
    g.lineTo(to > 0 ? fx + fw : fx, Math.min(foot, y + 190 * u));
    g.stroke();
    g.globalAlpha = 1;
  }

  /** How high the city is at a place: low in the middle, where the page's words are, and high at both sides. */
  const skyline = (x: number) => 0.3 + 0.7 * ease(Math.abs(x / w - 0.5) * 2, small ? 0.2 : 0.3, 1);

  function tower(g: G) {
    for (let i = 0; i < 3; i++) {
      const a = parts[i], b = parts[i + 1], at = (x: number, y: number, k: number): [number, number] => [tx + (x * k) / 2, y];
      // The gold of its two edges: bright on the moon's side, deep on the other.
      const lit = mirror ? 1 : -1;
      shape(g, [at(-1, a.y, a.w), at(1, a.y, a.w), at(1, b.y, b.w), at(-1, b.y, b.w)], "#0c0a07");
      for (const s of [-1, 1]) {
        const color = s === lit ? GOLD : DEEP;
        shape(g, [at(s, a.y, a.w), at(s, a.y, a.w * 0.66), at(s, b.y, b.w * 0.66), at(s, b.y, b.w)], color);
        shape(g, [at(s, a.y, a.w * 0.94), at(s, a.y, a.w * 0.9), at(s, b.y, b.w * 0.9), at(s, b.y, b.w * 0.94)], INK);
      }
      g.save();
      g.beginPath();
      const dark = -lit;
      g.moveTo(...at(dark, a.y, a.w * 0.66));
      g.lineTo(...at(dark, a.y, a.w));
      g.lineTo(...at(dark, b.y, b.w));
      g.lineTo(...at(dark, b.y, b.w * 0.66));
      g.clip();
      hatch(g, dark > 0 ? tx : tx - b.w, a.y, b.w, b.y - a.y, 5 * unit, "rgb(0 0 0 / 0.5)", 1.1, i + 70);
      g.restore();
      if (!i) continue;
      // The collar where one part stands on the next: it widens upwards, with a rail at each side.
      const c = a.w * 1.36, y = a.y, th = 15 * unit;
      shape(g, [[tx - c / 2, y - th * 0.6], [tx + c / 2, y - th * 0.6], [tx + a.w * 0.56, y + th], [tx - a.w * 0.56, y + th]], GOLD);
      const half = lit > 0 ? tx : tx + c * 0.12;
      shape(g, lit > 0 ? [[tx - c / 2, y - th * 0.6], [half - c * 0.12, y - th * 0.6], [half - c * 0.1, y + th], [tx - a.w * 0.56, y + th]] : [[half, y - th * 0.6], [tx + c / 2, y - th * 0.6], [tx + a.w * 0.56, y + th], [half, y + th]], DEEP);
      g.strokeStyle = INK;
      g.lineWidth = 1.6 * unit;
      g.strokeRect(tx - c / 2, y - th * 0.6, c, 4.6 * unit);
      g.strokeStyle = GOLD;
      g.lineWidth = 1.5 * unit;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(tx + s * c * 0.5, y + th * 0.36, 7 * unit, s > 0 ? -1.2 : Math.PI - 1.9, s > 0 ? 1.9 : Math.PI + 1.2);
        g.stroke();
      }
    }
    for (const t of tiles) tile(g, t.sign, t.x, t.y, t.s, 0);

    // The lantern: a cage of black and gold round the crystal, and its needle.
    const { y, h: lh, w: lw } = lamp;
    const cage = (k: number) => {
      g.beginPath();
      g.moveTo(tx, y - lh * 0.5);
      g.bezierCurveTo(tx + lw * 0.62 * k, y - lh * 0.34, tx + lw * 0.66 * k, y + lh * 0.12, tx + lw * 0.36 * k, y + lh * 0.5);
      g.lineTo(tx - lw * 0.36 * k, y + lh * 0.5);
      g.bezierCurveTo(tx - lw * 0.66 * k, y + lh * 0.12, tx - lw * 0.62 * k, y - lh * 0.34, tx, y - lh * 0.5);
    };
    shape(g, [[tx - 3 * unit, y - lh * 0.44], [tx, y - lh * 0.86], [tx + 3 * unit, y - lh * 0.44]], INK);
    cage(1.06);
    g.fillStyle = INK;
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = GOLD;
    g.lineWidth = 1.7 * unit;
    for (const k of [1, 0.52]) {
      cage(k);
      g.stroke();
    }
    g.beginPath();
    for (const v of [-0.27, -0.1, 0.08, 0.27]) {
      g.moveTo(tx - lw, y + lh * v);
      g.quadraticCurveTo(tx, y + lh * v + 7 * unit, tx + lw, y + lh * v);
    }
    g.stroke();
    g.restore();
    g.fillStyle = GOLD;
    g.fillRect(tx - lw * 0.46, y + lh * 0.47, lw * 0.92, 5 * unit);
  }
  /** The crystal, seen from the front, turning: its faces are bright, then deep. */
  function crystal(g: G, x: number, y: number, r: number, turn: number, tall = 2.1) {
    const n = 5, up = r * tall, face = Array.from({ length: n + 1 }, (_, i) => (i / n) * TURN + turn);
    for (let i = 0; i < n; i++) {
      const a = face[i], b = face[i + 1], mid = Math.cos((a + b) / 2);
      // Only the faces that look at us.
      if (mid < 0) continue;
      const x0 = x + Math.sin(a) * r, x1 = x + Math.sin(b) * r, glow = Math.sin((a + b) / 2 + 0.9);
      shape(g, [[x, y - up], [x0, y - up * 0.12], [x1, y - up * 0.12]], glow > 0.35 ? CREAM : glow > -0.3 ? GOLD : DEEP);
      shape(g, [[x, y + up], [x0, y - up * 0.12], [x1, y - up * 0.12]], glow > 0.6 ? GOLD : glow > 0 ? "#c98f0c" : "#6d4a06");
    }
  }

  // A railway on its arches, before everything at the foot of the page.
  const rail = foot - (small ? 26 : 44) * unit;
  const birds = Array.from({ length: small ? 5 : 8 }, (_, i) => ({ x: rnd(i, 80) * 150 * unit, y: (rnd(i, 81) - 0.5) * 60 * unit, beat: rnd(i, 82) * TURN }));
  const splinters = Array.from({ length: site ? 4 : 7 }, (_, i) => ({ far: 0.62 + 0.6 * rnd(i, 60), up: rnd(i, 61) * 1.6 - 0.8, pace: 0.1 + 0.08 * rnd(i, 62), from: (i / 7) * TURN, size: (4 + 5 * rnd(i, 63)) * unit }));

  return {
    back(g) {
      if (!glass) {
        // Without a graphics card: the same sky, standing still.
        const soft = g.createLinearGradient(0, 0, 0, foot);
        for (const [at, color] of [[0, "#0a0806"], [0.42, "#1a1206"], [0.8, "#5c3d07"], [1, "#8a5b08"]] as const) soft.addColorStop(at, color);
        g.fillStyle = soft;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = "rgb(245 185 21 / 0.16)";
        g.lineWidth = 1.2;
        for (let r = moon.r * 1.1; r < Math.max(w, h) * 1.1; r += 11 * unit) {
          const from = rnd(Math.round(r), 1) * TURN;
          g.beginPath();
          g.arc(moon.x, moon.y, r, from, from + 0.5 + rnd(Math.round(r), 2) * 1.6);
          g.stroke();
        }
        g.fillStyle = CREAM;
        g.beginPath();
        g.arc(moon.x, moon.y, moon.r, 0, TURN);
        g.fill();
        g.fillStyle = "#d8cfb9";
        for (const [x, y, r] of [[0.4, -0.34, 0.215], [0.62, 0.06, 0.11], [0.2, 0.1, 0.085], [-0.46, 0.4, 0.17], [-0.22, -0.6, 0.12]]) {
          g.beginPath();
          g.arc(moon.x + x * moon.r, moon.y + y * moon.r, r * moon.r, 0, TURN);
          g.fill();
        }
      }
      panes.length = 0;
      const rows = [
        { from: 0.30, more: 0.24, width: 46, gap: 0.78 },
        { from: 0.19, more: 0.24, width: 68, gap: 0.9 },
        { from: 0.09, more: 0.30, width: 118, gap: 1.12 },
      ];
      rows.forEach(({ from, more, width, gap }, row) => {
        // The tower stands behind the last row.
        if (row === 2) {
          hide(tx - wide * 0.8, lamp.y - lamp.h, wide * 1.6);
          tower(g);
          if (quiet) {
            // What is drawn so far steps back into the dark.
            g.globalCompositeOperation = "source-atop";
            g.fillStyle = "rgb(8 7 5 / 0.45)";
            g.fillRect(0, 0, w, h);
            g.globalCompositeOperation = "source-over";
          }
        }
        const bw = width * unit * (small ? 0.8 : 1), n = Math.ceil(w / (bw * gap)) + 2;
        for (let i = 0; i < n; i++) {
          const x = (i - 0.6 + (rnd(i, row + 1) - 0.5) * 0.4) * bw * gap, wide = bw * (0.72 + 0.5 * rnd(i, row + 5)), mid = x + wide / 2;
          let tall = h * (from + more * rnd(i, row + 9)) * skyline(mid) * (small ? 0.72 : 1);
          // Nothing hides the tower but its own feet.
          if (row === 2) tall = Math.min(tall, h * (0.07 + 0.5 * Math.min(1, Math.max(0, Math.abs(mid - tx) - wide) / (260 * unit))));
          building(g, row as 0 | 1 | 2, x, wide, tall, i + row * 100);
        }
        // Between two rows there is air, with the city's light in it.
        if (row < 2) {
          const air = g.createLinearGradient(0, foot - h * 0.34, 0, foot);
          air.addColorStop(0, "rgb(168 112 10 / 0)");
          air.addColorStop(1, `rgb(168 112 10 / ${(0.3 - row * 0.12) * power})`);
          g.fillStyle = air;
          g.fillRect(0, foot - h * 0.34, w, h * 0.34);
        }
      });
      // The arches.
      hide(0, rail - 1, w);
      g.fillStyle = INK;
      g.fillRect(0, rail, w, foot - rail);
      const span = 74 * unit;
      for (let x = -span * 0.3; x < w; x += span) {
        g.fillStyle = "#1c160a";
        g.beginPath();
        g.moveTo(x + span * 0.14, foot);
        g.lineTo(x + span * 0.14, rail + (foot - rail) * 0.72);
        g.quadraticCurveTo(x + span * 0.5, rail + 2 * unit, x + span * 0.86, rail + (foot - rail) * 0.72);
        g.lineTo(x + span * 0.86, foot);
        g.fill();
      }
      g.fillStyle = CREAM;
      g.globalAlpha = 0.75;
      g.fillRect(0, rail, w, 1.2);
      g.globalAlpha = 1;
      if (door || !power) return;
      // On the map and behind pages the foot of the city goes back into the dark, so that what stands on it is read.
      const dusk = g.createLinearGradient(0, h * 0.5, 0, h);
      dusk.addColorStop(0, "rgb(8 7 5 / 0)");
      dusk.addColorStop(1, `rgb(8 7 5 / ${site ? 0.5 : 0.3})`);
      g.fillStyle = dusk;
      g.fillRect(0, h * 0.5, w, h * 0.5);
    },

    front(g, t, dt) {
      if (press && (press.age += dt) > 1.2) press = null;
      const burn = 0.82 + 0.12 * Math.sin(t * 1.3) + 0.06 * Math.sin(t * 4.1);
      glass?.draw({
        uTime: t,
        uMoon: [moon.x, moon.y, moon.r],
        uLamp: [lamp.x, lamp.y, (t * TURN) / 46 + (mirror ? 0.4 : 2.6)],
        uSky: [foot, door ? 0.42 : site ? 0.3 : 0.62, power],
        uGold: quiet ? 1 : 0,
        uPress: press && press.age < 1.1 ? [press.x, press.y, between(press.age / 1.1, 0.002, 1)] : [0, 0, 0],
      });
      const at = hand();

      // Birds, before the moon, once in a while.
      const pass = (t + 12) % 38, way = mirror ? -1 : 1;
      if (pass < 17) {
        const bx = (mirror ? w : 0) + way * (-190 * unit + (pass / 17) * (w + 380 * unit)), by = moon.y + moon.r * 0.1 - Math.sin((pass / 17) * Math.PI) * 60 * unit;
        g.strokeStyle = INK;
        g.lineWidth = 2.4 * unit;
        g.lineCap = "round";
        g.beginPath();
        for (const b of birds) {
          const x = bx + b.x, y = by + b.y + Math.sin(t * 0.8 + b.beat) * 5 * unit, up = Math.sin(t * 7 + b.beat) * 6 * unit, s = 10 * unit;
          g.moveTo(x - s, y - up);
          g.quadraticCurveTo(x - s * 0.4, y - up * 0.5 - 2 * unit, x, y);
          g.quadraticCurveTo(x + s * 0.4, y - up * 0.5 - 2 * unit, x + s, y - up);
        }
        g.stroke();
        g.lineCap = "butt";
      }

      // The lantern and its crystal.
      g.globalCompositeOperation = "lighter";
      const glow = g.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, 110 * unit);
      glow.addColorStop(0, `rgb(255 196 52 / ${(0.5 * burn * power).toFixed(3)})`);
      glow.addColorStop(0.35, `rgb(245 170 21 / ${(0.17 * burn * power).toFixed(3)})`);
      glow.addColorStop(1, "rgb(245 170 21 / 0)");
      g.fillStyle = glow;
      g.fillRect(lamp.x - 110 * unit, lamp.y - 110 * unit, 220 * unit, 220 * unit);
      g.globalCompositeOperation = "source-over";
      if (quiet) g.globalAlpha = 0.5;
      crystal(g, lamp.x, lamp.y + 3 * unit, 10.5 * unit, t * 0.5);
      g.globalAlpha = 1;
      // Its splinters go round it: before the tower, then behind it.
      for (const s of splinters) {
        const a = s.from + t * s.pace, x = lamp.x + Math.cos(a) * moon.r * s.far, y = lamp.y + s.up * 46 * unit + Math.sin(a) * 15 * unit + Math.sin(t * 0.7 + s.from) * 5 * unit;
        if (Math.sin(a) < 0 && Math.abs(x - tx) < lamp.w * 0.6) continue;
        g.save();
        g.translate(x, y);
        g.rotate(s.from + t * s.pace * 2.2);
        crystal(g, 0, 0, s.size * 0.42, a * 2.4, 2.6);
        g.restore();
      }

      // The lift: its light climbs from tile to tile, waits at the top, and comes down again.
      const n = tiles.length, trip = (t * 2.6) % (n * 2 + 10), floor = Math.round(trip < n + 5 ? n - 1 - trip : trip - n - 5);
      tiles.forEach((one, i) => {
        const near = Math.abs(i - floor), felt = touch(at, one.x, one.y, one.s * 1.2) > 0.25;
        if (near === 0 || felt) tile(g, one.sign, one.x, one.y, one.s, 1);
        else if (near < 3) {
          g.fillStyle = `rgb(251 245 230 / ${0.34 / near})`;
          g.fillRect(one.x - one.s / 2, one.y - one.s / 2, one.s, one.s);
        }
      });

      // Windows: someone goes home, someone comes back.
      panes.forEach((p, i) => {
        const beat = Math.floor(t / 7 + rnd(i, 91) * 9), other = rnd(i * 13 + beat, 92) > 0.86, felt = at !== null && Math.abs(at.x - p.x - p.w / 2) < p.w * 2.4 && Math.abs(at.y - p.y - p.h / 2) < p.h * 2.4;
        if (!other && !felt) return;
        g.fillStyle = felt || !p.on ? p.color : "#15120b";
        g.fillRect(p.x, p.y, p.w, p.h);
      });

      // The night train.
      const run = (t + 4) % 31, cars = small ? 4 : 7, car = 66 * unit, long = cars * car;
      if (run < 13) {
        const x0 = mirror ? w - (run / 13) * (w + long) : -long + (run / 13) * (w + long), high = 19 * unit, y = rail - high - 1.5 * unit;
        for (let i = 0; i < cars; i++) {
          const x = x0 + i * car;
          if (x > w || x + car < 0) continue;
          g.fillStyle = "#17130c";
          g.fillRect(x + 1.5 * unit, y, car - 3 * unit, high);
          g.fillStyle = CREAM;
          g.globalAlpha = 0.8;
          g.fillRect(x + 1.5 * unit, y, car - 3 * unit, 1.2);
          g.globalAlpha = 1;
          g.fillStyle = GOLD;
          for (let k = 0; k < 5; k++) g.fillRect(x + (7 + k * 11) * unit, y + 5 * unit, 7.5 * unit, 6.5 * unit);
        }
      }

      // A press: ink that bursts, as in a comic.
      if (press && press.age < 0.42) {
        const k = press.age / 0.42, out = ease(k, 0, 0.7), left = 1 - ease(k, 0.55, 1), points = 11, turn = rnd(Math.round(press.x), 5) * 2;
        const star = (r: number) =>
          Array.from({ length: points * 2 }, (_, i): [number, number] => {
            const a = (i / (points * 2)) * TURN + turn, long = i % 2 ? r * 0.5 : r * (0.8 + 0.4 * rnd(i, 7));
            return [press!.x + Math.cos(a) * long, press!.y + Math.sin(a) * long];
          });
        g.globalAlpha = left;
        const r = (14 + 30 * out) * Math.max(0.8, unit);
        shape(g, star(r * 1.24), INK);
        shape(g, star(r * 1.1), CREAM);
        shape(g, star(r * 0.84), GOLD);
        g.strokeStyle = CREAM;
        g.lineWidth = 1.6;
        g.beginPath();
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TURN + turn, from = r * (1.4 + 0.5 * out), to = from + r * (0.35 + 0.6 * rnd(i, 8)) * out;
          g.moveTo(press.x + Math.cos(a) * from, press.y + Math.sin(a) * from);
          g.lineTo(press.x + Math.cos(a) * to, press.y + Math.sin(a) * to);
        }
        g.stroke();
        g.globalAlpha = 1;
      }
    },
    press: (at) => {
      if (at) press = { ...at, age: 0 };
    },
  };
};
