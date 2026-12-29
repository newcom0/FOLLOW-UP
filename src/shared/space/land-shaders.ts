// The grounds of the planets (land.ts): how high they are, how the light falls on them, their stones, their sky, and the
// clouds one falls through on the way down. All of it is worked out here; no picture is loaded.
import { CHANCE, FILM } from "./card";

/** Hills that fit together at the sides of the picture: the ground goes on for ever. The height, and which way it falls. */
const HILLS = `
${CHANCE}
uniform int uMore;
uniform float uSeed;
vec2 lean(ivec2 c, int n, int k) {
  c = ((c % n) + n) % n;
  float a = chance(ivec3(c, k + int(uSeed) * 131)).x * 6.2831853;
  return vec2(cos(a), sin(a));
}
vec3 hill(vec2 p, int n, int k) {
  ivec2 i = ivec2(floor(p));
  vec2 f = p - vec2(i), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 ga = lean(i, n, k), gb = lean(i + ivec2(1, 0), n, k), gc = lean(i + ivec2(0, 1), n, k), gd = lean(i + ivec2(1, 1), n, k);
  float a = dot(ga, f), b = dot(gb, f - vec2(1, 0)), c = dot(gc, f - vec2(0, 1)), d = dot(gd, f - vec2(1, 1));
  return vec3(a + u.x * (b - a) + u.y * (c - a) + u.x * u.y * (a - b - c + d), ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * (a - b - c + d) + vec2(b, c) - a));
}
/** Many hills over each other; \`calm\`: what is steep already gets no small ones, as if water had run down there. */
float hills(vec2 uv, int n, int many, float calm, int k) {
  vec2 slope = vec2(0.0);
  float sum = 0.0, part = 0.5;
  for (int i = uMore; i < many + uMore; i++) {
    vec3 v = hill(uv * float(n), n, k + i);
    slope += v.yz * part * 2.0;
    sum += part * v.x / (1.0 + calm * dot(slope, slope));
    part *= 0.5;
    n *= 2;
  }
  return sum;
}
/** Sharp crests, with smaller ones only where there is a crest already. */
float crests(vec2 uv, int n, int many, int k) {
  float sum = 0.0, part = 0.5, on = 1.0;
  for (int i = uMore; i < many + uMore; i++) {
    float v = 1.0 - min(1.0, abs(hill(uv * float(n), n, k + i).x) * 1.7);
    v *= v;
    sum += part * v * on;
    on = clamp(v * 2.3, 0.0, 1.0);
    part *= 0.52;
    n *= 2;
  }
  return sum;
}
/** Cells: how far the nearest middle is, how far its edge, and a number of its own. */
vec3 cells(vec2 uv, int n, int k) {
  vec2 p = uv * float(n);
  ivec2 i = ivec2(floor(p));
  vec2 f = p - vec2(i), near = vec2(0.0);
  float least = 9.0, own = 0.0, edge = 9.0;
  for (int j = uMore; j < 9 + uMore; j++) {
    ivec2 o = ivec2(j % 3, j / 3) - 1, c = (((i + o) % n) + n) % n;
    vec3 r = chance(ivec3(c, k + int(uSeed) * 77));
    vec2 to = vec2(o) + 0.12 + 0.76 * r.xy - f;
    float d = dot(to, to);
    if (d < least) { least = d; near = to; own = r.z; }
  }
  for (int j = uMore; j < 9 + uMore; j++) {
    ivec2 o = ivec2(j % 3, j / 3) - 1, c = (((i + o) % n) + n) % n;
    vec2 to = vec2(o) + 0.12 + 0.76 * chance(ivec3(c, k + int(uSeed) * 77)).xy - f, off = to - near;
    if (dot(off, off) > 1e-4) edge = min(edge, dot(0.5 * (to + near), normalize(off)));
  }
  return vec3(sqrt(least), edge, own);
}
`;

