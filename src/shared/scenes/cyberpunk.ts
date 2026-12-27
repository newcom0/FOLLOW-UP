// Cyberpunk: a city that never sleeps, in the rain. Towers stand behind each other in a lit haze, signs burn and flicker,
// flying cars keep to their lanes, and the wet street gives all of it back. The graphics card draws it (SHADER); the
// signs are written here. The city stands still for the mouse: only the sign under it shines, and a press on
// that sign breaks its picture for a moment. The water on the street is real (./water.ts): a hand leaves a wake in it, a
// press is a stone thrown in, and what the water mirrors moves with the waves.
import { grain, type Pane } from "./pane";
import { between, ease, rnd, sparks, TURN, type Box, type Painter, type Point, type Stage } from "./stage";
import { makeWater } from "./water";

const YELLOW = "#fcee0a", CYAN = "#19e3ff", PINK = "#ff2a86", MINT = "#3dffb0";

const SHADER = `
uniform sampler2D uSigns, uGrain, uWater;
uniform vec4 uWords;
/** The sign under the hand: its middle and half its size, as p is. How brightly it shines, and how broken it is. */
uniform vec4 uSign;
uniform float uFloor, uCome, uShine, uBreak, uPlace, uRain, uHush;
const vec3 CYAN = vec3(0.02, 0.72, 1.0);
const vec3 PINK = vec3(1.0, 0.03, 0.36);
const vec3 GOLD = vec3(1.0, 0.62, 0.14);

/** The sky and the towers at p: x from the middle, y up from the street, both in heights of the screen. */
vec3 city(vec2 p, float side) {
  float up = clamp(p.y / uFloor, 0.0, 1.0);
  vec3 g = texture(uGrain, vec2(p.x * 0.5 - uTime * 0.004, p.y * 1.3)).rgb;
  float haze = exp(-p.y * 3.4);
  vec3 near = mix(vec3(0.30, 0.03, 0.26), vec3(0.02, 0.16, 0.30), smoothstep(-0.7, 0.7, p.x + g.b * 0.5 - 0.25));
  vec3 c = mix(vec3(0.006, 0.004, 0.022), near, haze * 0.9) + near * g.b * g.g * (1.0 - up) * 0.5;
  // Two beams that search the clouds.
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? -1.0 : 1.0;
    vec2 q = p - vec2(s * side * 0.62, 0.1);
    float turn = s * (0.16 + 0.22 * sin(uTime * (0.13 + 0.05 * float(k)) + float(k) * 2.0));
    float off = abs(q.x * cos(turn) + q.y * sin(turn)) / (0.012 + q.y * 0.07);
    c += (k == 0 ? CYAN : PINK) * 0.05 * exp(-off * off) * step(0.0, q.y) * smoothstep(1.0, 0.1, q.y);
  }
  for (int i = 0; i < 6; i++) {
    float z = float(i) / 5.0;
    float size = mix(0.6, 1.9, z * z);
    vec2 v = vec2(p.x + float(i) * 7.31, p.y) / size;
    float wide = 0.062;
    float cell = floor(v.x / wide);
    float fx = fract(v.x / wide);
    float id = hash(vec2(cell, float(i) * 13.0));
    float id2 = hash(vec2(cell + 40.0, float(i) * 7.0));
    // Low in the middle, where the words are; high at the sides, like a street seen along its length.
    float here = ((cell + 0.5) * wide - float(i) * 7.31) * size;
    float open = smoothstep(0.1, 0.95, abs(here) / side);
    float tall = (0.09 + 0.30 * id) * mix(0.30, 1.6, open * open * mix(0.8, 1.0, z)) * mix(1.25, 0.8, z);
    float gap = 0.05 + 0.10 * id2;
    float mid = abs(fx - 0.5);
    float step1 = v.y > tall * 0.82 && id2 > 0.4 ? 0.16 : 0.0;
    bool in_ = v.y < tall && mid < 0.5 - gap - step1;
    float mast = id > 0.55 ? tall + 0.05 + id2 * 0.05 : 0.0;
    float air = (1.0 - z) * 0.85;
    vec3 fog = near * (0.30 + 1.25 * exp(-p.y * 3.6)) * air;
    if (in_) {
      vec3 wall = vec3(0.008, 0.008, 0.020) * (0.6 + id) + fog;
      // Windows no smaller than what the screen can show; each tower has its own kind.
      float least = 3.2 / (uSize.y * size);
      vec2 w = vec2((fx - 0.5) * wide, v.y) / max(vec2(id > 0.6 ? 0.0066 : 0.0032, id > 0.6 ? 0.0040 : 0.0052), vec2(least));
      vec2 wi = floor(w);
      vec2 wf = abs(fract(w) - 0.5);
      float lit = hash(wi + vec2(cell * 3.7, float(i) * 31.0));
      float floor_ = hash(vec2(wi.y, cell + float(i)));
      float on = step(mix(0.93, 0.70, id2), lit) * (0.3 + 0.7 * hash(wi + 5.0)) + step(0.965, floor_) * 0.55;
      // Whole floors are dark: nobody works there tonight.
      on *= step(0.3, hash(vec2(floor(wi.y / 5.0), cell * 1.7)));
      on *= 1.0 - 0.8 * step(0.985, hash(wi + floor(uTime * 1.7 + lit * 9.0)));
      float glass = smoothstep(0.42, 0.26, wf.x) * smoothstep(0.36, 0.22, wf.y);
      vec3 tint = id < 0.22 ? CYAN * 0.8 : id < 0.32 ? PINK : id < 0.82 ? mix(GOLD, vec3(1.0, 0.82, 0.55), lit) : vec3(0.60, 0.80, 1.0);
      wall += tint * on * glass * mix(0.42, 0.62, z);
      // The haze of the street climbs up the walls, and an edge catches the light.
      wall += near * exp(-p.y * 9.0) * 0.5 + near * smoothstep(0.012, 0.0, 0.5 - gap - step1 - mid) * 0.35;
      // A tube of light down one side of some towers.
      if (id2 > 0.72) {
        float tube = abs(mid - (0.5 - gap - step1) + 0.022);
        float pulse = 0.75 + 0.25 * sin(uTime * 2.0 - v.y * 60.0 + id * 40.0);
        wall += (id > 0.5 ? CYAN : PINK) * (exp(-tube * 260.0) * 1.5 + exp(-tube * 30.0) * 0.16) * pulse;
      }
      c = wall;
    } else if (v.y < mast && mid < 0.012) {
      c = vec3(0.01, 0.01, 0.02) + fog;
    }
    if (mast > 0.0) {
      float d = length(vec2((fx - 0.5) * wide, v.y - mast));
      c += vec3(1.0, 0.10, 0.10) * exp(-d * d * 60000.0) * (0.5 + 0.5 * sin(uTime * 2.2 + id * 30.0)) * 1.4;
    }
    // The lanes of the flying cars run between the rows of towers.
    if (i == 1 || i == 3 || i == 4) {
      float way = i == 3 ? -1.0 : 1.0;
      float lane = 0.30 + 0.13 * float(i == 1 ? 0 : i == 3 ? 1 : 2);
      float run = p.x * way - uTime * (0.035 + 0.022 * float(i)) + float(i) * 3.0;
      float n = floor(run / 0.21);
      float car = hash(vec2(n, float(i)));
      if (car > 0.3) {
        vec2 d = vec2(fract(run / 0.21) - 0.2 - car * 0.6, (p.y - lane - (car - 0.5) * 0.035 - p.x * 0.05 * way) / 0.21) * 0.21;
        float s = mix(190000.0, 60000.0, z);
        c += vec3(1.0, 0.93, 0.76) * exp(-dot(d - vec2(0.006, 0.0) * size, d - vec2(0.006, 0.0) * size) * s) * 1.6;
        c += vec3(1.0, 0.05, 0.12) * exp(-dot(d + vec2(0.006, 0.0) * size, d + vec2(0.006, 0.0) * size) * s) * 1.3;
        c += vec3(1.0, 0.12, 0.2) * exp(-abs(d.y) * 900.0) * smoothstep(-0.055, -0.006, d.x) * step(d.x, -0.006) * 0.28;
      }
    }
  }
  return c;
}
/** How far p is from the sign under the hand. */
float off(vec2 p) { return length(max(abs(p - uSign.xy) - uSign.zw, 0.0)); }
vec4 signs(vec2 p, float side) {
  vec2 uv = vec2(p.x / (side * 2.0) + 0.5, 1.0 - p.y / uFloor);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  vec4 s = texture(uSigns, uv);
  // One sign at a time goes off for a moment (they hang in three rows on each side).
  float which = uv.x > 0.5 ? (uv.y < 0.47 ? 0.0 : uv.y < 0.67 ? 1.0 : 2.0) : uv.y > 0.65 ? 3.0 : uv.x < 0.125 ? 4.0 : 5.0;
  float dead = step(0.86, hash(vec2(which, floor(uTime * 0.6)))) * step(0.5, hash(vec2(floor(uTime * 17.0), which)));
  float felt = uShine * smoothstep(0.07, 0.01, off(p));
  return vec4(pow(s.rgb, vec3(2.0)) * s.a * s.a * 2.0 * (1.0 - 0.75 * dead * (1.0 - felt)) * (1.0 + felt * (0.6 + 0.2 * sin(uTime * 31.0))), smoothstep(0.9, 1.0, s.a));
}
vec3 seen(vec2 p, float side) {
  vec4 s = signs(p, side);
  return (s.a > 0.99 ? vec3(0.0) : city(p, side) * (1.0 - s.a)) + s.rgb;
}
void main() {
  vec2 px = at;
  float side = uSize.x / uSize.y * 0.5;
  vec2 p = vec2((px.x - uSize.x * 0.5) / uSize.y, uFloor - px.y / uSize.y);
  // The sign breaks into strips.
  float strip = hash(vec2(floor(p.y * 34.0), floor(uTime * 16.0)));
  float torn = uBreak * step(0.62, strip) * (strip - 0.8) * 0.5 * smoothstep(0.09, 0.02, off(p));
  p.x += torn;
  vec3 c;
  if (p.y > 0.0) {
    c = seen(p, side);
  } else {
    // The street: the same city upside down in the water, drawn out and broken by it.
    float far = -p.y;
    vec3 g = texture(uGrain, vec2(p.x * 0.8 / (0.25 + far * 2.2), far * 3.0)).rgb;
    vec3 g2 = texture(uGrain, vec2(p.x * 0.55 + uTime * 0.012, far * 7.0 / (0.3 + far * 2.0) - uTime * 0.03)).rgb;
    float wave = (g2.b - 0.5) * 0.05 + (g2.g - 0.5) * 0.045 * (0.15 + far * 3.0);
    float wet = smoothstep(0.28, 0.60, g.b * 0.6 + g.g * 0.4 + 0.1);
    // The waves of what touched it.
    vec2 slope = texture(uWater, vec2(px.x / uSize.x, far / (1.0 - uFloor))).rg * 6.0;
    // A faint one is still seen, a high one does not tear the picture.
    slope /= 1.0 + length(slope);
    wet = max(wet, length(slope));
    wave += slope.x * 0.085;
    // Light in water is drawn out downwards: two looks at it, one above the other.
    float deep = max(0.0, far * 2.1 + (g2.g - 0.5) * 0.06 + slope.y * 0.17);
    c = (seen(vec2(p.x + wave, deep), side) + seen(vec2(p.x + wave * 1.5, deep + 0.012 + far * 0.16), side)) * 0.5;
    c = c * mix(0.22, 0.82, wet) + vec3(0.005, 0.005, 0.012);
    c *= smoothstep(0.36, 0.0, far) * 0.8 + 0.2;
    // The side of a wave that looks at the city takes its light, the other one is dark.
    vec3 neon = mix(PINK, CYAN, smoothstep(-0.35, 0.35, p.x + (g2.b - 0.5) * 0.8));
    c *= 1.0 - 0.6 * max(slope.y, 0.0);
    c += (neon * 0.5 + vec3(0.12, 0.16, 0.20)) * pow(max(abs(slope.x) * 0.45 - slope.y, 0.0), 1.7) * 1.5;
    // Drops hit the ground.
    vec2 cell = vec2(p.x / (0.05 + far * 0.24), far / (0.02 + far * 0.10)) ;
    vec2 ci = floor(cell);
    float beat = uTime * 1.3 + hash(ci) * 7.0;
    vec2 cf = fract(cell) - 0.5 - (vec2(hash(ci + floor(beat)), hash(ci + floor(beat) + 9.0)) - 0.5) * 0.5;
    float ring = fract(beat);
    c += vec3(0.35, 0.6, 0.75) * smoothstep(0.05, 0.0, abs(length(cf) - ring * 0.32)) * (1.0 - ring) * 0.16 * uRain * step(0.45, hash(ci + floor(beat) + 3.0));
  }
  // The rain, in three depths.
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    vec2 r = vec2(px.x + px.y * 0.10, px.y) / uSize.y * vec2(330.0 - fk * 90.0, 8.0 - fk * 2.0);
    r.y -= uTime * (11.0 + fk * 2.6) + hash(vec2(floor(r.x), fk)) * 40.0;
    float h = hash(floor(r) + fk * 17.0);
    vec2 f = fract(r);
    c += vec3(0.42, 0.62, 0.82) * step(0.88, h) * smoothstep(0.34, 0.0, abs(f.x - 0.5)) * smoothstep(0.0, 0.7, f.y) * smoothstep(1.0, 0.85, f.y) * (0.035 + fk * 0.03) * uRain;
  }
  // A little quieter under the words of a page. The map has no such shade: its circles stand in the open street.
  vec2 from = max(uWords.xy - px, px - uWords.zw);
  float away = length(max(from, 0.0));
  c *= mix(uHush, 1.0, smoothstep(0.0, 260.0, away)) * uPlace;
  c *= 1.0 - 0.10 * step(0.5, fract(px.y / 3.0));
  if (uBreak > 0.01) c = mix(c, vec3(c.r * 1.6, c.g * 0.7, c.b * 1.5), abs(torn) * 9.0);
  c = max(c - 0.0035, 0.0);
  c = c / (1.0 + c * 0.42);
  color = vec4(pow(c, vec3(1.0 / 2.2)) * uCome + (hash(px + fract(uTime)) - 0.5) / 90.0, 1.0);
}`;

