// The Baghdad theme (30 December 2026): the city as it is now, from a roof on the east bank of the Tigris. What does not
// change (the shapes, the colours, where the sun reaches at each hour) is in pictures made once by scripts/scenes; here
// they are lit anew for every picture: by the sun or the moon where they stand over Baghdad at this moment
// (shared/weather/sun.ts), through its air (./baghdad-air.ts), under its clouds, rain, dust or fog (shared/weather). The
// river mirrors all of it. What lives in it is made here: boats with their wake, palm leaves whose shadows play on the
// old house, somebody behind its coloured windows, a lantern that swings, cars, smoke, pigeons over the roofs. A press on
// the water makes rings, on the sky it sends up the birds.
import { ask, now as skyNow, type Weather } from "@/shared/weather/weather";
import { moonAt, sunAt, type Stand } from "@/shared/weather/sun";
import { airFor, LOW, SIDE, UP, type Rgb } from "./baghdad-air";
import { grain, type Pane } from "./pane";
import { between, ease, rnd, type Box, type Painter, type Point, type Stage } from "./stage";

type V3 = readonly [number, number, number];
/** Where the eye stood, as in scripts/scenes/scenes.mjs: x north-east, y up, z north-west; in metres. */
const VIEWS = {
  wide: { eye: [0, 16, 0], aim: [0, 17.7, 10], zoom: 2, w: 1920, h: 1080 },
  tall: { eye: [3.4, 16, 0], aim: [3.7, 18, 10], zoom: 1.7, w: 900, h: 1600 },
} as const;
/** The way we look, from the north through the east: the city's directions are counted from it. */
const TURNED = 45;
/** Where the sun stood in the pictures of its shadows, as in scripts/scenes/baghdad.glsl. */
const SUNS: readonly V3[] = [
  [0.44, 0.038, -0.897], [0.336, 0.179, -0.924], [0.18, 0.345, -0.921], [-0.015, 0.496, -0.868], [-0.219, 0.605, -0.765], [-0.418, 0.663, -0.621],
  [-0.599, 0.667, -0.444], [-0.749, 0.615, -0.247], [-0.857, 0.513, -0.043], [-0.918, 0.366, 0.153], [-0.928, 0.204, 0.313], [-0.908, 0.075, 0.413],
];
type Shape = keyof typeof VIEWS;
const PARTS = ["colors", "shape", "place", "shade", "sun1", "sun2", "sun3", "sun4"] as const;
type Part = (typeof PARTS)[number];

const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const toward = ({ way, high }: Stand): V3 => {
  const a = ((way - TURNED) * Math.PI) / 180, h = (high * Math.PI) / 180;
  return [Math.cos(a) * Math.cos(h), Math.sin(h), -Math.sin(a) * Math.cos(h)];
};

type Loaded = Record<Part, HTMLCanvasElement>;
const pictures = new Map<Shape, Promise<Loaded>>();
/** The pictures of one shape, fetched once. */
function load(shape: Shape) {
  const known = pictures.get(shape);
  if (known) return known;
  const all = Promise.all(
    PARTS.map(async (part) => {
      const image = new Image();
      image.src = `/scenes/baghdad-${shape}-${part}.webp`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.naturalWidth, height: image.naturalHeight });
      canvas.getContext("2d")?.drawImage(image, 0, 0);
      return [part, canvas] as const;
    }),
  ).then((list) => Object.fromEntries(list) as Record<Part, HTMLCanvasElement>);
  pictures.set(shape, all);
  // Offline for a moment: the next page asks again.
  all.catch(() => pictures.delete(shape));
  return all;
}