/** How high the ground is, 0 to 1; a program for each form, so that the card only gets ready what is needed. */
export const reliefOf = (form: number) => `
#define FORM ${form}
${HILLS}
uniform float uSide;
out vec4 high;
float peaks(vec2 uv) {
  vec2 bent = uv + 0.03 * vec2(hills(uv, 3, 4, 0.0, 300), hills(uv, 3, 4, 0.0, 340));
  float where = smoothstep(-0.16, 0.3, hills(uv, 2, 3, 0.0, 500));
  float big = crests(bent, 4, 9, 10), worn = hills(bent, 5, 11, 0.9, 60);
  // Ribs and gullies on what is steep.
  float ribs = crests(uv + bent * 0.4, 28, 6, 120);
  return 0.09 + 0.12 * worn + pow(big, 1.7) * mix(0.14, 0.94, where) + 0.22 * worn * where + 0.05 * (ribs - 0.3) * smoothstep(0.12, 0.5, big) * mix(0.35, 1.0, where);
}
float pits(vec2 uv, int n, int k, float most) {
  vec3 c = cells(uv, n, k);
  float wide = mix(0.12, 0.46, c.z * c.z);
  if (fract(c.z * 7.31) > most) return 0.0;
  float d = c.x / wide, deep = wide * 1.2;
  float bowl = min(d * d * 1.15 - 0.95, 0.24), rim = 0.24 * exp(-max(d - 1.0, 0.0) * 4.5);
  return deep * (d < 1.02 ? mix(bowl, rim, smoothstep(0.9, 1.02, d)) : rim) * smoothstep(2.4, 1.2, d);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSide;
  float h = 0.0;
#if FORM == 0
  h = peaks(uv);
#elif FORM == 1
    // Dunes: a long back towards the wind, a steep face away from it, and a sharp line between them.
    float land = hills(uv, 2, 4, 0.0, 200);
    float bend = 2.3 * hills(uv, 3, 4, 0.0, 20) + 0.5 * hills(uv, 11, 3, 0.0, 40);
    float t = fract(dot(uv, vec2(9.0, 4.0)) + bend), face = t < 0.7 ? t / 0.7 : (1.0 - t) / 0.3;
    float crest = pow(face, 1.25) * smoothstep(-0.34, 0.22, hills(uv, 5, 3, 0.0, 90));
    float t2 = fract(dot(uv, vec2(31.0, -17.0)) + 3.2 * bend + 0.7 * face), small = t2 < 0.68 ? t2 / 0.68 : (1.0 - t2) / 0.32;
    h = 0.24 + 0.5 * land + 0.5 * crest + 0.045 * small * (1.0 - 0.6 * crest) + 0.004 * hills(uv, 90, 4, 0.0, 130);
    // Old mountains far out in the sand.
    float rock = smoothstep(0.16, 0.42, hills(uv, 2, 2, 0.0, 700));
    h += rock * 1.1 * pow(crests(uv, 5, 7, 710), 1.4);
#elif FORM == 2
    // Tables of rock: steps with steep walls, stones at their feet, and valleys that a river cut.
    vec2 bent = uv + 0.02 * vec2(hills(uv, 5, 5, 0.0, 300), hills(uv, 5, 5, 0.0, 340));
    float f = clamp(0.52 + 0.95 * hills(bent, 3, 6, 0.0, 10), 0.0, 1.0), cut = smoothstep(0.02, 0.2, abs(hill(bent * 3.0, 3, 400).x));
    f *= mix(0.42, 1.0, cut);
    float k = f * 4.0, s = fract(k), wall = smoothstep(0.62, 0.8, s), foot = 0.26 * smoothstep(0.2, 0.66, s);
    h = (floor(k) + mix(foot, 1.0, wall)) / 4.0;
    h = h * 0.92 + 0.05 * hills(uv, 7, 9, 0.8, 60) + 0.028 * crests(uv, 21, 5, 90) * (1.0 - wall * 0.4);
    // Its walls broke along straight lines, and lie at their own feet as stones.
    h += 0.03 * (crests(uv, 63, 5, 130) - 0.3) * smoothstep(0.1, 0.4, s);
    h = max(h, 0.02) * 0.86;
#elif FORM == 3
    // Old dust, hit again and again.
    h = 0.42 + 0.26 * hills(uv, 2, 5, 0.0, 10) + 0.03 * hills(uv, 23, 7, 0.0, 60);
    h += 0.62 * pits(uv, 2, 1, 0.9) + 0.4 * pits(uv, 5, 2, 0.8) + 0.2 * pits(uv, 11, 3, 0.8) + 0.1 * pits(uv, 27, 4, 0.75) + 0.045 * pits(uv, 63, 5, 0.8) + 0.02 * pits(uv, 150, 6, 0.8);
    h += 0.5 * smoothstep(0.1, 0.4, hills(uv, 2, 2, 0.0, 800)) * pow(crests(uv, 4, 6, 810), 1.6);
#elif FORM == 4
    // Ice: broken plates that lean against each other, deep cracks, and white peaks behind.
    vec2 bent = uv + 0.012 * vec2(hills(uv, 9, 4, 0.0, 300), hills(uv, 9, 4, 0.0, 340));
    float up = smoothstep(-0.02, 0.36, hills(uv, 2, 3, 0.0, 500));
    vec3 a = cells(bent, 9, 1), b = cells(bent, 31, 2);
    float plates = 0.16 * a.z + 0.05 * b.z * smoothstep(0.0, 0.1, b.y), cracks = 0.13 * (1.0 - smoothstep(0.0, 0.05, a.y)) + 0.03 * (1.0 - smoothstep(0.0, 0.07, b.y));
    h = 0.2 + plates * (1.0 - 0.7 * up) - cracks * (1.0 - up) + 0.05 * hills(uv, 6, 8, 0.5, 60) + up * (0.1 + 0.85 * pow(crests(bent, 4, 8, 10), 1.5)) + 0.022 * (crests(uv, 57, 5, 130) - 0.3);
#elif FORM == 5
    // A shallow sea: sand under it, and a few black rocks.
    float rock = smoothstep(0.25, 0.42, hills(uv, 3, 3, 0.0, 500));
    h = 0.3 + 0.16 * hills(uv, 4, 6, 0.0, 10) + rock * (0.12 + 0.9 * pow(crests(uv, 9, 7, 60), 1.3));
#elif FORM == 6
    // A sea of clouds: heaps on heaps, with towers.
    float tower = smoothstep(0.0, 0.42, hills(uv, 2, 3, 0.0, 500)), sum = 0.0, part = 0.5;
    vec2 bent = uv + 0.03 * vec2(hills(uv, 4, 4, 0.0, 300), hills(uv, 4, 4, 0.0, 340));
    int n = 5;
    for (int i = uMore; i < 6 + uMore; i++) {
      float d = cells(bent, n, 20 + i).x;
      sum += part * sqrt(max(0.0, 1.0 - d * d * 1.25));
      part *= 0.46;
      n = n * 2 + 1;
    }
    h = 0.06 + sum * mix(0.32, 0.78, tower) + 0.2 * tower + 0.1 * hills(uv, 3, 4, 0.0, 700);
#else
    // Black plates that cooled on fire, and mountains that it came out of.
    vec2 bent = uv + 0.02 * vec2(hills(uv, 7, 5, 0.0, 300), hills(uv, 7, 5, 0.0, 340));
    vec3 a = cells(bent, 11, 1), b = cells(bent + 0.31, 37, 2);
    float up = smoothstep(0.0, 0.36, hills(uv, 2, 3, 0.0, 500)), open = smoothstep(0.0, 0.2, hills(uv, 3, 3, 0.0, 900) + 0.22);
    float cracks = max(1.0 - smoothstep(0.02, 0.15, a.y), 0.7 * (1.0 - smoothstep(0.0, 0.1, b.y))) * open * (1.0 - up);
    h = 0.2 + 0.03 * a.z + 0.012 * b.z + 0.035 * hills(uv, 9, 8, 0.4, 60) * (1.0 - cracks) + 0.012 * crests(uv, 40, 4, 90) * (1.0 - cracks) - 0.13 * cracks + up * 0.95 * pow(crests(bent, 4, 8, 10), 1.5);
#endif
  high = vec4(clamp(h, 0.0, 1.4), 0.0, 0.0, 1.0);
}
`;