/** The signs of the street: where they hang (shares of half the width from the middle, and of the height to the street). */
const SIGNS: { x: number; y: number; words: string; size: number; color: string; up?: boolean; frame?: boolean }[] = [
  { x: 0.88, y: 0.33, words: "بغداد", size: 88, color: PINK, frame: true },
  { x: 0.7, y: 0.6, words: "شاي", size: 50, color: YELLOW, frame: true },
  { x: 0.96, y: 0.72, words: "24H", size: 36, color: CYAN },
  { x: -0.92, y: 0.36, words: "OPEN", size: 52, color: CYAN, up: true, frame: true },
  { x: -0.68, y: 0.52, words: "سينما", size: 56, color: PINK },
  { x: -0.86, y: 0.77, words: "فندق", size: 44, color: MINT, frame: true },
];

export function cyberpunk(stage: Stage): Painter {
  const { w, h, small } = stage;
  const door = stage.place === "door";
  const full = stage.place !== "site";
  // How dark it goes under words: a page has text over the street, the map only its circles.
  const hush = stage.place === "map" ? 1 : 0.4;
  const unit = between(h / 945, 0.62, 1.25);
  let middle: Box | null = null;
  let pane: Pane | null = null;
  /** Where the signs hang now: the middle of each and half its size, in pixels. */
  let hung: Box[] = [];
  /** The sign under the hand, or the last one that was. */
  let sign: Box = { x: 0, y: 0, w: 0, h: 0 };
  let shine = 0, broken = 0, rain = 1;
  /** A press: bits of neon fly out of it, and a ring goes round it. */
  const bits = sparks((g, p, left) => {
    g.fillStyle = p.color;
    g.fillRect(p.x, p.y, p.r * 2.4 * left, p.r * 0.9);
  }, { fall: 60, life: 0.9 });
  const rings: (Point & { age: number })[] = [];
  /** The water of the street, from its far edge to the foot of the screen; and the drops of a splash on their way back to it. */
  let water = makeWater(w, h * 0.1);
  const drops: (Point & { vx: number; vy: number; foot: number })[] = [];
  let shore = h, wetHand: Point | null = null, dripped = 0;
  const pool = () => {
    shore = h * street();
    water = makeWater(w, h - shore);
    drops.length = 0;
    pane?.picture("uWater", { w: water.cols, h: water.rows, parts: 2, data: water.slopes });
  };
  const inWater = (at: Point) => ({ x: at.x, y: at.y - shore });
  const under = (at: Point | null) => (at ? hung.find((b) => Math.abs(at.x - b.x) < b.w && Math.abs(at.y - b.y) < b.h) : undefined);
  /** Where the street begins, as a share of the screen's height. */
  const street = () => (door ? (small ? 0.86 : between(((middle ? middle.y + middle.h : h * 0.78) + 22 * unit) / h, 0.76, 0.93)) : stage.place === "map" ? 0.87 : 0.9);

  const write = (high: number) => {
    const c = Object.assign(document.createElement("canvas"), { width: w, height: Math.round(high) });
    const g = c.getContext("2d");
    hung = [];
    // None on a phone, and none behind the names of the dashboard's menu.
    if (!g || small || (!door && stage.find(".nb-menu").length)) return c;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    // The room beside the words: on a narrow screen fewer signs fit.
    const free = door ? (middle?.x ?? w * 0.27) : w * 0.2;
    for (const s of SIGNS) {
      const size = s.size * unit * between(free / 480, 0.55, 1);
      const x = w / 2 + (s.x > 0 ? 1 : -1) * (w / 2 - free * (1 - (Math.abs(s.x) - 0.6) / 0.4) * 0.72 - free * 0.16);
      const y = high * s.y;
      g.save();
      g.translate(x, y);
      g.font = `700 ${size}px "Readex Pro Variable", "Readex Pro", sans-serif`;
      const letters = s.up ? [...s.words] : [s.words];
      const wide = Math.max(...letters.map((l) => g.measureText(l).width));
      const tall = letters.length * size * 1.02;
      hung.push({ x, y, w: wide / 2 + size * 0.34, h: tall / 2 + size * 0.22 });
      if (s.frame) {
        g.fillStyle = "rgb(6 5 14 / 0.94)";
        g.fillRect(-wide / 2 - size * 0.34, -tall / 2 - size * 0.22, wide + size * 0.68, tall + size * 0.44);
      }
      const tube = (draw: () => void) => {
        g.shadowColor = s.color;
        for (const [blur, alpha] of [[60, 0.55], [22, 0.7], [6, 1]] as const) {
          g.shadowBlur = blur * unit;
          g.globalAlpha = alpha;
          draw();
        }
        g.shadowBlur = 0;
        g.globalAlpha = 1;
      };
      g.strokeStyle = g.fillStyle = s.color;
      if (s.frame) {
        g.lineWidth = 3 * unit;
        tube(() => g.strokeRect(-wide / 2 - size * 0.34, -tall / 2 - size * 0.22, wide + size * 0.68, tall + size * 0.44));
      }
      letters.forEach((l, i) => {
        const ly = (i - (letters.length - 1) / 2) * size * 1.02;
        tube(() => g.fillText(l, 0, ly));
        // The hot middle of the tube.
        g.fillStyle = `color-mix(in srgb, #ffffff 55%, ${s.color})`;
        g.fillText(l, 0, ly);
        g.fillStyle = s.color;
      });
      g.restore();
    }
    return c;
  };
  const hang = () => pane?.picture("uSigns", write(h * street()));

  return {
    back(g) {
      pane = stage.pane(SHADER);
      if (pane) {
        pane.picture("uGrain", grain(), true);
        hang();
        pool();
        // The signs are written in the page's font: once more when it is here.
        void document.fonts?.ready.then(hang);
        return;
      }
      // Without a graphics card: the towers against the lit haze, standing still.
      const y0 = h * street();
      const sky = g.createLinearGradient(0, 0, 0, y0);
      sky.addColorStop(0, "#07060f");
      sky.addColorStop(0.6, "#160b2c");
      sky.addColorStop(1, "#4a1248");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, y0);
      for (let row = 0; row < 3; row++)
        for (let i = 0, x = -20; x < w; i++) {
          const wide = (50 + rnd(i, row) * 60) * unit * (1 + row * 0.3);
          const open = ease(Math.abs(x + wide / 2 - w / 2) / (w / 2), 0.1, 0.95);
          const tall = h * (0.1 + rnd(i, row + 5) * 0.3) * (0.4 + open);
          g.fillStyle = ["#2a1240", "#160c29", "#0a0816"][row];
          g.fillRect(x, y0 - tall, wide, tall);
          for (let k = 0; k < (tall * wide) / 900; k++) {
            g.fillStyle = [CYAN, PINK, YELLOW][Math.floor(rnd(k, i) * 3)];
            g.globalAlpha = 0.2 + rnd(k, i + 7) * 0.4;
            g.fillRect(x + 6 + Math.floor((rnd(k, i + 1) * (wide - 12)) / 8) * 8, y0 - tall + 8 + Math.floor((rnd(k, i + 2) * (tall - 10)) / 10) * 10, 4, 5);
          }
          g.globalAlpha = 1;
          x += wide * 1.06;
        }
      const street_ = g.createLinearGradient(0, y0, 0, h);
      street_.addColorStop(0, "#2a0f33");
      street_.addColorStop(1, "#07060f");
      g.fillStyle = street_;
      g.fillRect(0, y0, w, h - y0);
      g.drawImage(write(y0), 0, 0);
    },
    measure() {
      if (!door) return;
      const was = middle;
      middle = stage.find('[data-dry="middle"]')[0] ?? null;
      if (was && middle && !small && (Math.abs(was.y - middle.y) > 1 || Math.abs(was.h - middle.h) > 1)) hang();
      // The street on the door begins under the words, so it moves with them.
      if (pane && Math.abs(shore - h * street()) > 1) pool();
    },
    front(g, t, dt) {
      bits.front(g, dt, h, 1);
      for (let i = rings.length - 1; i >= 0; i--) {
        const o = rings[i], u = (o.age += dt) / 0.6;
        if (u >= 1) {
          rings.splice(i, 1);
          continue;
        }
        // Six sides, like the circles of this world.
        g.globalAlpha = 1 - u;
        g.strokeStyle = CYAN;
        g.lineWidth = 2;
        g.beginPath();
        for (let k = 0; k <= 6; k++) g.lineTo(o.x + Math.cos((k / 6) * TURN) * 90 * unit * ease(u, 0, 1), o.y + Math.sin((k / 6) * TURN) * 90 * unit * ease(u, 0, 1));
        g.stroke();
        g.globalAlpha = 1;
      }
      if (pane) {
        // Now and then a heavy drop from a roof.
        if (t > dripped) {
          dripped = t + 0.35 + rnd(Math.floor(t * 10), 81) * 0.9;
          water.push({ x: rnd(Math.floor(t * 10), 82) * w, y: rnd(Math.floor(t * 10), 83) * (h - shore) }, 9, 0.35);
        }
        g.strokeStyle = "#cfefff";
        g.lineCap = "round";
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.vy += 1150 * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          if (d.vy > 0 && d.y >= d.foot) {
            // It falls back, and makes a small ring of its own.
            water.push(inWater({ x: d.x, y: d.foot }), 8, 0.3);
            drops.splice(i, 1);
            continue;
          }
          g.globalAlpha = 0.85;
          g.lineWidth = 1.8;
          g.beginPath();
          g.moveTo(d.x, d.y);
          g.lineTo(d.x - d.vx * 0.022, d.y - d.vy * 0.022);
          g.stroke();
        }
        g.globalAlpha = 1;
        water.step(dt);
        pane.picture("uWater", { w: water.cols, h: water.rows, parts: 2, data: water.slopes });
      }
      const now = under(stage.hand());
      if (now) sign = now;
      shine += ((now ? 1 : 0) - shine) * Math.min(1, dt * 7);
      broken = Math.max(0, broken - dt * 2.6);
      const m = door && middle ? middle : null;
      // Behind the pages the darkest part is the middle of the screen.
      const words = m ? [m.x + (small ? 0 : 30), m.y, m.x + m.w - (small ? 0 : 30), m.y + m.h - 10] : [w * 0.22, h * 0.12, w * 0.78, h * 0.86];
      pane?.draw({ uTime: t % 900, uFloor: street(), uSign: [(sign.x - w / 2) / h, street() - sign.y / h, sign.w / h, sign.h / h], uShine: shine, uCome: ease(t, 0, 1), uBreak: broken, uHush: hush, uPlace: door ? 1 : full ? 0.8 : 0.6, uRain: full ? rain : rain * 0.7, uWords: words });
    },
    stir(at, vx, vy) {
      const was = wetHand;
      wetHand = at.y > shore ? at : null;
      if (!wetHand) return;
      // The faster the hand, the deeper its furrow.
      water.draw(inWater(was ?? at), inWater(at), 15 * unit, between(Math.hypot(vx, vy * 2) / 2200, 0.08, 0.5));
    },
    press(at) {
      if (at && pane && at.y > shore) {
        water.push(inWater(at), 36 * unit, 2.6);
        for (let i = 0; i < 16; i++) {
          const a = rnd(i, at.x) - 0.5;
          drops.push({ x: at.x + a * 22 * unit, y: at.y, vx: a * 330 * unit, vy: -(170 + rnd(i, at.y) * 260) * unit * (1 - Math.abs(a) * 0.7), foot: at.y + (rnd(i, 84) - 0.4) * 22 * unit });
        }
        wetHand = at;
        return;
      }
      if (at) {
        bits.burst(at, 18, 260, (i) => [CYAN, PINK, YELLOW][i % 3]);
        rings.push({ ...at, age: 0 });
      }
      const now = under(at);
      if (!now) return;
      sign = now;
      broken = 1;
    },
    less() {
      rain = 0.5;
    },
  };
}
