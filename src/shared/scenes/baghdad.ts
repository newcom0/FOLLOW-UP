// The Baghdad theme (30 December 2026): the city as it is now, from a roof on the east bank of the Tigris. What does not
// change (the shapes, the colours, where the sun reaches at each hour) is in pictures made once by scripts/scenes; here
// they are lit anew for every picture: by the sun or the moon where they stand over Baghdad at this moment
// (shared/weather/sun.ts), through its air (./baghdad-air.ts), under its clouds, rain, dust or fog (shared/weather). The
// river mirrors all of it. A press on the water makes rings, on the sky it sends up the birds.
import { ask, now as skyNow, type Weather } from "@/shared/weather/weather";
import { moonAt, sunAt, type Stand } from "@/shared/weather/sun";
import { airFor, LOW, SIDE, UP, type Rgb } from "./baghdad-air";
import { grain, type Pane } from "./pane";
import { between, ease, rnd, type Box, type Painter, type Point, type Stage } from "./stage";

type V3 = readonly [number, number, number];
/** Where the eye stood, as in scripts/scenes/scenes.mjs: x north, y up, z west; in metres. */
const VIEWS = {
  wide: { eye: [0, 16, 0], aim: [0, 17.7, 10], zoom: 2, w: 1920, h: 1080 },
  tall: { eye: [0, 16, 0], aim: [0.9, 18, 10], zoom: 1.7, w: 900, h: 1600 },
} as const;
type Shape = keyof typeof VIEWS;
const PARTS = ["colors", "shape", "place", "shade", "early", "late"] as const;
type Part = (typeof PARTS)[number];

const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const toward = ({ way, high }: Stand): V3 => {
  const a = (way * Math.PI) / 180, h = (high * Math.PI) / 180;
  return [Math.cos(a) * Math.cos(h), Math.sin(h), -Math.sin(a) * Math.cos(h)];
};

const pictures = new Map<Shape, Promise<Record<Part, HTMLCanvasElement>>>();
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