/** Which way the ground faces (its x and z), how much of the sun reaches it, and how much of the sky. */
export const FALL = `
${CHANCE}
uniform sampler2D uHigh;
uniform vec4 uSize;
uniform vec3 uSun;
uniform float uSide;
uniform int uMore;
uniform float uSoft;
out vec4 fall;
float at(vec2 uv) { return textureLod(uHigh, uv, 0.0).r * uSize.y; }
void main() {
  vec2 uv = gl_FragCoord.xy / uSide;
  float one = 1.0 / uSide, metre = uSize.x / uSide, h = at(uv);
  vec3 n = normalize(vec3(at(uv - vec2(one, 0.0)) - at(uv + vec2(one, 0.0)), 2.0 * metre, at(uv - vec2(0.0, one)) - at(uv + vec2(0.0, one))));
  // Towards the sun, in steps that grow: what stands in its way, and by how much.
  vec2 way = normalize(uSun.xz);
  float climb = uSun.y / length(uSun.xz), sun = 1.0, r = metre * (1.2 + chance(ivec3(gl_FragCoord.xy, 3)).x);
  for (int i = uMore; i < 52 + uMore; i++) {
    float over = h + 0.4 * metre + r * climb - at(uv + way * r / uSize.x);
    sun = min(sun, 0.5 + over / (r * uSoft));
    r = r * 1.075 + metre * 1.1;
  }
  sun = clamp(sun, 0.0, 1.0);
  float shut = 0.0;
  for (int i = uMore; i < 24 + uMore; i++) {
    float a = float(i) * 2.399963, d = metre * (2.0 + 1.9 * float(i));
    shut += clamp((at(uv + vec2(cos(a), sin(a)) * d / uSize.x) - h) / d, 0.0, 1.2);
  }
  vec4 grain = vec4(chance(ivec3(gl_FragCoord.xy, 11)), 0.5) - 0.5;
  fall = vec4(n.xz * 0.5 + 0.5, sun * sun * (3.0 - 2.0 * sun), clamp(1.0 - shut / 24.0 * 1.7, 0.0, 1.0)) + grain / 255.0;
}
`;

/** Small stones, sand and dust for near by: which way they face, how high they are, and patches of light and dark. */
export const GRAIN = `
${HILLS}
uniform float uSide;
out vec4 grain;
float tall(vec2 uv) {
  float h = hills(uv, 7, 6, 0.0, 10) * 0.9;
  for (int i = uMore; i < 3 + uMore; i++) {
    int n = i == 0 ? 13 : i == 1 ? 29 : 61;
    vec3 c = cells(uv, n, 50 + i);
    h += (c.z > 0.62 ? 1.0 : 0.0) * (1.6 / float(n)) * sqrt(max(0.0, 1.0 - c.x * c.x * 9.0)) * 2.2;
  }
  return h;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSide;
  float one = 1.0 / uSide, h = tall(uv), x = tall(uv + vec2(one, 0.0)), y = tall(uv + vec2(0.0, one));
  vec3 n = normalize(vec3((h - x) * uSide * 0.12, 1.0, (h - y) * uSide * 0.12));
  grain = vec4(n.xz * 0.5 + 0.5, clamp(h * 0.7 + 0.5, 0.0, 1.0), clamp(0.5 + 0.9 * hills(uv, 4, 6, 0.0, 400), 0.0, 1.0));
}
`;

/** Bare rock: blocks that broke along straight lines, each leaning its own way, with sharp edges between them, over ribs. */
export const CRAG = `
${HILLS}
uniform float uSide;
out vec4 crag;
float block(vec2 uv, int n, int k) {
  vec2 p = uv * float(n);
  ivec2 i = ivec2(floor(p));
  vec2 f = p - vec2(i), near = vec2(0.0);
  vec3 own = vec3(0.0);
  float least = 9.0;
  for (int j = uMore; j < 9 + uMore; j++) {
    ivec2 o = ivec2(j % 3, j / 3) - 1, c = (((i + o) % n) + n) % n;
    vec3 r = chance(ivec3(c, k + int(uSeed) * 77));
    vec2 to = vec2(o) + r.xy - f;
    float d = dot(to, to);
    if (d < least) { least = d; near = to; own = r.zxy; }
  }
  return (dot(near, own.yz - 0.5) * 1.6 + own.x * 0.55) / float(n);
}
float tall(vec2 uv) {
  vec2 bent = uv + 0.016 * vec2(hills(uv, 5, 5, 0.0, 300), hills(uv, 5, 5, 0.0, 340));
  return 0.2 * crests(bent, 4, 8, 10) + block(bent, 5, 1) + block(bent, 11, 2) * 1.1 + block(bent, 25, 3) * 1.2 + block(uv, 57, 4) * 1.2 + 0.1 * hills(uv, 11, 7, 0.0, 60);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSide;
  float one = 1.0 / uSide, h = tall(uv), x = tall(uv + vec2(one, 0.0)), y = tall(uv + vec2(0.0, one));
  vec3 n = normalize(vec3((h - x) * uSide * 0.55, 1.0, (h - y) * uSide * 0.55));
  // Beside it, how much is higher: there it is dark.
  float round_ = 0.0;
  for (int i = uMore; i < 8 + uMore; i++) round_ += tall(uv + vec2(cos(float(i) * 2.4), sin(float(i) * 2.4)) * (0.004 + 0.003 * float(i)));
  crag = vec4(n.xz * 0.5 + 0.5, clamp(h * 1.5 + 0.1, 0.0, 1.0), clamp(0.62 + (h - round_ / 8.0) * 9.0, 0.0, 1.0));
}
`;
/** Water in the wind: long waves and short ones, most of them with it, with narrow heads and wide valleys. */
export const WAVES = `
${CHANCE}
uniform float uSide;
uniform int uMore;
out vec4 wave;
void main() {
  vec2 uv = gl_FragCoord.xy / uSide, slope = vec2(0.0);
  float sum = 0.0;
  for (int i = uMore; i < 72 + uMore; i++) {
    vec3 r = chance(ivec3(i, 7, 91));
    float many = 3.0 * pow(1.055, float(i)), a = (r.x + r.y - 1.0) * 1.9 + 0.45;
    // Whole numbers of waves, so that the sides of the picture fit.
    vec2 k = floor(vec2(cos(a), sin(a)) * many + 0.5);
    float part = 0.42 / pow(length(k), 1.16), at = dot(k, uv) * 6.2831853 + r.z * 6.2831853 + 0.9 * sin(6.2831853 * (uv.y * 2.0 + r.x) + r.y * 6.0), s = 0.5 + 0.5 * sin(at);
    sum += part * s * s;
    slope += k * 6.2831853 * part * s * cos(at);
  }
  wave = vec4(clamp(slope * 0.055 + 0.5, 0.0, 1.0), clamp(sum * 0.55, 0.0, 1.0), 1.0);
}
`;