// How it is written decides how long a computer needs to make it ready: `look` reads a picture without asking its
// neighbours, and NONE is a zero that the compiler doesn't know, so that a loop stays a loop instead of being written out.
const SHADER = `
#define look(from, where) textureLod(from, where, 0.0)
#define NONE min(0, int(uTime))
#define ramp(a, b, x) smooth_(((x) - (a)) / ((b) - (a)))
uniform sampler2D uColors, uShape, uPlace, uShade, uSun1, uSun2, uSun3, uSun4, uGrain, uWarm, uCold;
uniform vec4 uFit, uWords, uPalms;
uniform vec3 uRight, uUp, uAhead, uSun, uMoon, uSunLight, uMoonLight, uOver, uSide, uEye, uHours[4], uBoats[3], uRings[6];
uniform vec2 uDrift;
uniform float uZoom, uHush, uPlaceDim, uExpose, uClouds, uRain, uFog, uDust, uWind, uNight, uLamps, uAwake, uMoonLit, uMoonSide, uFlash, uGust, uEasy;
const float SHORE = 268.0;
const float PI = 3.14159265;
/** \`ramp\` is the language's smoothstep, which only promises to work upwards; this one also goes down. */
float smooth_(float k) { k = clamp(k, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
float grain3(vec2 p) { vec3 a = look(uGrain, p).rgb; return a.b * 0.55 + a.g * 0.3 + a.r * 0.15; }
/** The table of the air (baghdad-air.ts), for a direction. */
vec3 air(vec3 d) {
  float side = atan(d.x, d.z) * 57.29578, up = asin(clamp(d.y, -1.0, 1.0)) * 57.29578;
  vec2 q = vec2(side / ${SIDE}.0 * 0.5 + 0.5, pow(clamp((up - (${LOW}.0)) / ${UP - LOW}.0, 0.0, 1.0), 0.625));
  q = (q * 39.0 + 0.5) / 40.0;
  return max(vec3(look(uWarm, q).rg, look(uCold, q).r), 0.0);
}
/** The clouds over a place on their own plane (in kilometres): how thick, 0 to 1. */
float cloud(vec2 p) {
  p += uDrift;
  float big = grain3(p * 0.031 + 0.13), mid = grain3(p * 0.11 + big * 0.10), small = grain3(p * 0.43 - uTime * 0.0006);
  float v = big * 0.56 + mid * 0.31 + small * 0.13;
  float open_ = mix(0.74, 0.22, uClouds);
  // Over eight tenths there are no holes left, only thicker and thinner places.
  return max(ramp(open_, open_ + mix(0.17, 0.30, uClouds), v), ramp(0.80, 0.97, uClouds) * (0.52 + 0.75 * v));
}
float haze(float m, float g) { return (1.0 - g * g) / (4.0 * PI * pow(max(0.02, 1.0 + g * g - 2.0 * g * m), 1.5)); }
/** The light that the dust and the fog in the air send back. */
vec3 milk(vec3 d) {
  float m = dot(d, uSun);
  vec3 lit = uSunLight * (haze(m, 0.62) * 1.5 + 0.05) + (uOver + uSide) * 0.21 + uMoonLight * 0.09;
  return mix(lit * vec3(0.96, 0.98, 1.0), lit * vec3(1.06, 0.70, 0.38), uDust / max(0.001, uDust + uFog)) + vec3(0.085, 0.050, 0.024) * uLamps * 0.30;
}
vec3 stars(vec3 d) {
  vec2 p = vec2(atan(d.x, d.z), d.y) * 150.0, i = floor(p), f = fract(p) - 0.5;
  float h = hash(i), twinkle = 0.72 + 0.28 * sin(uTime * (1.2 + h * 3.0) + h * 40.0);
  vec2 off = (vec2(hash(i + 3.1), hash(i + 7.7)) - 0.5) * 0.7;
  return mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.86, 0.70), hash(i + 1.7)) * step(0.982, h) * ramp(0.17, 0.0, length(f - off)) * twinkle * (h - 0.98) * 16.0;
}
/** The sky in a direction. \`calm\`: as the river sees it, without stars and without the disc of the sun. */
vec3 sky(vec3 d, bool calm) {
  d.y = max(d.y, 0.0005);
  vec3 c = air(d) + vec3(0.0016, 0.0025, 0.0052) * uNight;
  c += vec3(0.0105, 0.0062, 0.0030) * uLamps * (exp(-d.y * 9.0) + 0.22 * exp(-d.y * 2.4));
  float toMoon = dot(d, uMoon), toSun = dot(d, uSun);
  if (!calm) {
    c += stars(d) * uNight * 0.05 * ramp(0.02, 0.35, d.y);
    // The sun is half a degree wide. Its light runs over in the eye.
    c += uSunLight * (ramp(0.999955, 0.999972, toSun) * 26.0);
    // The moon, with its dark seas and the part of it that is lit.
    vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), uMoon)), my = cross(uMoon, mx);
    vec2 q = vec2(dot(d, mx), dot(d, my)) / 0.0105;
    float r = length(q);
    if (r < 1.1 && toMoon > 0.0) {
      vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r * r)));
      float phase = acos(clamp(1.0 - 2.0 * uMoonLit, -1.0, 1.0));
      float lit = ramp(-0.05, 0.12, dot(n, vec3(sin(phase) * uMoonSide, 0.0, -cos(phase))));
      float seas = ramp(0.40, 0.66, grain3(q * 0.045 + 0.31));
      c = mix(c, vec3(1.0, 0.94, 0.82) * mix(0.62, 1.0, seas) * (lit * 0.55 + 0.006) * mix(0.30, 1.0, uNight), ramp(1.02, 0.94, r));
    }
  }
  c += uMoonLight * (0.055 * pow(max(toMoon, 0.0), 900.0) + 0.018 * pow(max(toMoon, 0.0), 60.0));
  c += uSunLight * (0.10 * pow(max(toSun, 0.0), 1400.0) + 0.010 * pow(max(toSun, 0.0), 90.0));
  // The clouds: a layer over the plain, lit by the sun from its own side, and by the town from below.
  if (uClouds > 0.02) {
    vec2 p = d.xz / (d.y + 0.035) * 1.15;
    float thick = cloud(p);
    if (thick > 0.004) {
      vec3 l = uSunLight.r > 0.02 ? uSun : uMoon;
      vec2 to = l.xz / max(0.22, abs(l.y)) * 0.17;
      float shut = 0.0;
      for (int k = NONE; k < 2; k++) {
        if (k == 1 && uEasy > 0.5) continue;
        shut += cloud(p + to * (k == 0 ? 1.0 + 0.5 * uEasy : 2.3)) * (k == 0 ? 0.62 + 0.38 * uEasy : 0.38);
      }
      float edge_ = exp(-thick * 2.6), pass = exp(-shut * mix(1.9, 3.4, uClouds));
      vec3 lit = uSunLight * (0.085 + 0.30 * haze(toSun, 0.72) * edge_) * pass * 1.35 + uMoonLight * (0.05 + 0.20 * haze(toMoon, 0.7) * edge_) * pass;
      vec3 body = lit + (uOver * 0.30 + uSide * 0.10) * mix(1.0, 0.52, thick * uClouds) + vec3(0.070, 0.044, 0.022) * uLamps * 0.10 * (1.0 - d.y);
      body += vec3(0.75, 0.80, 1.0) * uFlash * (0.4 + thick) * ramp(1.1, 0.0, length(vec2(atan(d.x, d.z) - uGust, d.y - 0.2)));
      c = mix(c, body, thick * (0.93 - 0.35 * exp(-d.y * 9.0) * (1.0 - uClouds)) );
    }
  }
  // What hangs in the air is thickest near the ground.
  float thick = (uDust * 1.25 + uFog * 1.0) * (0.55 + 0.35 / (d.y + 0.13)) * 0.62;
  return mix(milk(d), c, exp(-thick));
}
/** Which way a point of the pictures looks from the eye, and where on them a direction is. */
vec3 way(vec2 uv) { vec2 q = vec2((uv.x - 0.5) * 2.0 * uFit.z / uFit.w, 1.0 - uv.y * 2.0); return normalize(uRight * q.x + uUp * q.y + uAhead * uZoom); }
vec2 onto(vec3 d) { vec3 q = vec3(dot(d, uRight), dot(d, uUp), dot(d, uAhead)); q.xy *= uZoom / max(q.z, 0.01); return vec2(q.x * uFit.w / uFit.z * 0.5 + 0.5, 0.5 - q.y * 0.5); }

/** How much of the sun the clouds let through to a place. */
float through(vec3 p) { return uClouds > 0.02 ? 1.0 - 0.90 * cloud((p.xz + uSun.xz / max(0.15, uSun.y) * 900.0) * 0.00115) : 1.0; }
float line(vec3 p, vec3 a, vec3 b) { vec3 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
/** The shadow of a palm's crown, its leaves moving in the wind. \`soft\`: how far the shadow has run out. */
float fronds(vec2 q, float soft, float seed) {
  float got = ramp(0.17 + soft, 0.17 - soft, abs(q.x + 0.05 * q.y)) * step(q.y, 0.0);
  q.y += 0.055 * dot(q, q);
  for (int i = NONE; i < 11; i++) {
    float fi = float(i) + seed, a = fi * 0.5712 + 0.4 * sin(fi * 5.1) + (0.022 + uWind * 0.007) * (sin(uTime * (0.8 + 0.11 * fract(fi * 0.37)) + fi * 2.1) + 0.5 * sin(uTime * 2.3 + fi));
    vec2 to = vec2(cos(a), sin(a));
    float along = dot(q, to), off = abs(dot(q, vec2(-to.y, to.x))), k = along / 3.9;
    if (k < 0.0 || k > 1.0 || off > 0.8) continue;
    float wide = 0.62 * pow(max(0.0, sin(PI * (k * 0.93 + 0.05))), 0.6), leaf = ramp(wide + soft, wide - soft, off);
    leaf *= mix(ramp(0.34 + soft * 3.0, 0.34 - soft * 3.0, abs(fract((along - off * 1.3) * 4.2 + fi * 0.37) - 0.5)), 0.66, clamp(soft * 5.0 - 0.2, 0.0, 1.0));
    got = max(got, max(leaf, ramp(0.03 + soft, 0.03 - soft, off)));
  }
  return got;
}
/** The exact place on the old house beside us: its walls are where they are. */
vec3 beside(vec3 d, float far, vec3 n) {
  float a, b;
  if (abs(n.x) > abs(n.z)) { a = (7.85 - uEye.x) / max(d.x, 0.01); b = (9.8 - uEye.x) / max(d.x, 0.01); }
  else { a = 10.7 / max(d.z, 0.01); b = 9.0 / max(d.z, 0.01); }
  return uEye + d * (abs(a - far) < abs(b - far) ? a : b);
}
/** The lantern under its eaves. */
vec3 lantern() { return vec3(7.45 + 0.05 * sin(uTime * 1.55) * (0.5 + uWind * 0.12), 16.92, 10.35 + 0.03 * sin(uTime * 1.13 + 1.0)); }
/** What shines on the other bank: the lamps of its road, the cars that go by under them, two fires where fish is grilled. */
vec3 bank(vec3 d) {
  vec3 got = vec3(0.0);
  float k = (SHORE + 4.0) / max(d.z, 0.01), x = uEye.x + d.x * k, y = uEye.y + d.y * k, one = 1.0 / (uFit.w * 0.5 * uZoom) * k;
  if (y < 3.0 || y > 24.0) return got;
  if (uLamps > 0.01) {
    float dx = x - 22.0 * floor(x / 22.0 + 0.5), r = dx * dx + (y - 11.3) * (y - 11.3);
    got += vec3(1.0, 0.66, 0.32) * (exp(-r / (0.10 + one * one)) * 2.6 + 0.085 / (0.5 + r)) * uLamps;
    for (int i = 0; i < 2; i++) {
      float at_ = i == 0 ? -46.0 : 21.0, f = 0.75 + 0.25 * sin(uTime * 9.0 + float(i) * 3.0) * sin(uTime * 5.3), q = (x - at_) * (x - at_) + (y - 5.4) * (y - 5.4);
      got += vec3(1.0, 0.36, 0.09) * (exp(-q * 1.6) * 1.5 + 0.10 / (0.8 + q)) * f * uLamps;
    }
  }
  for (int lane = NONE; lane < 2; lane++) {
    float way_ = lane == 0 ? 1.0 : -1.0, k2 = (SHORE + 17.0 + float(lane) * 3.4) / max(d.z, 0.01), u = (uEye.x + d.x * k2) * way_ - uTime * (lane == 0 ? 11.5 : 9.0), v = uEye.y + d.y * k2 - 4.9 - float(lane) * 0.12;
    float id = floor(u / 31.0), h = hash(vec2(id, float(lane) * 7.0 + 1.0));
    if (h < 0.42) continue;
    float q = u - (id + 0.5) * 31.0 - (h - 0.7) * 22.0;
    // The body of the car by day; at night its lamps, white before it and red behind.
    float body = ramp(0.25, -0.05, max(abs(q) - 2.1, abs(v - 0.45) - 0.42)) + ramp(0.25, -0.05, max(abs(q + 0.2) - 1.15, abs(v - 1.1) - 0.32));
    vec3 paint = h > 0.86 ? vec3(0.85, 0.50, 0.08) : h > 0.7 ? vec3(0.75) : h > 0.56 ? vec3(0.10, 0.12, 0.15) : vec3(0.45, 0.08, 0.06);
    got += paint * min(1.0, body) * (uOver * 0.30 + uSunLight * 0.10 * max(0.2, uSun.y));
    got += (vec3(1.0, 0.93, 0.78) * exp(-((q - 2.2) * (q - 2.2) + (v - 0.5) * (v - 0.5)) * 1.8) * 1.7 + vec3(1.0, 0.05, 0.02) * exp(-((q + 2.2) * (q + 2.2) + (v - 0.6) * (v - 0.6)) * 2.4) * 0.9) * uLamps;
  }
  return got;
}
/** The smoke of the two fires: it leans with the wind and thins out. */
vec4 smoke(vec3 d) {
  float k = (SHORE + 7.0) / max(d.z, 0.01), x = uEye.x + d.x * k, y = uEye.y + d.y * k - 5.5, all = 0.0;
  if (y < 0.0 || y > 62.0) return vec4(0.0);
  for (int i = 0; i < 2; i++) {
    float at_ = i == 0 ? -46.0 : 21.0, lean = (0.12 + uWind * 0.055) * y * (1.0 + y * 0.010), wide = 0.9 + y * 0.17, u = x - at_ - lean - sin(y * 0.14 - uTime * 0.5 + at_) * y * 0.045;
    float puff = grain3(vec2(u * 0.013 + at_, y * 0.011 - uTime * 0.020)) * 0.65 + grain3(vec2(u * 0.05, y * 0.042 - uTime * 0.05 + at_)) * 0.35;
    all += exp(-u * u / (wide * wide)) * ramp(0.34, 0.72, puff) * ramp(62.0, 12.0, y) * ramp(0.0, 1.5, y) * 1.9 / (1.0 + y * 0.045);
  }
  return vec4((uOver + uSide) * 0.20 + uSunLight * (0.055 + 0.12 * haze(dot(d, uSun), 0.6)) + vec3(0.05, 0.026, 0.011) * uLamps, min(0.62, all));
}

/* ── The boats ── x, z, and which way each goes; 1: with an awning and an engine, 2: a narrow one that is pushed with a pole. */
float gBoat;
vec3 q_hull(vec3 p) { return p.y < 0.12 ? vec3(0.28, 0.06, 0.05) : vec3(0.62, 0.62, 0.58) * (0.85 + 0.15 * sin(p.y * 40.0)); }
vec2 boat(vec3 q, float kind) {
  bool slim = kind > 1.5;
  float L = slim ? 4.3 : 5.2, f = clamp(q.x / L, -1.0, 1.0), f2 = f * f, rim = (slim ? 0.40 : 0.62) + (f > 0.0 ? 0.80 : 0.34) * f2 * f2;
  float wide = (slim ? 0.60 : 1.08) * (1.0 - pow(abs(f), f > 0.0 ? 2.2 : 3.6)) * mix(0.55, 1.0, clamp((q.y + 0.35) / (rim + 0.35), 0.0, 1.0)), side = abs(q.z) - wide;
  float d = max(max(side, q.y - rim), max(-q.y - 0.45, abs(q.x) - L));
  d = max(d, -max(side + 0.09, 0.10 - q.y));
  vec2 got = vec2(d * 0.72, q.y > rim - 0.17 && side > -0.06 ? 2.0 : 1.0);
  // Who steers it.
  float beat = sin(uTime * 0.8 + gBoat * 2.0), mx = slim ? -2.7 : -3.7;
  vec3 m = q - vec3(mx + (slim ? 0.10 * beat : 0.0), 0.0, 0.0);
  float body = length(vec3(m.x - 0.10 * m.y * (slim ? beat * 0.5 : 0.0), m.y - clamp(m.y, 0.35, 1.28), m.z)) - mix(0.23, 0.17, clamp(m.y - 0.3, 0.0, 1.0)), head = length(m - vec3(0.03 + (slim ? 0.08 * beat : 0.0), 1.62, 0.0)) - 0.135;
  if (body < got.x) got = vec2(body, 3.0);
  if (head < got.x) got = vec2(head, 4.0);
  if (slim) {
    float pole = line(q, vec3(mx + 0.55 + 0.3 * beat, 2.7, 0.42), vec3(mx - 0.55 - 0.7 * beat, -0.5, 0.75)) - 0.032, arm = line(q, vec3(mx + 0.05, 1.32, 0.16), vec3(mx + 0.24 + 0.06 * beat, 1.42, 0.50)) - 0.06, net = length((q - vec3(1.0, 0.36, 0.0)) * vec3(0.7, 1.6, 1.3)) - 0.55;
    if (pole < got.x) got = vec2(pole, 6.0);
    if (arm < got.x) got = vec2(arm, 3.0);
    if (net < got.x) got = vec2(net * 0.7, 7.0);
  } else {
    vec3 a = q - vec3(-0.5, 0.0, 0.0);
    float roof = max(max(abs(a.y - 2.05 + 0.20 * a.z * a.z + 0.02 * sin(a.x * 5.0 + uTime * 3.0)) - 0.03, abs(a.x) - 2.5), abs(a.z) - 1.08) * 0.85, post = max(length(vec2(abs(a.x) - 2.3, abs(a.z) - 0.86)) - 0.035, abs(a.y - 1.15) - 0.85), seat = max(max(abs(abs(a.x) - 0.9) - 0.18, abs(a.y - 0.42) - 0.05), abs(a.z) - 0.85);
    vec3 r = vec3(abs(a.x - 0.2) - 0.9, a.y, a.z);
    float sit = min(length(vec3(r.x, r.y - clamp(r.y, 0.5, 0.95), r.z)) - 0.19, length(r - vec3(0.0, 1.25, 0.0)) - 0.125);
    if (roof < got.x) got = vec2(roof, 5.0);
    if (post < got.x) got = vec2(post, 6.0);
    if (seat < got.x) got = vec2(seat, 6.0);
    if (sit < got.x) got = vec2(sit, 8.0);
  }
  return got;
}
/** What a ray meets of them: its colour, how much of the point it fills, and the light of their lamps. */
vec4 boats(vec3 o, vec3 d, float far, int steps, out vec3 glow) {
  vec4 got = vec4(0.0);
  glow = vec3(0.0);
  float first = far;
  for (int i = NONE; i < 3; i++) {
    vec3 b = uBoats[i];
    if (abs(b.z) < 0.5) continue;
    float s = sign(b.z), kind = abs(b.z);
    gBoat = float(i);
    vec3 at_ = vec3(b.x, 0.05 * sin(uTime * 1.2 + gBoat * 2.0), b.y), ro = (o - at_) * vec3(s, 1.0, 1.0), rd = d * vec3(s, 1.0, 1.0), l = uSun * vec3(s, 1.0, 1.0);
    // It rolls a little.
    float roll = 0.045 * sin(uTime * 0.9 + gBoat * 1.7);
    ro.y += ro.z * roll;
    rd.y += rd.z * roll;
    // Its lamp, that is seen before it.
    vec3 lamp = vec3(kind > 1.5 ? 3.4 : -0.5, kind > 1.5 ? 1.35 : 1.78, 0.0), tl = lamp - ro;
    // (Rolled, the ray is a little longer or shorter than one.)
    float near_ = dot(tl, rd) / dot(rd, rd);
    if (uLamps > 0.01 && near_ > 0.0 && near_ < far) { vec3 by = tl - rd * near_; float r = dot(by, by); glow += vec3(1.0, 0.66, 0.30) * (exp(-r / 0.022) * 1.1 + 0.016 / (0.07 + r) * ramp(9.0, 0.0, r)) * uLamps; }
    vec3 a = (vec3(-5.4, -0.6, -1.4) - ro) / rd, c = (vec3(5.4, 2.9, 1.4) - ro) / rd, lo = min(a, c), hi = max(a, c);
    float t = max(0.0, max(lo.x, max(lo.y, lo.z))), end_ = min(hi.x, min(hi.y, hi.z));
    if (end_ <= t || t > first) continue;
    float least = 1e3, tn = t, what = 1.0, one = 0.0, fills = 0.0, open_ = 1.0, u = 0.10, e = 0.0;
    vec3 p = ro, n = vec3(0.0);
    // First the way to it. Then four looks round the place say which way it faces, the next nine whether the sun gets there.
    int seen = -1;
    for (int k = NONE; k < steps + 13; k++) {
      vec3 to = seen < 4 ? vec3(seen == 0 || seen == 3 ? 1.0 : -1.0, seen > 1 ? 1.0 : -1.0, seen == 1 || seen == 3 ? 1.0 : -1.0) : vec3(0.0);
      vec2 h = boat(seen < 0 ? ro + rd * t : seen < 4 ? p + to * e : p + n * 0.05 + l * u, kind);
      if (seen < 0) {
        if (h.x < least) { least = h.x; tn = t; what = h.y; }
        t += max(h.x, 0.012);
        if (h.x >= 0.004 && t <= end_ && k < steps - 1) continue;
        one = tn / (uFit.w * 0.5 * uZoom);
        fills = ramp(one * 1.1, 0.0, least);
        if (fills < 0.02) break;
        p = ro + rd * tn;
        e = 0.012 + one * 0.4;
      } else if (seen < 4) {
        n += to * h.x;
        if (seen == 3) n = normalize(n);
      } else {
        open_ = min(open_, ramp(-0.02, 0.05, h.x));
        u += clamp(h.x, 0.10, 0.6);
      }
      if (++seen > 12) break;
    }
    if (fills < 0.02) continue;
    vec3 c_ = what < 1.5 ? (kind > 1.5 ? vec3(0.10, 0.065, 0.040) : q_hull(p)) : what < 2.5 ? (kind > 1.5 ? vec3(0.30, 0.17, 0.08) : vec3(0.04, 0.30, 0.36)) : what < 3.5 ? (kind > 1.5 ? vec3(0.62, 0.60, 0.55) : vec3(0.12, 0.16, 0.24)) : what < 4.5 ? (p.y > 1.66 ? vec3(0.05, 0.04, 0.035) : vec3(0.36, 0.21, 0.13))
      : what < 5.5 ? mix(vec3(0.68, 0.64, 0.56), vec3(0.50, 0.09, 0.07), step(0.5, fract(p.x * 1.25))) : what < 6.5 ? vec3(0.32, 0.20, 0.11) : what < 7.5 ? vec3(0.20, 0.24, 0.20) : (p.x > -0.3 ? vec3(0.42, 0.10, 0.11) : vec3(0.14, 0.22, 0.34));
    vec3 light = uSunLight * max(dot(n, l), 0.0) * open_ * through(vec3(b.x, 0.0, b.y)) / PI + mix(uSide * 0.8, uOver, n.y * 0.5 + 0.5) * 0.40 + uMoonLight * (max(0.0, n.y) * 0.3 + 0.05);
    vec3 to = lamp - p;
    light += vec3(1.0, 0.62, 0.28) * uLamps * (0.25 + max(0.0, dot(n, normalize(to)))) * 0.34 / (0.35 + dot(to, to));
    got = vec4(c_ * light, fills);
    first = tn;
  }
  return got;
}

/** A thing of the city, lit. \`far\`: how far it is. */
vec3 city(vec2 uv, vec3 d, float far, vec3 shape, bool near_) {
  vec3 color_ = pow(look(uColors, uv).rgb, vec3(2.2)), shade = look(uShade, uv).rgb;
  vec2 f = shape.xy * 2.0 - 1.0;
  vec3 n = vec3(f, -sqrt(max(0.0, 1.0 - dot(f, f)))), p = uEye + d * far;
  // Never more than two of the four are wanted.
  float seen = 0.0;
  if (uHours[0] != vec3(0.0)) seen += dot(look(uSun1, uv).rgb, uHours[0]);
  if (uHours[1] != vec3(0.0)) seen += dot(look(uSun2, uv).rgb, uHours[1]);
  if (uHours[2] != vec3(0.0)) seen += dot(look(uSun3, uv).rgb, uHours[2]);
  if (uHours[3] != vec3(0.0)) seen += dot(look(uSun4, uv).rgb, uHours[3]);
  // The shadows of the clouds go over the town.
  float open_ = through(p);
  float leaf = shape.b;
  float wet = uRain * 0.45;
  bool house = near_ && far < 32.0 && leaf < 0.3 && d.x > 0.0;
  vec3 here_ = p;
  if (house) {
    here_ = beside(d, far, n);
    // A palm stands between the sun and the old house: its leaves play on the wood.
    if (uSunLight.r > 0.02 && seen > 0.02) {
      vec3 sx = normalize(cross(vec3(0.0, 1.0, 0.0), uSun)), sy = cross(uSun, sx), q = here_ - vec3(8.3, 15.4, 14.0);
      vec2 g = vec2(dot(q, sx), dot(q, sy)), go = vec2(uSun.x * 2.2 + 0.4, uSun.y * 1.4);
      float dark = 0.0;
      for (int k = NONE; k < 2; k++) {
        bool one = k == 0;
        dark = max(dark, (one ? 1.0 : 0.8) * fronds((g + go - (one ? vec2(1.5, 1.9) : vec2(-2.6, 0.2))) * (one ? 1.0 : 0.85), one ? 0.035 : 0.10, one ? 0.0 : 4.0));
      }
      seen *= 1.0 - 0.86 * dark;
    }
  }
  vec3 light = uSunLight * (max(dot(n, uSun), 0.0) + leaf * 0.16) * seen * open_ / PI;
  light += (mix(uSide, uOver, n.y * 0.5 + 0.5) + uSunLight * vec3(0.115, 0.092, 0.066) * max(uSun.y, 0.0) * open_ * (1.0 - n.y)) * shade.r * 0.42;
  light += uMoonLight * (max(dot(n, uMoon), 0.0) * 0.30 + 0.05) * open_;
  // The lamps of the streets, warm.
  light += vec3(1.0, 0.56, 0.23) * shade.g * uLamps * 0.62;
  if (house && uLamps > 0.01) {
    vec3 to = lantern() - here_;
    light += vec3(1.0, 0.58, 0.24) * uLamps * (0.95 + 0.05 * sin(uTime * 7.0) * sin(uTime * 3.1)) * (0.10 + max(0.0, dot(n, normalize(to)))) * 0.85 / (0.55 + dot(to, to));
  }
  vec3 c = color_ * (1.0 - wet) * light;
  c += pow(1.0 - clamp(dot(n, -d), 0.0, 1.0), 4.0) * wet * 0.35 * (uSide * 0.12);
  // The windows: each has its own hour to go dark.
  if (shade.b > 0.10 && uLamps > 0.01) {
    float id = shade.b, near = near_ ? step(far, 32.0) : 0.0, on = near > 0.5 ? 1.0 : ramp(0.02, -0.02, fract(id * 7.31) - uAwake * (0.35 + 1.1 * hash(floor(p.xz / 25.0) + 3.0)));
    vec3 tint = mix(vec3(1.0, 0.60, 0.27), vec3(0.72, 0.84, 1.0), step(0.86, fract(id * 13.7)));
    // Somebody walks up and down behind the coloured glass.
    float dark = 0.0;
    if (near > 0.5) {
      float zc = 14.2 + 2.9 * sin(uTime * 0.075 + 1.2 * sin(uTime * 0.051)), dz = here_.z - zc;
      dark = 0.80 * max(ramp(0.06, -0.06, length(vec2(dz, here_.y - 15.62)) - 0.17), ramp(0.07, -0.07, length(vec2(dz, max(0.0, here_.y - 15.02)) * vec2(1.0, 1.15)) - 0.31 - 0.05 * clamp(15.0 - here_.y, 0.0, 1.0))) * ramp(-0.1, 0.4, sin(uTime * 0.043 + 0.9));
    }
    c *= 1.0 - dark * uLamps;
    c += (near > 0.5 ? color_ * vec3(0.95, 0.80, 0.62) * (1.0 - dark) : tint * (0.05 + 0.24 * fract(id * 29.3)) * ramp(0.10, 0.2, id)) * on * uLamps;
  }
  // By day the glass shows the sky, and now and then one pane has the sun in it.
  if (shade.b > 0.10 && uSunLight.r > 0.01) {
    vec3 tilt = normalize(n + (vec3(hash(vec2(shade.b, 1.0)), hash(vec2(shade.b, 2.0)), hash(vec2(shade.b, 3.0))) - 0.5) * (near_ && far < 32.0 ? 0.0 : 0.10)), r = reflect(d, tilt);
    c += air(normalize(vec3(r.x, abs(r.y) + 0.05, r.z))) * 0.16 + uSunLight * pow(max(dot(r, uSun), 0.0), 260.0) * 3.2 * open_ * step(32.0, far);
  }
  if (far > 190.0 && d.y < 0.05) c += bank(d) * (near_ ? 1.0 : 1.9);
  c += vec3(0.6, 0.7, 1.0) * color_ * uFlash * 0.5 * max(0.0, n.y * 0.6 + 0.5);
  // The air between: blue by day, brown in the dust, white in the fog.
  vec3 left = exp(-far * vec3(0.000055, 0.00009, 0.00017)), side = air(normalize(vec3(d.x, 0.03, d.z)));
  c = c * left + side * (1.0 - left) * 0.8;
  float thick = far * (uDust * uDust * 0.0042 + uFog * uFog * 0.0085 * exp(-max(0.0, p.y - 8.0) * 0.028) + uRain * 0.0008 + 0.00006);
  return mix(uDust + uFog > 0.01 ? milk(d) : side, c, exp(-thick));
}
/** How the river leans at a place: waves of all sizes that push each other on, up to what is too fine to see from here (z: how much of that there is). */
vec3 waves(vec2 p, float far) {
  float strong = 0.026 + 0.0105 * uWind, turn_ = 0.0, k = 0.42, much = 1.0, fine = 0.0, one = uSize.y * uZoom * 0.5 / far;
  vec2 s = vec2(0.0), q = p + vec2(0.5, -0.12) * uTime;
  for (int i = NONE; i < 13; i++) {
    vec2 w = vec2(sin(turn_), cos(turn_));
    float x = dot(w, q) * k + uTime * sqrt(9.8 * k) * 0.62, up = exp(sin(x) - 1.0) * cos(x);
    // So many points long it is on the screen, lying flat before us.
    float seen = ramp(1.5, 5.0, 6.2832 / k * one * mix(16.0 / far, 1.0, abs(w.x)));
    q -= w * up * much * 0.30 / k;
    s += w * up * much * seen;
    fine += much * much * (1.0 - seen);
    k *= 1.36;
    much *= 0.87;
    turn_ += 2.39996;
  }
  return vec3(s * strong, sqrt(fine) * strong);
}
/** The river, without what it mirrors. \`r\`: where it sends a ray on, \`much\`: how much of what is there it shows, \`fine_\`: how rough it is where one can't see it. */
vec3 river(vec3 d, float far, out vec3 r, out float much, out float fine_) {
  vec3 p = uEye + d * far;
  vec3 lean3 = waves(p.xz, far);
  vec2 s = lean3.xy;
  // The rings of a press.
  for (int i = 0; i < 6; i++) {
    float age = uRings[i].z;
    if (age <= 0.0) continue;
    vec2 q = p.xz - uRings[i].xy;
    float r = length(q), out_ = r - age * 5.2;
    s += q / max(r, 0.1) * sin(out_ * 2.6) * exp(-out_ * out_ * 0.28) * exp(-age * 0.75) * 0.16;
  }
  // What the boats leave behind them: two arms that open, and rough water between.
  float foam = 0.0, under = 0.0;
  for (int i = NONE; i < 3; i++) {
    vec3 b = uBoats[i];
    if (abs(b.z) < 0.5) continue;
    float way_ = sign(b.z), pace = abs(b.z) > 1.5 ? 0.30 : 1.0;
    vec2 q = p.xz - b.xy;
    q.x *= way_;
    float back = 4.6 - q.x, v = abs(q.y);
    under = max(under, exp(-pow(max(0.0, abs(q.x) - 4.0), 2.0) * 0.8 - v * v * 0.55));
    if (back < 0.0 || back > 90.0 || v > 40.0) continue;
    float arm = v - 0.5 - back * 0.30, fade = pace * exp(-back * 0.030);
    float push = sin(arm * 2.1 + back * 0.12) * exp(-arm * arm * 0.10) * fade * 0.17;
    s += vec2(-0.35 * way_, sign(q.y)) * push;
    float trail = exp(-v * v / (0.7 + back * 0.05)) * ramp(5.0, 11.0, back) * exp(-back * 0.045) * pace;
    s += (vec2(grain3(p.xz * 0.17 - uTime * 0.03), grain3(p.zx * 0.17 + uTime * 0.03)) - 0.5) * trail * 0.55;
    foam += trail * ramp(0.46, 0.78, grain3(p.xz * 0.21)) * 0.55 + exp(-arm * arm * 1.6) * fade * ramp(0.52, 0.80, grain3(p.xz * 0.33 + 0.4)) * 0.20;
  }
  // Drops hit it.
  if (uRain > 0.01 && far < 220.0) {
    vec2 g = p.xz * 0.9, i = floor(g);
    float beat = uTime * 1.6 + hash(i) * 9.0, k = floor(beat), u = fract(beat);
    vec2 f = fract(g) - 0.5 - (vec2(hash(i + k), hash(i + k + 5.0)) - 0.5) * 0.5;
    float r = length(f), ring = ramp(0.09, 0.0, abs(r - u * 0.42)) * (1.0 - u) * step(1.0 - uRain, hash(i + k * 1.7));
    s += f / max(r, 0.05) * ring * 0.34 * ramp(220.0, 60.0, far);
  }
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
  r = reflect(d, n);
  r.y = abs(r.y) + 0.002;
  float facing = max(0.02, dot(n, -d)), back_ = 0.02 + 0.98 * pow(max(0.0, 1.0 - facing), 5.0) * mix(1.0, 0.72, min(1.0, uWind * 0.1));
  vec3 c = vec3(0.0);
  much = back_;
  fine_ = lean3.z;
  float open_ = through(p) * (1.0 - 0.75 * under);
  // The Tigris carries earth: green and brown below.
  c += vec3(0.070, 0.082, 0.048) * (uSunLight * max(uSun.y, 0.0) * open_ / PI + uOver * 0.30 + uMoonLight * 0.05) * (1.0 - back_);
  c += vec3(0.75, 0.80, 0.82) * foam * (uSunLight * max(uSun.y, 0.05) * open_ / PI + uOver * 0.34 + uMoonLight * 0.05);
  // The path of the sun, and of the moon: a glint on every wave that leans the right way.
  float fine = hash(floor(p.xz * vec2(3.2, 1.3) * 60.0 / (20.0 + far)) + floor(uTime * 7.0)), rough = 0.004 + 0.0012 * uWind + lean3.z * lean3.z * 0.6;
  for (int k = 0; k < 2; k++) {
    vec3 l = k == 0 ? uSun : uMoon, light = k == 0 ? uSunLight * open_ : uMoonLight * 0.6;
    if (light.r < 0.0005 || l.y < 0.0) continue;
    vec3 h = normalize(l - d);
    float lean = length(h.xz / h.y - vec2(-n.x, -n.z) * -0.5);
    c += light * exp(-lean * lean / (rough * 2.2)) * ramp(0.55, 1.0, fine) * 1.7 * back_ / max(0.12, l.y + 0.10);
  }
  return c;
}
void main() {
  vec2 px = at, uv = (px - uFit.xy) / uFit.zw;
  // The palms beside us move in the wind: only where they are, and more at their ends.
  float blow = sin(uTime * 1.1 + uv.y * 7.0) * 0.6 + sin(uTime * 2.7 + uv.x * 21.0) * 0.25 + sin(uTime * 0.43) * 0.5;
  float hold = max(ramp(0.0, 1.0, 1.0 - distance(uv * vec2(1.7, 1.0), uPalms.xy) / 0.42), ramp(0.0, 1.0, 1.0 - distance(uv * vec2(1.7, 1.0), uPalms.zw) / 0.36));
  vec2 bent = uv + vec2(blow * 0.0011, abs(blow) * 0.0004) * hold * (0.5 + uWind * 0.32) * vec2(uFit.w / uFit.z * 1.78, 1.0);
  vec3 shape = look(uShape, bent).rgb;
  if (shape.b < 0.3) { bent = uv; shape = look(uShape, uv).rgb; }
  vec3 place = look(uPlace, bent).rgb, d = way(uv);
  float far = place.r * place.r * 2000.0;
  float solid_ = max(0.0, 1.0 - place.b), much = 0.0, fine_ = 0.0, wet = solid_ > 0.004 && d.y < -0.003 ? ramp(0.25, 0.75, place.g) : 0.0, thin = 1.0;
  vec3 c = vec3(0.0), on_ = uEye, r = d, seen_ = vec3(0.0);
  if (wet > 0.0) {
    far = 16.0 / -d.y;
    on_ = uEye + d * far;
    c = river(d, far, r, much, fine_);
    thin = exp(-far * (uDust * uDust * 0.0042 + uFog * uFog * 0.0085 + uRain * 0.0008));
  }
  // The sky and the city: first what the river shows of them (twice, for its fine waves draw it out, upwards), then
  // themselves. One loop, for the card needs seconds to make them ready three times.
  for (int k = NONE; k < 3; k++) {
    bool self = k == 2;
    if (!self && (wet <= 0.0 || (k == 0 && uEasy > 0.5))) continue;
    vec3 to = self ? d : normalize(r + vec3(0.0, k == 0 ? 0.0 : (0.03 + fine_ * 1.1) * (1.0 - 0.45 * uEasy), 0.0)), look_ = to, its = shape, there = place;
    vec2 spot = bent;
    float open_ = place.b, stone = solid_ * (1.0 - wet);
    if (!self) {
      // The city stands about three hundred metres off: seen from the water it is that much lower.
      look_ = normalize(vec3(to.x, to.y - 0.100 * to.z, to.z));
      spot = onto(look_);
      there = look(uPlace, spot).rgb;
      its = look(uShape, spot).rgb;
      bool hit = to.y < 0.42 && spot.x > 0.0 && spot.x < 1.0 && spot.y < 1.0 && there.b < 0.95 && there.g < 0.3 && there.r * there.r * 2000.0 > 120.0;
      open_ = hit ? there.b : 1.0;
      stone = 1.0 - open_;
    }
    vec3 got = vec3(0.0);
    if (open_ > 0.004) got += sky(to, !self) * open_;
    if (stone > 0.004) got += city(spot, look_, there.r * there.r * 2000.0, its, self) * stone;
    if (!self) { seen_ += got * (k == 0 ? 0.55 : 0.45 + 0.55 * uEasy) * much; continue; }
    if (wet > 0.0) got += mix(uDust + uFog > 0.01 ? milk(d) : c + seen_, c + seen_, thin) * wet * solid_;
    c = got;
  }
  r = normalize(r);
  much *= wet * solid_;
  // The smoke over the bank, before the city and the sky behind it.
  if (far > 190.0 && d.y < 0.24) { vec4 s = smoke(d); c = mix(c, s.rgb, s.a); }
  // The boats.
  if (d.y < 0.02) {
    vec3 glow, fog = milk(d);
    float clear_ = exp(-90.0 * (uDust * uDust * 0.0042 + uFog * uFog * 0.0085));
    // First what the river mirrors of them, then themselves.
    for (int k = NONE; k < 2; k++) {
      if (k == 0 && much < 0.004) continue;
      vec4 b = boats(k == 0 ? on_ : uEye, k == 0 ? r : d, k == 0 ? 400.0 : solid_ > 0.004 ? far + 3.0 : 900.0, k == 0 ? 16 : 34, glow);
      if (k == 0) c += ((b.rgb * much - seen_ * solid_) * b.a + min(glow, vec3(0.20, 0.13, 0.06)) * much) * clear_;
      else c = mix(c, mix(fog, b.rgb, clear_), b.a) + glow;
    }
  }
  // The lantern of the old house.
  {
    vec3 l = lantern() - uEye;
    float far_ = length(l), k = far_ * far_ / max(dot(d, l), 0.01);
    vec3 o = d * k - l;
    vec2 q = vec2(length(o.xz) * sign(dot(o, vec3(l.z, 0.0, -l.x))), o.y);
    float one = far_ / (uFit.w * 0.5 * uZoom), glass = max(abs(q.x) - 0.075 - 0.02 * q.y, abs(q.y) - 0.13), iron = min(min(max(abs(q.x) - 0.10 + 0.6 * max(0.0, q.y - 0.13), abs(q.y - 0.17) - 0.045), max(abs(q.x) - 0.085, abs(q.y + 0.145) - 0.02)), max(abs(q.x) - 0.008, abs(q.y - 0.45) - 0.28));
    iron = min(iron, max(min(abs(q.x), abs(abs(q.x) - 0.075 - 0.02 * q.y)) - 0.008, abs(q.y) - 0.13));
    if (l.z > 0.0 && dot(d, l) > 0.0) {
      vec3 amb = (uOver + uSide) * 0.12 + uSunLight * 0.05;
      c = mix(c, mix(vec3(0.42, 0.27, 0.10) * amb, vec3(1.0, 0.62, 0.24) * 1.35 * (1.0 - 1.8 * abs(q.y + 0.03)), uLamps), ramp(one, -one, glass) * mix(0.75, 1.0, uLamps));
      c = mix(c, vec3(0.055, 0.045, 0.035) * amb, ramp(one, -one, iron));
      c += vec3(1.0, 0.56, 0.22) * uLamps * 0.0045 / (0.02 + dot(q, q)) * ramp(1.4, 0.2, length(q));
    }
  }
  // The rain between us and the city, in three depths, blown aside by the wind.
  if (uRain > 0.01) for (int k = 0; k < 3; k++) {
    float fk = float(k);
    vec2 r = vec2(px.x + px.y * (0.05 + uWind * 0.018), px.y) / uSize.y * vec2(300.0 - fk * 85.0, 7.0 - fk * 1.8);
    r.y -= uTime * (12.0 + fk * 2.8) + hash(vec2(floor(r.x), fk)) * 40.0;
    float h = hash(floor(r) + fk * 17.0);
    vec2 f = fract(r);
    c += (uOver * 0.05 + uSide * 0.05 + vec3(0.010, 0.007, 0.004) * uLamps) * step(1.0 - 0.24 * uRain, h) * ramp(0.34, 0.0, abs(f.x - 0.5)) * ramp(0.0, 0.7, f.y) * ramp(1.0, 0.85, f.y) * (0.6 + fk * 0.5);
  }
  // Dust that blows by.
  if (uDust > 0.05) c = mix(c, milk(d), uDust * 0.40 * ramp(0.42, 0.78, grain3(vec2(uv.x * 0.62 - uTime * 0.021 * (1.0 + uWind * 0.12), uv.y * 0.9 + sin(uTime * 0.11) * 0.05))));
  c *= uExpose;
  // Quieter under the words of a page.
  vec2 from = max(uWords.xy - px, px - uWords.zw);
  c *= mix(uHush, 1.0, ramp(0.0, 1.0, length(max(from, 0.0) / (uSize * vec2(0.30, 0.46))))) * uPlaceDim;
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  c += (hash(px + fract(uTime) * 91.0) - 0.5) * 0.014;
  color = vec4(c, 1.0);
}`;