const SHADER = `
uniform sampler2D uColors, uShape, uPlace, uShade, uEarly, uLate, uGrain, uWarm, uCold;
uniform vec4 uFit, uWords, uPalms;
uniform vec3 uRight, uUp, uAhead, uSun, uMoon, uSunLight, uMoonLight, uOver, uSide, uEarlyHour, uLateHour, uRings[6];
uniform vec2 uDrift;
uniform float uZoom, uCome, uHush, uPlaceDim, uExpose, uClouds, uRain, uFog, uDust, uWind, uNight, uLamps, uAwake, uMoonLit, uMoonSide, uFlash, uGust;
const vec3 EYE = vec3(0.0, 16.0, 0.0);
const float PI = 3.14159265;
float grain3(vec2 p) { vec3 a = texture(uGrain, p).rgb; return a.b * 0.55 + a.g * 0.3 + a.r * 0.15; }
/** The table of the air (baghdad-air.ts), for a direction. */
vec3 air(vec3 d) {
  float side = atan(d.x, d.z) * 57.29578, up = asin(clamp(d.y, -1.0, 1.0)) * 57.29578;
  vec2 q = vec2(side / ${SIDE}.0 * 0.5 + 0.5, pow(clamp((up - (${LOW}.0)) / ${UP - LOW}.0, 0.0, 1.0), 0.625));
  q = (q * 39.0 + 0.5) / 40.0;
  return max(vec3(texture(uWarm, q).rg, texture(uCold, q).r), 0.0);
}
/** The clouds over a place on their own plane (in kilometres): how thick, 0 to 1. */
float cloud(vec2 p) {
  p += uDrift;
  float big = grain3(p * 0.031 + 0.13), mid = grain3(p * 0.11 + big * 0.10), small = grain3(p * 0.43 - uTime * 0.0006);
  float v = big * 0.56 + mid * 0.31 + small * 0.13;
  float open_ = mix(0.74, 0.22, uClouds);
  return smoothstep(open_, open_ + mix(0.17, 0.30, uClouds), v);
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
  return mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.86, 0.70), hash(i + 1.7)) * step(0.982, h) * smoothstep(0.17, 0.0, length(f - off)) * twinkle * (h - 0.98) * 16.0;
}
/** The sky in a direction. \`calm\`: as the river sees it, without stars and without the disc of the sun. */
vec3 sky(vec3 d, bool calm) {
  d.y = max(d.y, 0.0005);
  vec3 c = air(d) + vec3(0.0016, 0.0025, 0.0052) * uNight;
  float toMoon = dot(d, uMoon), toSun = dot(d, uSun);
  if (!calm) {
    c += stars(d) * uNight * 0.05 * smoothstep(0.02, 0.35, d.y);
    // The sun is half a degree wide. Its light runs over in the eye.
    c += uSunLight * (smoothstep(0.999955, 0.999972, toSun) * 26.0);
    // The moon, with its dark seas and the part of it that is lit.
    vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), uMoon)), my = cross(uMoon, mx);
    vec2 q = vec2(dot(d, mx), dot(d, my)) / 0.0105;
    float r = length(q);
    if (r < 1.1 && toMoon > 0.0) {
      vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r * r)));
      float phase = acos(clamp(1.0 - 2.0 * uMoonLit, -1.0, 1.0));
      float lit = smoothstep(-0.05, 0.12, dot(n, vec3(sin(phase) * uMoonSide, 0.0, -cos(phase))));
      float seas = smoothstep(0.40, 0.66, grain3(q * 0.045 + 0.31));
      c = mix(c, vec3(1.0, 0.94, 0.82) * mix(0.62, 1.0, seas) * (lit * 0.55 + 0.006) * mix(0.30, 1.0, uNight), smoothstep(1.02, 0.94, r));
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
      float shut = cloud(p + to) * 0.62 + cloud(p + to * 2.3) * 0.38;
      float edge_ = exp(-thick * 2.6), pass = exp(-shut * mix(1.9, 3.4, uClouds));
      vec3 lit = uSunLight * (0.085 + 0.30 * haze(toSun, 0.72) * edge_) * pass * 1.35 + uMoonLight * (0.05 + 0.20 * haze(toMoon, 0.7) * edge_) * pass;
      vec3 body = lit + (uOver * 0.30 + uSide * 0.10) * mix(1.0, 0.52, thick * uClouds) + vec3(0.070, 0.044, 0.022) * uLamps * 0.10 * (1.0 - d.y);
      body += vec3(0.75, 0.80, 1.0) * uFlash * (0.4 + thick) * smoothstep(1.1, 0.0, length(vec2(atan(d.x, d.z) - uGust, d.y - 0.2)));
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

/** A thing of the city, lit. \`far\`: how far it is. */
vec3 city(vec2 uv, vec3 d, float far, vec3 shape) {
  vec3 color_ = pow(texture(uColors, uv).rgb, vec3(2.2)), shade = texture(uShade, uv).rgb;
  vec2 f = shape.xy * 2.0 - 1.0;
  vec3 n = vec3(f, -sqrt(max(0.0, 1.0 - dot(f, f)))), p = EYE + d * far;
  float seen = dot(texture(uEarly, uv).rgb, uEarlyHour) + dot(texture(uLate, uv).rgb, uLateHour);
  // The shadows of the clouds go over the town.
  float open_ = uClouds > 0.02 ? 1.0 - 0.90 * cloud((p.xz + uSun.xz / max(0.15, uSun.y) * 900.0) * 0.00115) : 1.0;
  float leaf = shape.b;
  float wet = uRain * 0.45;
  vec3 light = uSunLight * (max(dot(n, uSun), 0.0) + leaf * 0.16) * seen * open_ / PI;
  light += (mix(uSide, uOver, n.y * 0.5 + 0.5) + uSunLight * vec3(0.115, 0.092, 0.066) * max(uSun.y, 0.0) * open_ * (1.0 - n.y)) * shade.r * 0.42;
  light += uMoonLight * (max(dot(n, uMoon), 0.0) * 0.30 + 0.05) * open_;
  // The lamps of the streets, warm.
  light += vec3(1.0, 0.56, 0.23) * shade.g * uLamps * 0.62;
  vec3 c = color_ * (1.0 - wet) * light;
  c += pow(1.0 - max(0.0, dot(n, -d)), 4.0) * wet * 0.35 * (uSide * 0.12);
  // The windows: each has its own hour to go dark.
  if (shade.b > 0.10 && uLamps > 0.01) {
    float id = shade.b, near = step(far, 32.0), on = near > 0.5 ? 1.0 : smoothstep(uAwake + 0.02, uAwake - 0.02, fract(id * 7.31));
    vec3 tint = mix(vec3(1.0, 0.60, 0.27), vec3(0.72, 0.84, 1.0), step(0.86, fract(id * 13.7)));
    c += (near > 0.5 ? color_ * vec3(0.95, 0.80, 0.62) : tint * 0.27 * smoothstep(0.10, 0.2, id)) * on * uLamps;
  }
  c += vec3(0.6, 0.7, 1.0) * color_ * uFlash * 0.5 * max(0.0, n.y * 0.6 + 0.5);
  // The air between: blue by day, brown in the dust, white in the fog.
  vec3 left = exp(-far * vec3(0.000055, 0.00009, 0.00017)), side = air(normalize(vec3(d.x, 0.03, d.z)));
  c = c * left + side * (1.0 - left) * 0.8;
  float thick = far * (uDust * uDust * 0.0042 + uFog * uFog * 0.0085 * exp(-max(0.0, p.y - 8.0) * 0.028) + uRain * 0.0008 + 0.00006);
  return mix(uDust + uFog > 0.01 ? milk(d) : side, c, exp(-thick));
}
/** What a ray that leaves the water meets. */
vec3 mirrored(vec3 r) {
  // The city stands about four hundred metres off: seen from the water it is that much lower.
  vec3 low = normalize(vec3(r.x, r.y - 0.080 * r.z, r.z));
  vec2 uv = onto(low);
  if (r.y < 0.42 && uv.x > 0.0 && uv.x < 1.0 && uv.y < 1.0) {
    vec3 place = texture(uPlace, uv).rgb;
    float far = place.r * place.r * 2000.0;
    if (place.b < 0.95 && place.g < 0.3 && far > 120.0) return mix(city(uv, low, far, texture(uShape, uv).rgb), sky(r, true), place.b);
  }
  return sky(r, true);
}
/** How the river leans at a place: waves of all sizes that push each other on, up to what is too fine to see from here (z: how much of that there is). */
vec3 waves(vec2 p, float far) {
  float strong = 0.050 + 0.011 * uWind, turn_ = 0.0, k = 0.42, much = 1.0, fine = 0.0, one = uSize.y * uZoom * 0.5 / far;
  vec2 s = vec2(0.0), q = p + vec2(0.5, -0.12) * uTime;
  for (int i = 0; i < 13; i++) {
    vec2 w = vec2(sin(turn_), cos(turn_));
    float x = dot(w, q) * k + uTime * sqrt(9.8 * k) * 0.62, up = exp(sin(x) - 1.0) * cos(x);
    // So many points long it is on the screen, lying flat before us.
    float seen = smoothstep(1.5, 5.0, 6.2832 / k * one * mix(16.0 / far, 1.0, abs(w.x)));
    q -= w * up * much * 0.30 / k;
    s += w * up * much * seen;
    fine += much * much * (1.0 - seen);
    k *= 1.36;
    much *= 0.87;
    turn_ += 2.39996;
  }
  return vec3(s * strong, sqrt(fine) * strong);
}
vec3 river(vec3 d, float far) {
  vec3 p = EYE + d * far;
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
  // Drops hit it.
  if (uRain > 0.01 && far < 220.0) {
    vec2 g = p.xz * 0.9, i = floor(g);
    float beat = uTime * 1.6 + hash(i) * 9.0, k = floor(beat), u = fract(beat);
    vec2 f = fract(g) - 0.5 - (vec2(hash(i + k), hash(i + k + 5.0)) - 0.5) * 0.5;
    float r = length(f), ring = smoothstep(0.09, 0.0, abs(r - u * 0.42)) * (1.0 - u) * step(1.0 - uRain, hash(i + k * 1.7));
    s += f / max(r, 0.05) * ring * 0.34 * smoothstep(220.0, 60.0, far);
  }
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
  vec3 r = reflect(d, n);
  r.y = abs(r.y) + 0.002;
  float facing = max(0.02, dot(n, -d)), back_ = 0.02 + 0.98 * pow(1.0 - facing, 5.0) * mix(1.0, 0.72, min(1.0, uWind * 0.1));
  // Fine waves draw what they mirror out, upwards.
  vec3 c = mix(mirrored(normalize(r)), mirrored(normalize(r + vec3(0.0, 0.03 + lean3.z * 1.1, 0.0))), 0.45) * back_;
  float open_ = uClouds > 0.02 ? 1.0 - 0.90 * cloud((p.xz + uSun.xz / max(0.15, uSun.y) * 900.0) * 0.00115) : 1.0;
  // The Tigris carries earth: green and brown below.
  c += vec3(0.070, 0.082, 0.048) * (uSunLight * max(uSun.y, 0.0) * open_ / PI + uOver * 0.30 + uMoonLight * 0.05) * (1.0 - back_);
  // The path of the sun, and of the moon: a glint on every wave that leans the right way.
  float fine = hash(floor(p.xz * vec2(3.2, 1.3) * 60.0 / (20.0 + far)) + floor(uTime * 7.0)), rough = 0.004 + 0.0012 * uWind + lean3.z * lean3.z * 0.6;
  for (int k = 0; k < 2; k++) {
    vec3 l = k == 0 ? uSun : uMoon, light = k == 0 ? uSunLight * open_ : uMoonLight * 0.6;
    if (light.r < 0.0005 || l.y < 0.0) continue;
    vec3 h = normalize(l - d);
    float lean = length(h.xz / h.y - vec2(-n.x, -n.z) * -0.5);
    c += light * exp(-lean * lean / (rough * 2.2)) * smoothstep(0.55, 1.0, fine) * 1.7 * back_ / max(0.12, l.y + 0.10);
  }
  float thick = far * (uDust * uDust * 0.0042 + uFog * uFog * 0.0085 + uRain * 0.0008);
  return mix(uDust + uFog > 0.01 ? milk(d) : c, c, exp(-thick));
}
void main() {
  vec2 px = at, uv = (px - uFit.xy) / uFit.zw;
  // The palms beside us move in the wind: only where they are, and more at their ends.
  float blow = sin(uTime * 1.1 + uv.y * 7.0) * 0.6 + sin(uTime * 2.7 + uv.x * 21.0) * 0.25 + sin(uTime * 0.43) * 0.5;
  float hold = max(smoothstep(0.0, 1.0, 1.0 - distance(uv * vec2(1.7, 1.0), uPalms.xy) / 0.42), smoothstep(0.0, 1.0, 1.0 - distance(uv * vec2(1.7, 1.0), uPalms.zw) / 0.36));
  vec2 bent = uv + vec2(blow * 0.0011, abs(blow) * 0.0004) * hold * (0.5 + uWind * 0.32) * vec2(uFit.w / uFit.z * 1.78, 1.0);
  vec3 shape = texture(uShape, bent).rgb;
  if (shape.b < 0.3) { bent = uv; shape = texture(uShape, uv).rgb; }
  vec3 place = texture(uPlace, bent).rgb, d = way(uv);
  float far = place.r * place.r * 2000.0;
  vec3 c = vec3(0.0);
  if (place.b > 0.004) c += sky(d, false) * place.b;
  float solid_ = max(0.0, 1.0 - place.b);
  if (solid_ > 0.004) {
    float wet = smoothstep(0.25, 0.75, place.g);
    vec3 there = vec3(0.0);
    if (wet > 0.0 && d.y < -0.003) there += river(d, 16.0 / -d.y) * wet;
    else wet = 0.0;
    if (wet < 1.0) there += city(bent, d, far, shape) * (1.0 - wet);
    c += there * solid_;
  }
  // The rain between us and the city, in three depths, blown aside by the wind.
  if (uRain > 0.01) for (int k = 0; k < 3; k++) {
    float fk = float(k);
    vec2 r = vec2(px.x + px.y * (0.05 + uWind * 0.018), px.y) / uSize.y * vec2(300.0 - fk * 85.0, 7.0 - fk * 1.8);
    r.y -= uTime * (12.0 + fk * 2.8) + hash(vec2(floor(r.x), fk)) * 40.0;
    float h = hash(floor(r) + fk * 17.0);
    vec2 f = fract(r);
    c += (uOver * 0.05 + uSide * 0.05 + vec3(0.010, 0.007, 0.004) * uLamps) * step(1.0 - 0.24 * uRain, h) * smoothstep(0.34, 0.0, abs(f.x - 0.5)) * smoothstep(0.0, 0.7, f.y) * smoothstep(1.0, 0.85, f.y) * (0.6 + fk * 0.5);
  }
  // Dust that blows by.
  if (uDust > 0.05) c = mix(c, milk(d), uDust * 0.40 * smoothstep(0.42, 0.78, grain3(vec2(uv.x * 0.62 - uTime * 0.021 * (1.0 + uWind * 0.12), uv.y * 0.9 + sin(uTime * 0.11) * 0.05))));
  c *= uExpose;
  // Quieter under the words of a page.
  vec2 from = max(uWords.xy - px, px - uWords.zw);
  c *= mix(uHush, 1.0, smoothstep(0.0, 1.0, length(max(from, 0.0) / (uSize * vec2(0.30, 0.46))))) * uPlaceDim;
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  c += (hash(px + fract(uTime) * 91.0) - 0.5) * 0.014;
  color = vec4(c * uCome, 1.0);
}`;