/** The air: how bright it is in a direction, seen from the ground (lands.ts, \`airAt\`, is the same for the planets). */
const AIR = `
uniform vec3 uSun;
uniform vec3 uHole;
uniform vec3 uZenith;
uniform vec3 uLow;
uniform vec3 uShine;
uniform vec4 uAir;
vec3 airLight(vec3 d) {
  float low = exp(-max(d.y, 0.0) * uAir.y), s = max(dot(d, uSun), 0.0);
  float side = 0.5 + 0.5 * dot(d.xz, uSun.xz) / max(length(d.xz) * length(uSun.xz), 1e-4);
  vec3 c = mix(uZenith, uLow, low) * (0.45 + 0.75 * side * side);
  return c + uShine * (0.03 * pow(s, 5.0) + 0.1 * pow(s, 40.0)) * (0.35 + 0.65 * low) * uAir.z;
}
`;

/** The sky over the ground: its air, high clouds in the light of the sun, and the bow of the rings. Space shines through it. */
export const HEAVEN = `
${FILM}
${CHANCE}
${AIR}
uniform mat3 uLook;
uniform vec2 uWide;
uniform vec2 uPart;
uniform vec4 uOwn;
uniform vec3 uEye;
uniform vec4 uBow;
uniform sampler2D uWisps;
uniform sampler2D uBand;
/** 0: the air and the rings, behind the planets; 1: the clouds and the haze, before them. */
uniform float uBefore;
out vec4 color;
void main() {
  vec2 v = (gl_FragCoord.xy / uPart * 2.0 - 1.0) * uWide;
  vec3 d = normalize(uLook * vec3(v, -1.0));
  float up = max(d.y, 0.0), low = exp(-up * uAir.y);
  vec3 air = airLight(d);
  float hide = uAir.x + (1.0 - uAir.x) * low * (uAir.x > 0.0 ? 1.0 : 0.3);
  if (uBefore > 0.5) {
    float haze = 0.85 * exp(-up * uAir.y * 3.0) * step(0.001, uAir.x) * smoothstep(-0.2, 0.0, d.y);
    vec3 c = air;
    // High clouds on a flat ceiling: brighter where the sun comes through their thin edges.
    if (uOwn.y > 0.0 && d.y > 0.004) {
      vec2 to = d.xz / (d.y + 0.045) * 0.16 + uEye.xz * 0.00002 + uOwn.w;
      vec2 flow = vec2(0.0016, 0.0007) * uOwn.z, sunny = normalize(uSun.xz) * 0.012;
      vec4 a = texture(uWisps, to * vec2(0.55, 0.9) + flow), b = texture(uWisps, to * 2.3 - flow * 1.6 + (a.rg - 0.5) * 0.2);
      float body = a.r * 0.62 + b.g * 0.46, next = texture(uWisps, (to + sunny) * vec2(0.55, 0.9) + flow).r * 0.62 + texture(uWisps, (to + sunny) * 2.3 - flow * 1.6 + (a.rg - 0.5) * 0.2).g * 0.46;
      float thick = smoothstep(mix(0.72, 0.42, uOwn.y), 0.92, body) * smoothstep(0.004, 0.07, d.y), lit = clamp(0.5 + (body - next) * 6.0, 0.0, 1.0);
      float s = max(dot(d, uSun), 0.0);
      vec3 cloud = mix(uZenith * 0.7 + uLow * 0.2, uLow * 0.55 + uShine * 0.075, lit) + uShine * (0.05 * pow(s, 4.0) + 0.22 * pow(s, 30.0)) * (1.0 - thick * 0.75);
      c = mix(c, mix(cloud, air, low * 0.75), thick * 0.9);
      // Before the black hole they are thin.
      haze = max(haze, thick * 0.9 * (1.0 - 0.6 * smoothstep(0.985, 0.996, dot(d, uHole))));
    }
    color = vec4(film(c), 1.0) * haze * uOwn.x;
    return;
  }
  // The black hole and what glows round it are brighter than the air before them.
  hide *= 1.0 - 0.72 * smoothstep(0.93, 0.995, dot(d, uHole));
  vec3 c = air;
  // The rings: from here to the plane they lie in, as far out as that is.
  if (uBow.w > 0.0) {
    float t = -dot(vec3(0.0, 1.0, 0.0), uBow.xyz) / dot(d, uBow.xyz);
    vec3 at = vec3(0.0, 1.0, 0.0) + d * t;
    float out_ = (length(at) - 1.32) / 0.95;
    if (t > 0.0 && out_ > 0.0 && out_ < 1.0) {
      vec4 ring = texture(uBand, vec2(out_, 0.5));
      // The planet's own shadow lies on them.
      float along = dot(at, uSun), beside = length(at - along * uSun), dark = along < 0.0 ? smoothstep(0.97, 1.03, beside) : 1.0;
      float a = ring.a * (1.0 - hide * 0.62) * 0.85;
      c = mix(c, ring.rgb * (uShine * 0.16 + 0.04) * mix(0.12, 1.0, dark) + air * 0.6, a);
      hide = max(hide, a);
    }
  }
  float off = acos(clamp(dot(d, uSun), -1.0, 1.0));
  c += uShine * (smoothstep(0.0265, 0.017, off) * 3.0 + 0.00016 / (off * off + 0.0009)) * (1.0 - 0.35 * (1.0 - low) * step(0.5, hide));
  if (uAir.x <= 0.0) hide = max(hide, smoothstep(0.1, 0.02, off));
  color = vec4((film(c) + (chance(ivec3(gl_FragCoord.xy, 5)).x - 0.5) / 255.0) * hide, hide) * uOwn.x;
}
`;