/** Everything about this moment over the city that the shader wants to know. */
export function moment(at: number, now: Weather) {
  // It doesn't rain from an open sky.
  const w: Weather = { ...now, clouds: Math.max(now.clouds, 0.97 * ease(now.rain, 0, 0.25)) };
  const sun = toward(sunAt(at)), moonHere = moonAt(at), moon = toward(moonHere), high = (Math.asin(sun[1]) * 180) / Math.PI;
  const air = airFor(sun, 0.004 + 0.02 * w.dust + 0.004 * w.fog);
  const night = ease(-high, 3, 13), cover = 1 - 0.80 * w.clouds * w.clouds, up = ease(moonHere.high, -2, 14);
  const moonLight = [0.62, 0.74, 1].map((c) => c * 0.085 * moonHere.lit * up * night * cover) as Rgb;
  const dim = (c: Rgb, k: number) => c.map((v) => v * k) as Rgb;
  // Clouds that cover all let a grey light through, and none of the sun itself.
  const grey = (air.sun[0] + air.sun[1] + air.sun[2]) / 3, soft = grey * Math.max(0, sun[1]) * 0.20 * w.clouds * w.clouds;
  const over = air.over.map((v) => v * (1 - 0.45 * w.clouds * w.clouds) + soft + 0.0052 * night) as Rgb, side = air.side.map((v) => v * (1 - 0.3 * w.clouds) + soft * 0.5 + 0.004 * night) as Rgb;
  // The eye gets used to a red light: near the horizon it sees the sun as orange, not as red as a lamp in a dark room.
  const low = 0.52 * (1 - ease(sun[1], 0.02, 0.30)), pale = 0.3 * air.sun[0] + 0.6 * air.sun[1] + 0.1 * air.sun[2];
  const seen = air.sun.map((v, k) => v * (1 - low) + pale * [1.22, 0.96, 0.62][k] * low) as Rgb;
  const sunLight = dim(seen, cover * (1 - 0.72 * w.dust) * (1 - 0.6 * w.fog));
  const light = 0.30 * (over[0] + over[1] + over[2]) / 3 + 0.12 * Math.max(0.12, sun[1]) * (sunLight[0] + sunLight[1] + sunLight[2]) / 3;
  // Between which two of the pictures of the shadows it stands: the nearest place on the way the sun took in them.
  const weights = SUNS.map(() => 0);
  let best = 9, one = 0, part = 0;
  for (let i = 0; i < SUNS.length - 1; i++) {
    const a = SUNS[i], b = SUNS[i + 1], ab: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], u = between(dot([sun[0] - a[0], sun[1] - a[1], sun[2] - a[2]], ab) / dot(ab, ab), 0, 1);
    const off = Math.hypot(a[0] + ab[0] * u - sun[0], a[1] + ab[1] * u - sun[1], a[2] + ab[2] * u - sun[2]);
    if (off < best) [best, one, part] = [off, i, u];
  }
  weights[one] = 1 - part;
  weights[one + 1] = part;
  const hour = (at / 3_600_000 + 3) % 24;
  return { clouds: w.clouds, sun, moon, air, over, side, sunLight, moonLight, night, lit: moonHere.lit, grows: moonHere.grows, lamps: ease(-high, -3, 5), hours: weights, expose: 0.40 / (0.055 + light) ** 0.80, hour };
}
/** How many of the windows are still lit: nearly all in the evening, a few before dawn. */
const awake = (hour: number) => (hour > 16 ? 0.56 - 0.30 * ease(hour, 22, 24.5) : hour < 4 ? 0.28 - 0.19 * ease(hour, 0, 2.5) : 0.09 + 0.25 * ease(hour, 4.5, 6.5));