/** Everything about this moment over the city that the shader wants to know. */
export function moment(at: number, w: Weather) {
  const sun = toward(sunAt(at)), moonHere = moonAt(at), moon = toward(moonHere), high = (Math.asin(sun[1]) * 180) / Math.PI;
  const air = airFor(sun, 0.004 + 0.02 * w.dust + 0.004 * w.fog);
  const night = ease(-high, 3, 13), cover = 1 - 0.80 * w.clouds * w.clouds, up = ease(moonHere.high, -2, 14);
  const moonLight = [0.62, 0.74, 1].map((c) => c * 0.085 * moonHere.lit * up * night * cover) as Rgb;
  const dim = (c: Rgb, k: number) => c.map((v) => v * k) as Rgb;
  // Clouds that cover all let a grey light through, and none of the sun itself.
  const grey = (air.sun[0] + air.sun[1] + air.sun[2]) / 3, soft = grey * Math.max(0, sun[1]) * 0.20 * w.clouds * w.clouds;
  const over = air.over.map((v) => v * (1 - 0.45 * w.clouds * w.clouds) + soft + 0.0052 * night) as Rgb, side = air.side.map((v) => v * (1 - 0.3 * w.clouds) + soft * 0.5 + 0.004 * night) as Rgb;
  const sunLight = dim(air.sun, cover * (1 - 0.72 * w.dust) * (1 - 0.6 * w.fog));
  const light = 0.30 * (over[0] + over[1] + over[2]) / 3 + 0.12 * Math.max(0.12, sun[1]) * (sunLight[0] + sunLight[1] + sunLight[2]) / 3;
  // The hours at which the pictures know where the sun reaches, in the order of the day.
  const hour = ((at / 3_600_000 + 3) % 24) - 12, stops = [-3.9, -2.4, -0.5, 2.0, 3.6, 4.9];
  const weights = stops.map((_, i) => {
    const a = stops[i - 1] ?? -99, b = stops[i], c = stops[i + 1] ?? 99;
    return hour <= b ? (i ? between((hour - a) / (b - a), 0, 1) : 1) : i < 5 ? between((c - hour) / (c - b), 0, 1) : 1;
  });
  return { sun, moon, air, over, side, sunLight, moonLight, night, lit: moonHere.lit, grows: moonHere.grows, lamps: ease(-high, -3, 5), early: weights.slice(0, 3), late: weights.slice(3), expose: 0.34 / (0.055 + light) ** 0.80, hour: hour + 12 };
}
/** How many of the windows are still lit: nearly all in the evening, a few before dawn. */
const awake = (hour: number) => (hour > 16 ? 0.62 - 0.34 * ease(hour, 22, 24.5) : hour < 4 ? 0.28 - 0.19 * ease(hour, 0, 2.5) : 0.09 + 0.25 * ease(hour, 4.5, 6.5));