/** The ground as a net that lies round us: fine near by, wider the further out, so that it is as fine on the screen everywhere. */
export const GROUND_AT = `
uniform sampler2D uHigh;
uniform vec4 uNet;
uniform vec4 uFan;
uniform vec3 uEye;
uniform mat3 uLook;
uniform vec4 uSize;
uniform vec2 uWide;
uniform vec4 uWave;
out vec3 vAt;
/** How far off, how much higher the water stands because of the great wave, and how near the head of the wave that is (1: on it). */
out vec3 vHow;
void main() {
  float col = float(gl_VertexID / 2), row = float(gl_InstanceID + gl_VertexID % 2);
  float a = uFan.x + (col / uNet.x * 2.0 - 1.0) * uFan.y, d = uNet.z * pow(uNet.w / uNet.z, row / uNet.y);
  vec2 p = uEye.xz - d * vec2(sin(a), cos(a));
  float wide = d * max(2.0 * uFan.y / uNet.x, log(uNet.w / uNet.z) / uNet.y);
  float h = textureLod(uHigh, p / uSize.x, log2(max(wide / uFan.z, 1.0))).r * uSize.y, wall = 0.0, top = 0.0;
  if (uSize.z > 0.0) {
    // The great wave: a wall of water that comes from far away, never here.
    if (uWave.w > 0.0) {
      float far = -dot(p - uEye.xz, vec2(sin(uWave.x), cos(uWave.x))) - uWave.y, side = dot(p - uEye.xz, vec2(cos(uWave.x), -sin(uWave.x)));
      far += 300.0 * sin(side * 0.0006 + 1.0) + 110.0 * sin(side * 0.0021) + 40.0 * sin(side * 0.0067 + 0.7);
      top = exp(-far * far / (far > 0.0 ? 2.4e6 : 1.3e5));
      wall = uWave.w * top * (0.74 + 0.16 * sin(side * 0.0009 + 2.0) + 0.07 * sin(side * 0.0031) + 0.03 * sin(side * 0.011));
    }
    h = max(h, uSize.z * uSize.y + wall);
  }
  vAt = vec3(p.x, h, p.y);
  vHow = vec3(d, wall, top);
  vec3 v = vec3(p.x - uEye.x, h - uEye.y - d * d / (2.0 * uFan.w), p.y - uEye.z) * uLook;
  gl_Position = vec4(v.xy / uWide, (2.0 * log2(max(1e-5, 1.0 - v.z)) / log2(1.0 + uNet.w * 1.2) - 1.0) * -v.z, -v.z);
}
`;
export const GROUND_IN = `
in vec3 vAt;
in vec3 vHow;
${FILM}
${CHANCE}
${AIR}
uniform sampler2D uHigh;
uniform sampler2D uFall;
uniform sampler2D uGrain;
uniform sampler2D uWisps;
uniform sampler2D uCrag;
uniform sampler2D uWaves;
uniform vec3 uEye;
uniform vec4 uSize;
uniform vec4 uSkin;
uniform vec4 uMist;
uniform vec3 uGround[5];
uniform vec4 uWave;
uniform float uForm;
out vec4 color;
vec3 ramp(float t) {
  t = clamp(t, 0.0, 1.0) * 4.0;
  int i = int(min(floor(t), 3.0));
  return mix(uGround[i], uGround[i + 1], smoothstep(0.0, 1.0, t - float(i)));
}
/** Rock, laid on from three sides: which way it leans; and how dark it is in its cracks. */
vec4 crag(vec3 p, vec3 side) {
  vec4 a = texture(uCrag, p.zy), b = texture(uCrag, p.xz + 0.31), c = texture(uCrag, p.xy + 0.67);
  a.xy -= 0.5; b.xy -= 0.5; c.xy -= 0.5;
  return vec4(vec3(0.0, a.yx) * side.x + vec3(b.x, 0.0, b.y) * side.y + vec3(c.xy, 0.0) * side.z, a.a * side.x + b.a * side.y + c.a * side.z);
}
void main() {
  vec3 rel = vAt - uEye;
  float far = length(rel);
  vec3 d = rel / far;
  vec2 uv = vAt.xz / uSize.x;
  vec4 f = texture(uFall, uv, uForm > 5.5 && uForm < 6.5 ? 2.6 : 0.0);
  vec3 n = vec3(f.x * 2.0 - 1.0, 0.0, f.y * 2.0 - 1.0);
  n.y = sqrt(max(0.03, 1.0 - dot(n, n)));
  n = normalize(n);
  float sunny = f.z, open = f.w, steep = 1.0 - n.y, high = vAt.y / uSize.y;
  // From the side for walls, from above for the rest.
  vec3 side = pow(abs(n), vec3(3.0));
  side /= side.x + side.y + side.z;
  vec4 g1 = texture(uGrain, vAt.xz / 9.0) * side.y + texture(uGrain, vAt.zy / 9.0) * side.x + texture(uGrain, vAt.xy / 9.0) * side.z;
  vec4 g2 = texture(uGrain, vAt.xz / 67.0 + 0.37) * side.y + texture(uGrain, vAt.zy / 67.0) * side.x + texture(uGrain, vAt.xy / 67.0) * side.z;
  vec4 g3 = texture(uGrain, vAt.xz / 530.0 + 0.71);
  float s = max(dot(d, uSun), 0.0);
  vec3 sky = airLight(vec3(0.0, 1.0, 0.0)) * 0.75 + airLight(normalize(vec3(n.x, 0.25, n.z))) * 0.55 + 0.004, c;
  vec3 fire = vec3(0.95, 0.4, 0.14) * 0.055;
  float sea = uSize.z * uSize.y, wet = uSize.z > 0.0 && vAt.y <= sea + vHow.y + 0.02 && texture(uHigh, uv).r * uSize.y < sea + vHow.y ? 1.0 : 0.0;
  if (uForm > 5.5 && uForm < 6.5) {
    // Clouds: light goes into them and comes out again, most where they are thin.
    // Their skin is torn into tufts, which move very slowly.
    vec4 w1 = texture(uWisps, vAt.xz / 1500.0 + vec2(uWave.z * 0.0008, vAt.y / 1300.0)), w2 = texture(uWisps, vAt.xz / 420.0 + (w1.rg - 0.5) * 0.3 + vec2(vAt.y / 500.0, uWave.z * 0.0014));
    float tuft = w1.r * 0.6 + w2.g * 0.5, tall = smoothstep(0.1, 0.7, high);
    n = normalize(n + vec3(w1.g - 0.5, 0.0, w1.b - 0.5) * 1.1 + vec3(w2.r - 0.5, 0.0, w2.b - 0.5) * 0.9);
    float wrap = clamp(dot(n, uSun) * 0.55 + 0.45, 0.0, 1.0), soft = mix(0.22, 1.0, sunny) * wrap;
    vec3 body = mix(uGround[3], vec3(0.93), 0.45 + 0.4 * tall) * (0.72 + 0.5 * tuft);
    c = body * (uShine * (0.2 * soft + 0.05 * pow(open, 2.0)) + sky * (0.4 + 0.7 * open)) * (0.7 + 0.4 * tall);
    c += uShine * 0.09 * pow(s, 6.0) * smoothstep(0.5, 1.0, 1.0 - max(0.0, dot(n, -d))) * mix(0.3, 1.0, sunny);
  } else if (wet > 0.5) {
    // Water: it shows the sky, and the sun in thousands of pieces.
    float t = uWave.z, deep = sea + vHow.y - texture(uHigh, uv).r * uSize.y, calm = 1.0 / (1.0 + far * 0.0006);
    vec2 a = (texture(uWaves, vAt.xz / 61.0 + vec2(t * 0.022, t * 0.009)).xy + texture(uWaves, vAt.xz / 23.0 - vec2(t * 0.03, -t * 0.017)).xy - 1.0) * 1.5;
    vec2 b = (texture(uWaves, vAt.xz / 430.0 + vec2(t * 0.006, t * 0.002)).xy + texture(uWaves, vAt.zx / 1700.0 + vec2(t * 0.002, -t * 0.001)).xy - 1.0) * 1.3;
    vec3 up = vec3(0.0, 1.0, 0.0);
    if (vHow.y > 0.5) { vec3 k = cross(dFdy(vAt), dFdx(vAt)); up = normalize(k * sign(k.y + 1e-6)); }
    vec3 w = normalize(up + vec3(a.x + b.x * 1.2, 0.0, a.y + b.y * 1.2) * (0.3 * calm + 0.05));
    vec3 r = reflect(d, w);
    r.y = abs(r.y) + 0.01;
    r = normalize(r);
    float back_ = 0.02 + 0.98 * pow(1.0 - clamp(dot(w, -d), 0.0, 1.0), 5.0), rs = max(dot(r, uSun), 0.0);
    vec3 in_ = mix(uGround[1] * 0.5, uGround[0] * 0.55, smoothstep(0.5, 26.0, deep)) * (sky * 1.3 + uShine * 0.07 * sunny);
    // Light comes through the great wave where it is thin, near its head.
    if (vHow.y > 0.5) in_ += vec3(0.05, 0.2, 0.2) * uShine * (0.012 + 0.05 * smoothstep(0.35, 1.0, vHow.z)) * smoothstep(20.0, 240.0, vHow.y);
    c = mix(in_, airLight(r), back_) + uShine * (0.9 * pow(rs, 420.0) + 0.14 * pow(rs, 50.0)) * sunny;
    // The black hole in it, as a red path.
    c += vec3(1.0, 0.42, 0.14) * 0.34 * pow(max(dot(r, uHole), 0.0), 90.0);
    // White where it is shallow, and on the head of the great wave.
    float foam = smoothstep(2.2, 0.0, deep) * smoothstep(0.42, 0.75, texture(uWisps, vAt.xz / 90.0 + t * 0.004).r + 0.2 * a.x);
    if (vHow.y > 20.0) {
      // It breaks on the head, and is drawn out into long threads down the wall.
      float along = dot(vAt.xz, vec2(cos(uWave.x), -sin(uWave.x)));
      float thread = texture(uWisps, vec2(along / 1300.0, vAt.y / 5200.0 - t * 0.0016)).r * 0.5 + texture(uWisps, vec2(along / 330.0, vAt.y / 2100.0 - t * 0.004)).g * 0.4 + texture(uWisps, vec2(along / 90.0, vAt.y / 700.0 - t * 0.008)).b * 0.2;
      // Here it breaks already, there not yet.
      float breaks = texture(uWisps, vec2(along / 9000.0 + 0.2, 0.37 + t * 0.0004)).r * 0.6 + texture(uWisps, vec2(along / 2600.0, 0.71)).g * 0.5;
      float from = mix(1.0, mix(0.62, 0.2, smoothstep(0.38, 0.72, breaks)), smoothstep(0.35, 1.0, vHow.z));
      foam = max(foam, smoothstep(from, from + 0.4, thread) * (0.35 + 0.5 * vHow.z));
    }
    c = mix(c, (sky * 0.9 + uShine * 0.16 * sunny) * vec3(0.86, 0.92, 0.95), foam * 0.85);
  } else {
    // Sand and snow are smooth; stones are not.
    float fine = 1.0 / (1.0 + far / 700.0), sand = uForm > 0.5 && uForm < 1.5 ? 1.0 : 0.0, rough = mix(1.0, 0.12, max(sand, uSkin.x * smoothstep(0.3, 0.12, steep) * 0.85));
    n = normalize(n + vec3((g1.x - 0.5) * 0.7 * fine + (g2.x - 0.5) * 0.95 + (g3.x - 0.5) * 0.8, 0.0, (g1.y - 0.5) * 0.7 * fine + (g2.y - 0.5) * 0.95 + (g3.y - 0.5) * 0.8) * rough);
    if (sand > 0.5) {
      // What the wind draws in the sand.
      vec2 wind = normalize(vec2(0.91, 0.41)), along = vec2(dot(vAt.xz, wind), dot(vAt.xz, vec2(-wind.y, wind.x)));
      float bend = g2.w * 2.2 + g3.w * 5.0, wave = sin(along.x * 1.9 + bend * 6.0 + along.y * 0.12) + 0.6 * sin(along.x * 0.61 + bend * 4.0 - along.y * 0.05);
      n = normalize(n + vec3(wind.x, 0.0, wind.y) * wave * (0.1 * smoothstep(420.0, 40.0, far) + 0.03 * smoothstep(1500.0, 300.0, far)));
    }
    // Where there is a sea, the first two colours are its water.
    float land = uSize.z > 0.0 ? 0.47 : 0.0, t = 0.16 + 0.62 * high + ((g3.w - 0.5) * 0.5 + (g2.w - 0.5) * 0.3 + (g1.b - 0.5) * 0.35 * fine) * mix(rough, 1.0, 0.18);
    t = mix(t, 1.0, land);
    vec3 flat_ = ramp(t), rock = land > 0.0 ? mix(ramp(0.5), ramp(0.78), g3.b) * vec3(0.52, 0.5, 0.52) * (0.5 + g2.b) : ramp(t * 0.42 + 0.04) * (0.6 + 0.8 * g2.b);
    // Bare rock has less of the colour of its planet, and darker and lighter beds.
    rock = mix(rock, vec3(dot(rock, vec3(0.3, 0.55, 0.15))) * vec3(1.12, 1.0, 0.88), 0.5) * (0.75 + 0.6 * g3.w);
    // The layers of the rock, seen on its walls.
    if (uSkin.y > 0.0) {
      float at = vAt.y / 23.0 + g3.b * 1.6 + g2.b * 0.35, bands = texture(uWisps, vec2(at * 0.043, 0.31)).g;
      rock = mix(rock, ramp(bands * 1.3 - 0.12) * (0.55 + 0.7 * g2.b), uSkin.y);
    }
    float bare = smoothstep(0.03, 0.42, steep + (g2.b - 0.5) * 0.3 + (g3.b - 0.5) * 0.16 + (g1.b - 0.5) * 0.12 * fine);
    vec3 skin = mix(flat_, rock, bare);
    float snow = uSkin.x * smoothstep(0.34, 0.14, steep + (g2.b - 0.5) * 0.18) * smoothstep(0.62 - 0.62 * uSkin.x, 0.8 - 0.45 * uSkin.x, high + (g3.b - 0.5) * 0.35);
    skin = mix(skin, uGround[4] * vec3(0.96, 0.99, 1.04), snow);
    // Rock is broken, from blocks as large as a house to edges as fine as a hand.
    float hard = (1.0 - sand * 0.85) * (1.0 - snow * 0.75) * mix(0.42, 1.0, bare), near = smoothstep(900.0, 90.0, far);
    vec4 k1 = near > 0.0 ? crag(vAt / 21.0, side) : vec4(0.0, 0.0, 0.0, 0.62), k2 = crag(vAt.zxy.yzx / 118.0, side), k3 = crag(vAt / 640.0 + 0.2, side);
    n = normalize(n + (k1.xyz * 1.1 * near + k2.xyz * 1.5 + k3.xyz * 1.5) * hard);
    float gap = mix(1.0, clamp(mix(0.62, k1.a, near) * 1.35, 0.25, 1.2) * clamp(k2.a * 1.5, 0.3, 1.25) * clamp(k3.a * 1.4, 0.45, 1.2), hard);
    skin *= mix(1.0, 0.72 + 0.45 * k2.a, hard);
    if (sea > 0.0) skin *= mix(0.42, 1.0, smoothstep(0.0, 9.0, vAt.y - sea));
    float day = max(dot(n, uSun), 0.0) * sunny * mix(1.0, min(1.0, 0.35 + gap * 0.75), hard), crack = mix(1.0, mix(0.4, 1.1, smoothstep(0.2, 0.65, g1.b * 0.4 * fine + g2.b * mix(0.6, 1.0, 1.0 - fine))), rough) * gap;
    // In the shade the bright side of the sky still draws its shape.
    crack *= mix(1.0, 0.42 + 0.95 * max(dot(n, normalize(vec3(uSun.x, 0.5, uSun.z))), 0.0), step(0.001, uAir.x));
    float bounce = max(0.0, dot(n, normalize(vec3(-uSun.x, 0.35, -uSun.z))));
    c = skin * (uShine * 0.31 * day + (sky * (0.55 + 0.45 * n.y) + uShine * 0.012 * bounce + fire * max(dot(n, uHole), 0.0)) * open * crack);
    // Ice and snow glitter, and let some light through.
    if (uSkin.x > 0.6) c += uShine * snow * sunny * (0.035 * pow(max(dot(reflect(d, n), uSun), 0.0), 12.0) + 0.5 * step(0.985, g1.b * g2.b * 2.6) * fine) + vec3(0.02, 0.055, 0.075) * (1.0 - open) * uSkin.x;
    // Fire in the cracks.
    if (uSkin.z > 0.0) {
      float hot = smoothstep(0.175, 0.1, high) * (0.7 + 0.6 * texture(uWisps, vAt.xz / 700.0 + uWave.z * 0.003).r);
      c = mix(c, c * 0.25, smoothstep(0.0, 0.4, hot)) + mix(vec3(1.4, 0.13, 0.015), vec3(3.6, 1.35, 0.3), smoothstep(0.55, 1.1, hot)) * smoothstep(0.05, 0.9, hot) * uSkin.z;
      c += (skin + 0.02) * vec3(1.6, 0.26, 0.05) * smoothstep(0.26, 0.14, high) * 0.7 * uSkin.z;
    }
  }
  // The air before it: thicker low down, and of the colour that the sky has there.
  vec3 flatly = normalize(vec3(d.x, max(d.y, 0.012), d.z));
  float x = clamp(rel.y / uMist.y, -12.0, 12.0), over = uMist.x * 0.00042 * exp(min(uMist.z - uEye.y / uMist.y, 3.0)) * far * (abs(x) < 0.02 ? 1.0 - 0.5 * x : (1.0 - exp(-x)) / x);
  // Between the heaps of a sea of clouds there is no ground: only more haze.
  if (uForm > 5.5 && uForm < 6.5) over += 1.4 * smoothstep(0.42, 0.1, high) * smoothstep(100.0, 2600.0, far);
  float wisp = 0.55 + 0.9 * texture(uWisps, vAt.xz / 5200.0 + vec2(uWave.z * 0.0006, 0.0)).r;
  float hide = 1.0 - exp(-pow(far / uMist.w, 1.35) - max(over, 0.0) * wisp);
  vec3 air = airLight(flatly);
  if (uAir.x > 0.0) c = mix(c, air, hide);
  color = vec4(film(c) + (chance(ivec3(gl_FragCoord.xy, 9)).x - 0.5) / 255.0, 1.0);
}
`;
/** The finished ground over the sky and the planets; drawn out along the way it goes while the camera turns, as on film. */
export const LAY = `
uniform sampler2D uPicture;
uniform vec2 uPart;
uniform vec2 uWide;
uniform float uShow;
uniform float uFast;
uniform mat3 uTurned;
out vec4 color;
void main() {
  vec2 uv = gl_FragCoord.xy / uPart;
  if (uFast < 0.5) { color = texture(uPicture, uv) * uShow; return; }
  vec2 v = (uv * 2.0 - 1.0) * uWide;
  vec3 before = uTurned * vec3(v, -1.0);
  vec2 run = (before.xy / max(-before.z, 0.3) - v) / uWide * 0.5;
  run *= min(1.0, 0.1 / max(length(run), 1e-5));
  float jump = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  color = vec4(0.0);
  for (int i = 0; i < 10; i++) color += texture(uPicture, uv + run * ((float(i) + jump) / 10.0 - 0.5));
  color *= uShow / 10.0;
}
`;
/** As a lens does it: darker towards the corners, and a little darker where the words stand. */
export const SHADE = `
uniform vec2 uPart;
uniform vec4 uOwn;
out vec4 color;
void main() {
  vec2 q = gl_FragCoord.xy / uPart * 2.0 - 1.0;
  float side = uOwn.y == 0.0 ? smoothstep(0.35, -0.5, q.y) : smoothstep(-0.25, 0.75, q.x * uOwn.y) * (0.75 + 0.25 * smoothstep(1.2, 0.0, abs(q.y)));
  color = vec4(0.0, 0.0, 0.008, 1.0) * uOwn.x * clamp(0.26 * smoothstep(0.55, 1.9, dot(q, q)) + uOwn.z * side, 0.0, 0.8);
}
`;