interface Bird extends Point {
  /** Of its flock: how far behind, and its own beat. */
  late: number;
  beat: number;
}

/** A gull seen from the side of the river: two bent wings with dark ends, and the body between them. `f`: where its wings are, 1 up to -1 down. */
function gull(g: CanvasRenderingContext2D, at: Point, s: number, f: number, white: string, dark: string) {
  const up = -f * 0.62, bend = -0.24 - f * 0.12;
  g.globalAlpha = 0.95;
  for (const side of [-1, 1]) {
    const x = (v: number) => at.x + side * v * s, y = (v: number) => at.y + v * s;
    g.fillStyle = white;
    g.beginPath();
    g.moveTo(x(0), y(-0.07));
    g.quadraticCurveTo(x(0.34), y(bend - 0.05), x(1), y(up));
    g.quadraticCurveTo(x(0.42), y(bend + 0.20), x(0), y(0.10));
    g.fill();
    g.fillStyle = dark;
    g.beginPath();
    g.moveTo(x(1.02), y(up));
    g.lineTo(x(0.74), y(up * 0.68 + bend * 0.32 - 0.03));
    g.lineTo(x(0.78), y(up * 0.70 + bend * 0.30 + 0.07));
    g.fill();
  }
  g.fillStyle = white;
  g.beginPath();
  g.ellipse(at.x, at.y + s * 0.02, s * 0.13, s * 0.11, 0, 0, 6.2832);
  g.fill();
}