interface Bird extends Point {
  /** Of its flock: how far behind, and its own beat. */
  late: number;
  beat: number;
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
    return [d[0] * t, d[2] * t];
  };
  const crown = (p: V3) => { const c = on(p); return [((c.x - fit.x) / fit.w) * 1.7, (c.y - fit.y) / fit.h]; };
  const palms = [...crown([24.5, 21.2, 33]), ...crown([-26, 13.6, 42])];

  let pane: Pane | null = null, here = false, bare = false, gone = false, middle: Box | null = null;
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

  return {
    back(g) {
      pane = stage.pane(SHADER);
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
          if (pane) for (const part of PARTS) pane.picture(`u${part[0].toUpperCase()}${part.slice(1)}`, all[part]);
          else {
            // Without a graphics card: the colours of the city under a plain sky of the hour, standing still.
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
          }
          stage.again();
        },
        // No pictures: the plain paper of the theme, and the page is all there.
        () => (here = bare = true),
      );
    },
    busy: () => !here,
    end: () => void (gone = true),
    measure() {
      if (door) middle = stage.find('[data-dry="middle"]')[0] ?? null;
    },
    front(g, t, dt) {
      clock = t;
      if (!here || bare) return;
      if (t - counted > 20 || counted < 0) {
        counted = t;
        count();
        // Open for hours: the weather is asked for again when it is old.
        void ask();
      }
      const { wind } = weather, from = ((weather.from + 180) * Math.PI) / 180;
      drift = [drift[0] - Math.cos(from) * wind * dt * 0.0011, drift[1] + Math.sin(from) * wind * dt * 0.0011];
      flash = Math.max(0, flash - dt * (flash > 0.5 ? 9 : 2.2));
      if (weather.thunder && t > struck) {
        struck = t + 5 + rnd(Math.floor(t), 41) * 13;
        flash = 1;
      }
      for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].age += dt) > 6) rings.splice(i, 1);
      if (pane) {
        const m = door && middle ? middle : null, words = m ? [m.x + (small ? 0 : 30), m.y, m.x + m.w - (small ? 0 : 30), m.y + m.h - 10] : [w * 0.22, h * 0.12, w * 0.78, h * 0.86];
        pane.draw({
          uTime: t % 900, uFit: [fit.x, fit.y, fit.w, fit.h], uRight: [...right], uUp: [...up], uAhead: [...ahead], uZoom: view.zoom, uPalms: palms, uSun: [...last.sun], uMoon: [...last.moon], uSunLight: last.sunLight, uMoonLight: last.moonLight,
          uOver: last.over, uSide: last.side, uEarlyHour: last.early, uLateHour: last.late, uDrift: drift, uExpose: last.expose, uClouds: weather.clouds, uRain: weather.rain, uFog: weather.fog, uDust: weather.dust, uWind: Math.min(14, wind), uNight: last.night,
          uLamps: last.lamps, uAwake: awake(last.hour), uMoonLit: last.lit, uMoonSide: last.grows ? -1 : 1, uFlash: flash * (0.6 + 0.4 * Math.sin(t * 70)), uGust: (rnd(Math.floor(struck), 42) - 0.5) * 1.1, uCome: ease(t, 0, 1.4), uWords: words,
          "uRings[0]": Array.from({ length: 6 }, (_, i) => (rings[i] ? [rings[i].x, rings[i].z, rings[i].age] : [0, 0, 0])).flat(), uHush: stage.place === "map" ? 0.82 : door ? 0.62 : 0.6, uPlaceDim: door ? 1 : site ? 0.78 : 0.9,
        });
      }
      // The cars on the bridge: their lamps at night, a glint of their roofs by day.
      const long = Math.hypot(212, 304), dim = pane ? 1 : 0.6;
      for (let i = 0; i < (small ? 9 : 16); i++) {
        const out = i % 2 === 0, speed = 11 + rnd(i, 21) * 6, s = ((rnd(i, 22) * long + t * speed) % long) / long, u = out ? s : 1 - s, side = out ? 3.4 : -3.4;
        const at = on([-206 + 212 * u + side * 0.82, 12.9, 48 + 304 * u - side * 0.57]);
        if (at.x < -20 || at.x > w + 20) continue;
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
        g.strokeStyle = paint([0.05, 0.055, 0.06], 1);
        g.lineCap = "round";
        if (go > 0) for (const b of flock) {
          const at = on([x0 - b.late * 1.6, y0 + b.y + Math.sin(go * 0.9 + b.beat) * 0.7 + b.x * 0.35, dist + b.x * 1.2]);
          if (at.x < -30 || at.x > w + 30) continue;
          const s = at.m * 0.85, f = Math.sin(go * (7.5 + rnd(b.beat, 7) * 2 + scared * 5) + b.beat) * (0.35 + 0.65 * ease(Math.sin(go * 0.5 + b.beat), -0.6, 0.4));
          g.globalAlpha = 0.85 * (1 - 0.7 * weather.fog);
          g.lineWidth = Math.max(0.9, s * 0.13);
          g.beginPath();
          g.moveTo(at.x - s, at.y - f * s * 0.55);
          g.quadraticCurveTo(at.x - s * 0.45, at.y - s * 0.28 - f * s * 0.15, at.x, at.y);
          g.quadraticCurveTo(at.x + s * 0.45, at.y - s * 0.28 - f * s * 0.15, at.x + s, at.y - f * s * 0.55);
          g.stroke();
        }
      }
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