/** The clouds one falls through between space and the ground: heap after heap comes out of the middle and goes by, lit from the side of the sun. */
export const RUSH = `
${FILM}
${CHANCE}
uniform sampler2D uWisps;
uniform vec2 uPart;
uniform vec4 uOwn;
uniform vec3 uLight;
uniform vec3 uHot;
out vec4 color;
/** What is near goes by so fast that its small parts are not seen: it is softer. */
float heap(vec2 at, float soft) {
  vec4 w = texture(uWisps, at, soft), x = texture(uWisps, at * 2.9 + (w.gb - 0.5) * 0.24, soft), y = texture(uWisps, at * 7.3 + x.rg * 0.1, soft);
  return w.r * 0.62 + x.g * 0.34 + y.b * 0.13;
}
void main() {
  vec2 v = (gl_FragCoord.xy * 2.0 - uPart) / uPart.y;
  float r = length(v), jump = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  // Far ones first: each comes nearer, and is drawn out along the way it goes.
  float run = uOwn.y * 5.0, near = fract(run);
  int gone = int(floor(run));
  vec3 c = uLight * (0.5 + 0.25 * exp(-r * r * 2.0)) + uHot * 0.5 * exp(-r * 1.6);
  float all = 0.0;
  for (int j = 0; j < 5; j++) {
    float u = (float(j) + near) / 5.0, size = 0.36 / (0.12 + 3.4 * u * u), see = smoothstep(0.0, 0.3, u) * smoothstep(1.0, 0.78, u);
    int id = j - gone;
    vec2 off = chance(ivec3(id + 1000, 5, 9)).xy, at = v * size * (1.0 + (jump - 0.5) * 0.07 * u) + off, sunny = vec2(-0.03, 0.045) * size;
    float soft = 0.4 + 2.2 * u, h = heap(at, soft), body = smoothstep(0.42, 0.72, h), lit = clamp(0.55 + (h - heap(at + sunny, soft)) * 5.0, 0.0, 1.3);
    vec3 own = uLight * mix(0.26, 1.35, lit) * (0.85 + 0.3 * u) + uHot * (0.35 + 0.5 * u) * exp(-r * 0.9);
    c = mix(c, own, body * see * 0.94);
    all = max(all, body * see);
  }
  float thick = clamp(uOwn.x * (0.5 + 0.6 * all) + (uOwn.x - 0.45) * 1.2, 0.0, 1.0);
  color = vec4(film(c) + (chance(ivec3(gl_FragCoord.xy, 5)).x - 0.5) / 255.0, 1.0) * thick;
}
`;