export function baghdad(stage: Stage): Painter {
  const { w, h, small } = stage;
  const door = stage.place === "door", site = stage.place === "site";
  const shape: Shape = w / h < 0.9 ? "tall" : "wide", view = VIEWS[shape];
  const size = Math.max(w / view.w, h / view.h), fit: Box = { w: view.w * size, h: view.h * size, x: (w - view.w * size) / 2, y: (h - view.h * size) * 0.62 };
  const ahead = unit([view.aim[0] - view.eye[0], view.aim[1] - view.eye[1], view.aim[2] - view.eye[2]]), right = unit(cross([0, 1, 0], ahead)), up = cross(ahead, right);
  /** Where a place in metres is on the screen, and how many pixels a metre is there. */
  const on = (p: V3) => {
    const d: V3 = [p[0] - view.eye[0], p[1] - view.eye[1], p[2] - view.eye[2]], far = dot(d, ahead), m = (view.zoom * fit.h) / 2 / far;
    return { x: fit.x + fit.w / 2 + dot(d, right) * m, y: fit.y + fit.h / 2 - dot(d, up) * m, m };
  };
  /** The place on the river under a point of the screen. */
  const water = (at: Point): [number, number] | null => {
    const x = (at.x - fit.x - fit.w / 2) / (fit.h / 2), y = -(at.y - fit.y - fit.h / 2) / (fit.h / 2), d = unit([0, 1, 2].map((k) => right[k] * x + up[k] * y + ahead[k] * view.zoom) as unknown as V3);
    if (d[1] > -0.045) return null;
    const t = view.eye[1] / -d[1];
    return [view.eye[0] + d[0] * t, d[2] * t];
  };
  const crown = (p: V3) => { const c = on(p); return [((c.x - fit.x) / fit.w) * 1.7, (c.y - fit.y) / fit.h]; };
  const palms = [...crown([-24.5, 21.2, 33]), ...crown([-31, 15.6, 41])];
  /** Where the old house begins: what is behind it isn't seen. */
  const edge = on([7.7, 15, 17.7]).x;
  /** The boats: how far out each goes, how fast and which way, and what it is. */
  const lanes = [{ z: 78, pace: 3.6, kind: 1, from: 0.36 }, { z: 118, pace: -0.9, kind: 2, from: 0.44 }, { z: 172, pace: -4.4, kind: 1, from: 0.1 }];

  let pane: Pane | null = null, here = false, bare = false, gone = false, came = -1, easy = !!stage.light, turn = false, pace = 16, drawn = 0, middle: Box | null = null, behind: CanvasRenderingContext2D | null = null, got: Loaded | null = null;
  let last = moment(Date.now(), skyNow().weather), weather = skyNow().weather, counted = -99, drift: [number, number] = [0, 0];
  let flash = 0, struck = 6;
  const rings: { x: number; z: number; age: number }[] = [];
  const flock: Bird[] = Array.from({ length: small ? 5 : 9 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3.1 + rnd(i, 3), y: rnd(i, 4) * 1.6, late: Math.ceil(i / 2) * 2.3 + rnd(i, 5), beat: rnd(i, 6) * 6 }));
  let flown = 3 + rnd(3, 9) * 9, scared = 0, clock = 0;

  /** The moment over the city, once in a while: the sun is slow. */
  const count = () => {
    const at = Date.now();
    weather = skyNow(at).weather;
    last = moment(at, weather);
    pane?.picture("uWarm", last.air.warm);
    pane?.picture("uCold", last.air.cold);
  };
  const paint = (c: Rgb, k: number) => `rgb(${c.map((v) => Math.round(255 * between((v * k * last.expose) / (1 + v * k * last.expose), 0, 1) ** (1 / 2.2))).join(" ")})`;

  /** The colours of the sky at this hour, from the zenith down to the river, without anything in it. */
  const plain = (g: CanvasRenderingContext2D, much: number) => {
    const line = g.createLinearGradient(0, 0, 0, h), { data: a } = last.air.warm, { data: b } = last.air.cold, far = (fit.y + fit.h * 0.67) / h;
    for (let k = 0; k <= 6; k++) {
      const i = 40 * Math.round(34 * (1 - k / 6)) + 20;
      line.addColorStop(between((k / 6) * far, 0, 1), paint([a[i * 2] + 0.0016 * last.night, a[i * 2 + 1] + 0.0025 * last.night, b[i] + 0.0052 * last.night], stage.place === "door" ? 0.62 : 0.6));
    }
    line.addColorStop(1, paint(last.over.map((v) => v * 0.12) as Rgb, 0.6));
    g.globalAlpha = much;
    g.fillStyle = line;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  };

  /** Without a graphics card, or with one that cannot do this: the colours of the city under a plain sky of the hour, standing still. */
  const flat = (g: CanvasRenderingContext2D, all: Loaded) => {
    const line = g.createLinearGradient(0, 0, 0, h * 0.62), { data: a } = last.air.warm, { data: b } = last.air.cold;
    for (let k = 0; k <= 6; k++) { const i = 40 * Math.round(39 * (1 - k / 6)) + 20; line.addColorStop(k / 6, paint([a[i * 2], a[i * 2 + 1], b[i]], 1)); }
    const cut = Object.assign(document.createElement("canvas"), { width: all.colors.width, height: all.colors.height }), c = cut.getContext("2d");
    if (c) {
      c.drawImage(all.colors, 0, 0);
      const image = c.getImageData(0, 0, cut.width, cut.height), mask = all.place.getContext("2d")?.getImageData(0, 0, cut.width, cut.height).data;
      if (mask) for (let i = 0; i < mask.length; i += 4) image.data[i + 3] = 255 - Math.max(mask[i + 1] * 0.55, mask[i + 2]);
      c.putImageData(image, 0, 0);
    }
    g.fillStyle = line;
    g.fillRect(0, 0, w, h);
    g.drawImage(cut, fit.x, fit.y, fit.w, fit.h);
    g.globalAlpha = 0.12 + 0.72 * last.night;
    g.fillStyle = "#050a14";
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  };

  return {
    back(g) {
      behind = g;
      pane = stage.pane(SHADER, true);
      if (!pane) {
        g.fillStyle = "#10202a";
        g.fillRect(0, 0, w, h);
      }
      pane?.picture("uGrain", grain(), true);
      count();
      void ask().then(() => {
        if (gone) return;
        counted = -99;
        stage.again();
      });
      load(shape).then(
        (all) => {
          if (gone) return;
          here = true;
          got = all;
          if (pane) for (const part of PARTS) pane.picture(`u${part[0].toUpperCase()}${part.slice(1)}`, all[part]);
          else flat(g, all);
          stage.again();
        },
        // No pictures: the plain paper of the theme, and the page is all there.
        () => (here = bare = true),
      );
    },
    busy: () => !here || came < 0 || clock - came < 1.4,
    end: () => void (gone = true),
    measure() {
      if (door) middle = stage.find('[data-dry="middle"]')[0] ?? null;
    },
    front(g, t, dt) {
      clock = t;
      // An ordinary computer's card: with half of the mirror and of the clouds' shade it keeps up, and hardly anyone sees it.
      const now = performance.now();
      if (dt && came >= 0 && t - came > 1.5 && !easy) {
        // (A long gap is a page that was away, not a slow computer.)
        if (now - drawn < 100) pace = pace * 0.96 + (now - drawn) * 0.04;
        easy = pace > (site ? 44 : 23);
      }
      drawn = now;
      if (bare) return;
      // Until the card is ready it is the plain sky of the hour, and the city comes out of it.
      const ready = here && (pane?.ready?.() ?? true);
      if (ready === "never") {
        pane = null;
        if (behind && got) flat(behind, got);
        return;
      }
      // It was there from the beginning (the page before had it already): no need to come up again.
      if (ready && came < 0) came = dt && t > 0.4 ? t : t - 9;
      const veil = pane ? 1 - ease(t - came, 0, 1.4) : 0;
      if (!ready || veil > 0.99) return plain(g, 1);
      if (t - counted > 20 || counted < 0) {
        counted = t;
        count();
        // Open for hours: the weather is asked for again when it is old.
        void ask();
      }
      const { wind } = weather, from = ((weather.from + 180 - TURNED) * Math.PI) / 180;
      drift = [drift[0] - Math.cos(from) * wind * dt * 0.0011, drift[1] + Math.sin(from) * wind * dt * 0.0011];
      flash = Math.max(0, flash - dt * (flash > 0.5 ? 9 : 2.2));
      if (weather.thunder && t > struck) {
        struck = t + 5 + rnd(Math.floor(t), 41) * 13;
        flash = 1;
      }
      for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].age += dt) > 6) rings.splice(i, 1);
      // There the card also gets every second picture off; what the canvas draws goes on as smoothly as before.
      turn = !turn;
      if (pane && !(easy && !stage.light && dt && turn)) {
        const m = door && middle ? middle : null, words = m ? [m.x + (small ? 0 : 30), m.y, m.x + m.w - (small ? 0 : 30), m.y + m.h - 10] : [w * 0.22, h * 0.12, w * 0.78, h * 0.86];
        const thick = Math.min(1, Math.max(weather.fog, weather.dust)) * (1 - last.night);
        pane.draw({
          uEasy: easy ? 1 : 0, uTime: t % 900, uFit: [fit.x, fit.y, fit.w, fit.h], uRight: [...right], uUp: [...up], uAhead: [...ahead], uZoom: view.zoom, uPalms: palms, uSun: [...last.sun], uMoon: [...last.moon], uSunLight: last.sunLight, uMoonLight: last.moonLight,
          uOver: last.over, uSide: last.side, "uHours[0]": last.hours, uEye: [...view.eye],
          "uBoats[0]": lanes.flatMap(({ z, pace, kind, from: at }) => {
            const room = z * (shape === "tall" ? 0.42 : 0.95) + 16, x = ((((at * 2 * room + t * pace) % (2 * room)) + 2 * room) % (2 * room)) - room;
            return [view.eye[0] + x, z, Math.sign(pace) * kind];
          }), uDrift: drift, uExpose: last.expose, uClouds: last.clouds, uRain: weather.rain, uFog: weather.fog, uDust: weather.dust, uWind: Math.min(14, wind), uNight: last.night,
          uLamps: last.lamps, uAwake: awake(last.hour), uMoonLit: last.lit, uMoonSide: last.grows ? -1 : 1, uFlash: flash * (0.6 + 0.4 * Math.sin(t * 70)), uGust: (rnd(Math.floor(struck), 42) - 0.5) * 1.1, uWords: words,
          "uRings[0]": Array.from({ length: 6 }, (_, i) => (rings[i] ? [rings[i].x, rings[i].z, rings[i].age] : [0, 0, 0])).flat(),
          // Fog and dust are bright all over: darker behind the words, so that they stay easy to read.
          uHush: (stage.place === "map" ? 0.82 : door ? 0.62 : 0.6) * (1 - 0.38 * thick), uPlaceDim: (door ? 1 : site ? 0.78 : 0.9) * (1 - 0.16 * thick),
        });
      }
      // The cars on the bridge: their lamps at night, a glint of their roofs by day.
      const long = Math.hypot(212, 234), dim = pane ? 1 : 0.6;
      for (let i = 0; i < (small ? 9 : 16); i++) {
        const out = i % 2 === 0, speed = 11 + rnd(i, 21) * 6, s = ((rnd(i, 22) * long + t * speed) % long) / long, u = out ? s : 1 - s, side = out ? 3.4 : -3.4;
        const at = on([206 - 212 * u - side * 0.74, 12.9, 48 + 234 * u - side * 0.67]);
        if (at.x < -20 || at.x > edge) continue;
        const r = Math.max(0.6, at.m * 0.55), ends = Math.min(1, s * 14, (1 - s) * 14) * dim * (1 - 0.6 * weather.fog) * (1 - 0.6 * weather.dust);
        g.globalAlpha = ends * (last.lamps > 0.4 ? 0.95 : 0.55);
        g.fillStyle = last.lamps > 0.4 ? (out ? "#ff4a2e" : "#fff0cf") : rnd(i, 23) > 0.5 ? paint([1, 1, 0.96], 0.28 * (last.over[1] + 0.3 * last.sunLight[1])) : paint([0.3, 0.32, 0.35], 0.28 * (last.over[1] + 0.3 * last.sunLight[1]));
        g.fillRect(at.x - r, at.y - r * 0.5, r * 2, r);
        if (last.lamps > 0.4 && !out) {
          g.globalAlpha *= 0.16;
          g.beginPath();
          g.arc(at.x, at.y, r * 4.5, 0, 6.2832);
          g.fill();
        }
      }
      // Gulls over the river, by day and in dry weather: now and then a flock.
      if (last.night < 0.4 && weather.rain < 0.25) {
        const go = t - flown, dist = 95, x0 = -130 + go * (11 + scared * 7), y0 = 34 + Math.sin(go * 0.35) * 5 + scared * go * 0.8;
        if (x0 > 170) {
          flown = t + 6 + rnd(Math.floor(t), 51) * 22;
          scared = 0;
        }
        const lit = [0, 1, 2].map((k) => last.over[k] * 0.30 + last.sunLight[k] * 0.16) as Rgb, back_ = paint(lit, 0.92), under = paint([0, 1, 2].map((k) => last.side[k] * 0.16 + last.over[k] * 0.05) as Rgb, 1), tip = paint(lit, 0.10);
        if (go > 0) for (const b of flock) {
          const at = on([x0 - b.late * 1.6, y0 + b.y + Math.sin(go * 0.9 + b.beat) * 0.7 + b.x * 0.35, dist + b.x * 1.2]);
          if (at.x < -30 || at.x > edge + 30) continue;
          const f = Math.sin(go * (7.5 + rnd(b.beat, 7) * 2 + scared * 5) + b.beat) * (0.35 + 0.65 * ease(Math.sin(go * 0.5 + b.beat), -0.6, 0.4));
          gull(g, at, at.m * 0.9, f, f > 0 ? under : back_, tip);
        }
      }
      // The pigeons that are kept on the roofs of the old town: they fly their rounds together, and flash when they turn into the light.
      if (last.night < 0.55 && weather.rain < 0.2 && weather.dust < 0.7) {
        const mid: V3 = shape === "tall" ? [-22, 64, 170] : [-84, 58, 172], turn = t * 0.42 + scared * 2, sunward = Math.atan2(last.sun[2], last.sun[0]);
        const bright = [0, 1, 2].map((k) => last.over[k] * 0.24 + last.sunLight[k] * 0.26) as Rgb, plain = [0, 1, 2].map((k) => last.over[k] * 0.09 + last.side[k] * 0.05) as Rgb;
        const tones = Array.from({ length: 5 }, (_, i) => paint([0, 1, 2].map((k) => plain[k] + (bright[k] - plain[k]) * (i / 4) ** 1.6) as Rgb, 1));
        for (let i = 0; i < (small ? 26 : 46); i++) {
          const late = rnd(i, 61) * 0.95, out = 17 + rnd(i, 62) * 9 + 3 * Math.sin(t * 0.5 + i), a = turn - late, far = 1 + 0.35 * Math.sin(a * 0.5 + 1);
          const at = on([mid[0] + Math.cos(a) * out * far * 1.25, mid[1] + Math.sin(a * 2 + 0.6) * 5 + rnd(i, 63) * 7 + Math.sin(t * 1.3 + i * 2) * 0.6, mid[2] + Math.sin(a) * out * 1.6]);
          if (at.x < -8 || at.x > edge) continue;
          // It leans into its round: the side that shows is lit when it turns from the sun.
          const shows = 0.5 + 0.5 * Math.cos(a - sunward + 0.5), wing = Math.sin(t * 13 + i * 1.9), size = Math.max(1.5, at.m * 0.36);
          g.globalAlpha = 0.95 * (1 - 0.75 * weather.fog) * (1 - 0.5 * weather.dust);
          g.fillStyle = tones[Math.round(shows * 4)];
          const lean = Math.cos(a) * 0.5;
          g.beginPath();
          g.moveTo(at.x - size, at.y - wing * size * 0.7 - lean * size);
          g.lineTo(at.x, at.y - size * 0.22);
          g.lineTo(at.x + size, at.y - wing * size * 0.7 + lean * size);
          g.lineTo(at.x, at.y + size * 0.34);
          g.fill();
        }
      }
      if (veil > 0) plain(g, veil);
      g.globalAlpha = 1;
    },
    press(at) {
      if (!at) return;
      const p = water(at);
      if (p) rings.unshift({ x: p[0], z: p[1], age: 0.01 });
      else if (!scared) {
        // They come over at once, and quicker.
        scared = 1;
        if (clock < flown) flown = clock;
      }
      rings.length = Math.min(rings.length, 6);
    },
  };
}
