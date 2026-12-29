// How the galaxy's planets are made (HEIGHT, then GROUND, FACING and COVER: once for each, maps of its colours, its
// relief and its clouds). Written for WebGL 2; planets.ts runs them, globe-shaders.ts draws the planet from the maps.
import { CHANCE } from "./card";

/** What both steps begin with: the numbers of a world, and smooth chance in space. */
const WORLD = `
uniform float uFace;
uniform float uSide;
uniform vec4 uLand;
uniform vec4 uHoles;
uniform vec4 uSea;
uniform vec2 uRelief;
uniform vec4 uRock;
/* Always 0, but the card cannot know: else it writes every round of every loop out, and stops the page for half a second to do so. */
uniform int uMore;
${CHANCE}
const mat3 TURNED = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
vec3 lean(ivec3 c) { return chance(c) * 2.0 - 1.0; }
/* Smooth chance in space, and how it slopes. */
vec4 hill(vec3 x) {
  ivec3 p = ivec3(floor(x));
  vec3 w = fract(x);
  vec3 u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0), du = 30.0 * w * w * (w * (w - 2.0) + 1.0);
  vec3 ga = lean(p), gb = lean(p + ivec3(1, 0, 0)), gc = lean(p + ivec3(0, 1, 0)), gd = lean(p + ivec3(1, 1, 0));
  vec3 ge = lean(p + ivec3(0, 0, 1)), gf = lean(p + ivec3(1, 0, 1)), gg = lean(p + ivec3(0, 1, 1)), gh = lean(p + ivec3(1, 1, 1));
  float va = dot(ga, w), vb = dot(gb, w - vec3(1, 0, 0)), vc = dot(gc, w - vec3(0, 1, 0)), vd = dot(gd, w - vec3(1, 1, 0));
  float ve = dot(ge, w - vec3(0, 0, 1)), vf = dot(gf, w - vec3(1, 0, 1)), vg = dot(gg, w - vec3(0, 1, 1)), vh = dot(gh, w - vec3(1, 1, 1));
  float k = -va + vb + vc - vd + ve - vf - vg + vh;
  return vec4(
    va + u.x * (vb - va) + u.y * (vc - va) + u.z * (ve - va) + u.x * u.y * (va - vb - vc + vd) + u.y * u.z * (va - vc - ve + vg) + u.z * u.x * (va - vb - ve + vf) + k * u.x * u.y * u.z,
    ga + u.x * (gb - ga) + u.y * (gc - ga) + u.z * (ge - ga) + u.x * u.y * (ga - gb - gc + gd) + u.y * u.z * (ga - gc - ge + gg) + u.z * u.x * (ga - gb - ge + gf) + (-ga + gb + gc - gd + ge - gf - gg + gh) * u.x * u.y * u.z
      + du * (vec3(vb, vc, ve) - va + u.yzx * vec3(va - vb - vc + vd, va - vc - ve + vg, va - vb - ve + vf) + u.zxy * vec3(va - vb - ve + vf, va - vb - vc + vd, va - vc - ve + vg) + u.yzx * u.zxy * k));
}
/* Many of them, each half as large: clouds and lands. */
float lands(vec3 p, int n) {
  float sum = 0.0, part = 0.5;
  for (int i = uMore; i < n; i++) { sum += part * hill(p).x; part *= 0.5; p = TURNED * p * 2.03; }
  return sum;
}
/* The same, but the small ones count for more: coasts, and all that is torn. */
float torn(vec3 p, int n) {
  float sum = 0.0, part = 0.42;
  for (int i = uMore; i < n; i++) { sum += part * hill(p).x; part *= 0.62; p = TURNED * p * 2.03; }
  return sum;
}
/* The seed of this world, as a place in chance. */
vec3 own() { return uRelief.y * vec3(1.0, 1.7, 2.3); }
/* Turned round this axis. */
vec3 round_(vec3 v, vec3 axis, float a) { float c = cos(a), s = sin(a); return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c); }
/* A place on the globe: how far north, and how far round. */
vec3 spot(float north, float east) { return vec3(sqrt(max(1.0 - north * north, 0.0)) * vec2(cos(east), sin(east)), north).xzy; }
/* Where this point of the cube's side is on the planet. */
vec3 where(vec2 beside) {
  vec2 uv = (gl_FragCoord.xy + beside) / uSide * 2.0 - 1.0;
  int f = int(uFace);
  return normalize(f == 0 ? vec3(1.0, -uv.y, -uv.x) : f == 1 ? vec3(-1.0, -uv.y, uv.x) : f == 2 ? vec3(uv.x, 1.0, uv.y) : f == 3 ? vec3(uv.x, -1.0, -uv.y) : f == 4 ? vec3(uv, 1.0) * vec3(1, -1, 1) : vec3(-uv.x, -uv.y, -1.0));
}
`;

/** The first step, one side of the cube that is wrapped round a planet: how high its ground is, and what is there. */
export const HEIGHT = `${WORLD}
out vec4 high;
/* Mountains that water has run down: where it is steep already, less is added. */
float worn(vec3 p, int n) {
  float sum = 0.0, part = 0.5;
  vec3 slope = vec3(0.0);
  for (int i = uMore; i < n; i++) { vec4 v = hill(p); slope += v.yzw * 0.75; sum += part * v.x / (1.0 + dot(slope, slope)); part *= 0.54; p = TURNED * p * 1.97; }
  return sum;
}
/* Ranges with sharp ridges, and valleys between them that branch. */
float ridges(vec3 p, int n) {
  float sum = 0.0, part = 0.5, before = 1.0;
  for (int i = uMore; i < n; i++) { float v = 1.0 - abs(hill(p).x) * 2.1; v = v * v * before; sum += part * v; before = clamp(v * 1.5, 0.0, 1.0); part *= 0.52; p = TURNED * p * 2.07; }
  return sum;
}
/*
 * Craters, from great to small, many more of the small ones, as they are on the moon: a round bowl when it is small, a
 * flat floor with a hill in the middle when it is great; a sharp edge, and what was thrown out round it. The old ones are
 * worn down. "few": where the ground is young there are few.
 */
float holes(vec3 n, float few) {
  float sum = 0.0, often = uHoles.y, deep = 1.0;
  for (int k = uMore; k < 6; k++) {
    vec3 from = own() + float(k) * 3.7, x = n * often + from;
    ivec3 c = ivec3(floor(x));
    float bent = hill(x * 2.3).x * 0.16 + hill(x * 6.1).x * 0.07;
    for (int i = uMore; i < 27; i++) {
      ivec3 to = c + ivec3(i % 3, (i / 3) % 3, i / 9) - 1;
      // Only those that lie at the ground.
      if (abs(length(vec3(to) + 0.5 - from) - often) > 1.25) continue;
      vec3 b = chance(to + k * 97 + 511);
      if (b.x > uHoles.x * mix(1.0, k < 2 ? 0.12 : 0.4, few)) continue;
      vec3 a = vec3(to) + chance(to + k * 97) - from;
      float size = mix(0.15, 0.44, b.y * b.y), far = length(a), off = far - often;
      if (abs(off) > size * 0.85) continue;
      size = sqrt(size * size - off * off);
      float d = length(n * often - a * (often / far)) / size + bent * (0.6 + 0.4 * b.z);
      if (d > 2.3) continue;
      float great = smoothstep(0.035, 0.1, size / often), old = mix(1.0, 0.22, b.z * b.z);
      float bowl = d < 1.0 ? mix((d * d - 1.0) * 0.62, -smoothstep(1.0, 0.7, d) * 0.36 + exp(-d * d * 34.0) * 0.2, great) : 0.0;
      float edge = exp(-pow((d - 1.0) * (d < 1.0 ? 8.0 : 4.6), 2.0)) * 0.3 + (d > 1.0 ? 0.09 * (1.0 - smoothstep(1.0, 2.2, d)) : 0.0);
      sum += (bowl + edge) * size * deep * old;
    }
    often *= 2.15;
    deep /= 2.15;
  }
  return sum;
}
/*
 * A giant of gas has no ground: its belts, and how the winds between them tear at one another. Every place is followed
 * back along the winds, and round the great storms, to where its cloud came from.
 */
float belts(vec3 n, out vec3 is) {
  float wild = uHoles.w, storm = 0.0;
  vec3 m = n;
  for (int i = uMore; i < 15; i++) {
    vec3 c = chance(ivec3(i, int(uRelief.y * 10.0), 5));
    bool great = i == 0;
    // The great one, a row of white ones, and small ones anywhere.
    float north = great ? -0.36 : i < 8 ? -0.6 + 0.035 * c.y : (c.y - 0.5) * 1.5, size = great ? 0.17 : i < 8 ? 0.045 + 0.02 * c.z : mix(0.02, 0.06, c.z * c.z);
    vec3 mid = spot(north, c.x * 6.2832), east = normalize(vec3(-mid.z, 0.0, mid.x)), up = cross(east, mid);
    if (dot(mid, n) < 0.3) continue;
    vec2 e = vec2(dot(n, east) / 1.75, dot(n - mid, up)) / size;
    float d = length(e);
    if (d > 3.2) continue;
    float a = (north < 0.0 ? 1.0 : -1.0) * (great ? 3.6 : 2.4) * exp(-d * d * 0.55), co = cos(a), si = sin(a);
    vec2 to = mat2(co, si, -si, co) * e - e;
    m += (east * to.x * 1.75 + up * to.y) * size * (0.4 + 0.6 * wild);
    float arm = sin(atan(e.y, e.x) * 2.0 + d * (great ? 11.0 : 8.0) * (north < 0.0 ? 1.0 : -1.0));
    storm += exp(-pow(d, 5.0)) * (great ? 1.0 : 0.5) * (0.86 + 0.14 * arm);
  }
  for (int s = uMore; s < 5; s++) {
    float f = 2.4 * pow(1.95, float(s));
    vec3 slope = hill(vec3(m.x, m.y * 1.9, m.z) * f + own() + float(s) * 17.0).yzw;
    vec3 flow = cross(m, slope) * (0.1 + 0.1 * wild) / pow(f, 1.12);
    flow.y *= min(1.0, 0.22 + 0.2 * float(s));
    m = normalize(m + flow);
  }
  float y = m.y, at = y * uHoles.z;
  float wide = 0.5 + 0.3 * sin(at * 3.1 + 1.6 * sin(at * 1.27 + uRelief.y)) + 1.1 * lands(vec3(uRelief.y, at * 1.3, 3.0), 4);
  float thread = lands(vec3(m.x * 2.1, y * 36.0, m.z * 2.1) + own(), 6), curl = lands(vec3(m.x * 8.0, y * 21.0, m.z * 8.0) - own(), 6);
  // Where two winds meet they roll up; in the middle of a belt the clouds are drawn out.
  float edge = 1.0 - smoothstep(0.0, 0.3, abs(wide - 0.5));
  // Thin threads, pulled out by the winds, and small towers that throw a little shadow.
  float pulled = 1.0 - abs(lands(vec3(m.x * 15.0, y * 52.0, m.z * 15.0) + own() * 2.0, 5)) * 5.2, tower = torn(m * 46.0 + own(), 4);
  curl += (pulled - 0.35) * (0.1 + 0.14 * edge) + tower * (0.12 + 0.3 * edge);
  is = vec3(thread, clamp(storm, 0.0, 1.0), curl);
  return clamp(wide + thread * 0.34 + curl * (0.18 + 0.42 * edge), 0.0, 1.0);
}
/* The height of the ground there; and what it is: how fine, sea or plain, and how deep in a crater or under the sea. */
float height(vec3 n, out vec3 is) {
  if (uHoles.z > 0.0) return belts(n, is);
  is = vec3(0.0);
  vec3 p = n * uLand.x + own();
  vec3 twist = uLand.y * vec3(lands(p * 1.1, 4), lands(p * 1.1 + 31.7, 4), lands(p * 1.1 + 77.1, 4));
  vec3 bent = p + twist * 1.3, near = p + twist * 0.12;
  float rough = uHoles.x > 0.0 ? mix(0.62, 0.2, uHoles.x) : 1.0;
  float h = 0.5 + (lands(bent * 1.25, 4) + rough * 0.13 * torn(near * 17.0 + 3.0, 7)) * 1.3;
  float where_ = lands(p * 0.95 + 40.0, 3) * 2.2 + (h - 0.5) * 0.9;
  float range = smoothstep(0.02, 0.4, where_), fine = lands(p * 11.0, 6);
  is.x = fine;
  // Seas of stone: what ran out of the ground once and filled what was low.
  float plain = 0.0;
  if (uRock.x > 0.0) {
    float level = uRock.x + 0.03 * lands(p * 2.2 + 9.0, 3), shore = level + 0.05 * torn(p * 6.0 + 21.0, 7);
    plain = smoothstep(shore + 0.03, shore - 0.015, h);
    h = level + (h - level) * mix(0.45, 0.05, plain);
    is.y = plain;
  }
  h += uLand.z * (range * (ridges(near * 2.3 + 5.0, 8) - 0.3) * 0.5 + (0.1 + 0.2 * range) * rough * worn(near * 3.1 + 25.0, 9)) * (1.0 - plain);
  h += uLand.w * fine * mix(0.06, 0.012, plain);
  if (uRock.y > 0.0) {
    // Canyons: a rift that breaks open and branches, with steps in its walls.
    float rift = abs(lands(near * 0.85 + 71.0, 3) + 0.16 * torn(near * 3.4 + 15.0, 7)), open_ = smoothstep(0.02, 0.26, lands(p * 0.7 + 13.0, 2) + 0.1) * uRock.y;
    float wall = 1.0 - smoothstep(0.0, 0.05 * open_ + 1e-4, rift);
    wall = mix(wall, floor(wall * 5.0 + 0.5) / 5.0, 0.4);
    h -= wall * 0.16 * open_;
    is.z -= wall * 0.5 * open_;
  }
  if (uSea.w > 0.0) {
    // Ice that breaks: long lines that cross, each with a raised edge on both sides.
    float lines = 0.0, edges = 0.0;
    for (int k = uMore; k < 4; k++) {
      float f = 1.3 * pow(1.9, float(k)), v = abs(lands(near * f + 13.0 * float(k + 1), 5)) * (24.0 + 5.0 * float(k)), much = pow(0.72, float(k));
      lines += max(1.0 - v, 0.0) * much;
      edges += exp(-pow((v - 1.5) * 1.6, 2.0)) * much;
    }
    is.z -= lines * 0.8 * uSea.w;
    h += (edges * 0.022 - lines * 0.05) * uSea.w;
  }
  if (uHoles.x > 0.0) {
    float pit = holes(n, plain);
    is.z += pit;
    h += pit * 0.62;
  }
  if (uSea.x > 0.0) {
    // Under the sea: how deep it is there.
    is.z = uSea.x - h;
    if (h < uSea.x) {
      is.y = smoothstep(uSea.x, uSea.x - 0.003, h);
      h = uSea.x;
    }
  }
  return h;
}
void main() {
  vec3 is;
  float h = height(where(vec2(0.0)), is);
  high = vec4(h, is);
}
`;

/** How the ground slopes: from the four points next to this one, and how far those really are. */
const SLOPE = `
precision highp samplerCube;
uniform samplerCube uHigh;
vec3 slope() {
  vec3 a1 = where(vec2(1.0, 0.0)), a2 = where(vec2(-1.0, 0.0)), b1 = where(vec2(0.0, 1.0)), b2 = where(vec2(0.0, -1.0)), a = a1 - a2, b = b1 - b2;
  float up = textureLod(uHigh, a1, 0.0).x - textureLod(uHigh, a2, 0.0).x, side = textureLod(uHigh, b1, 0.0).x - textureLod(uHigh, b2, 0.0).x;
  float aa = dot(a, a), ab = dot(a, b), bb = dot(b, b);
  return ((bb * up - ab * side) * a + (aa * side - ab * up) * b) / (aa * bb - ab * ab);
}
`;

/**
 * The second: its colours. Each step makes one picture only: a program that draws into several at once is made anew by
 * some cards when it is first used, and the page stands still for half a second.
 */
export const GROUND = `${WORLD}
${SLOPE}
uniform float uTowns;
uniform vec3 uGround[5];
out vec4 ground;
vec3 ramp(float t) {
  t = clamp(t, 0.0, 1.0) * 4.0;
  vec3 c = mix(uGround[0], uGround[1], clamp(t, 0.0, 1.0));
  c = mix(c, uGround[2], smoothstep(0.0, 1.0, t - 1.0));
  c = mix(c, uGround[3], smoothstep(0.0, 1.0, t - 2.0));
  return mix(c, uGround[4], smoothstep(0.0, 1.0, t - 3.0));
}
float grey(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
/* Young craters: what they threw out lies round them in bright rays. */
float rays(vec3 n) {
  float sum = 0.0;
  for (int k = uMore; k < 2; k++) {
    float often = k == 0 ? 1.9 : 3.9;
    vec3 from = own() * 0.7 + float(k) * 5.1, x = n * often + from;
    ivec3 c = ivec3(floor(x - 0.5));
    for (int i = uMore; i < 8; i++) {
      ivec3 to = c + ivec3(i & 1, (i >> 1) & 1, i >> 2);
      vec3 b = chance(to + 901 + k);
      if (b.x > 0.3) continue;
      vec3 a = vec3(to) + chance(to + 77 + k) - from, mid = normalize(a), o = n - mid;
      if (abs(length(a) - often) > 0.42) continue;
      float d = length(o) * often, size = 0.025 + 0.03 * b.y;
      vec3 east = normalize(cross(mid, vec3(0.31, 0.9, 0.2)));
      float turn = atan(dot(o, cross(mid, east)), dot(o, east));
      vec2 way = vec2(cos(turn), sin(turn));
      // How far they flew this way: a few long arms, the rest short; patches of dust and not lines.
      float arm = 0.5 + 1.5 * hill(vec3(way * 2.6, b.y * 40.0)).x + 0.7 * hill(vec3(way * 9.0, b.z * 40.0 + d * 2.0)).x, dust = 0.55 + 1.5 * lands(n * 38.0 + 7.0, 4);
      sum += (smoothstep(size * 2.4, size * 0.8, d) + smoothstep(0.08 + 0.42 * clamp(arm, 0.0, 1.0), size, d) * smoothstep(0.25, 0.75, arm) * clamp(dust, 0.0, 1.0) * 0.75) * (0.35 + 0.65 * b.z);
    }
  }
  return sum;
}
/* Dry or wet, warm or cold: what grows there, and where there is snow. "deep": how far under the sea. */
vec3 alive(vec3 n, vec3 p, float h, vec3 is, float steep, out float shine) {
  float lat = abs(n.y), tall = max(h - uSea.x, 0.0), tear = torn(p * 7.0 + 9.0, 7), wet = lands(p * 1.5 + 33.0, 6), deep = max(is.z, 0.0);
  float warm = 1.02 - lat * lat * 1.12 - tall * 1.5 + tear * 0.22 + wet * 0.12;
  // As here: rain at the middle and half way to the ends, deserts between.
  float rain = 0.5 + wet * 1.5 + tear * 0.35 - 0.36 * exp(-pow((lat - 0.4) / 0.16, 2.0)) + 0.22 * exp(-pow(lat / 0.17, 2.0)) - tall * 0.5 + 0.1 * smoothstep(0.05, 0.0, tall);
  vec3 sand = mix(uGround[3], uGround[4], 0.5) * vec3(1.2, 0.95, 0.68), red = sand * vec3(0.92, 0.66, 0.46), wood = uGround[2] * vec3(0.46, 0.62, 0.36), grass = mix(uGround[2], uGround[3], 0.5) * vec3(0.78, 0.86, 0.62);
  vec3 c = mix(sand, red, smoothstep(-0.05, 0.16, lands(p * 2.7 + 5.0, 5)));
  c = mix(c, grass, smoothstep(0.28, 0.46, rain));
  c = mix(c, wood, smoothstep(0.44, 0.62, rain));
  // Rivers, green in the dry land.
  float river = abs(torn(p * 2.6 + 57.0, 7)), low = smoothstep(0.16, 0.03, tall);
  c = mix(c, wood, (1.0 - smoothstep(0.004, 0.028, river)) * low * 0.7 * smoothstep(0.1, 0.3, warm));
  c = mix(c, uGround[0] * 1.5, (1.0 - smoothstep(0.0, 0.0035, river)) * low * 0.8);
  // Bare stone where it is steep or high, then what is cold.
  vec3 stone = mix(uGround[3], vec3(grey(uGround[3])), 0.55) * 0.62;
  c = mix(c, stone, clamp(smoothstep(0.9, 2.6, steep) * 0.75 + smoothstep(0.14, 0.3, tall + tear * 0.06) * 0.6, 0.0, 0.85));
  c = mix(c, stone * vec3(0.95, 0.96, 0.8), smoothstep(0.42, 0.26, warm) * 0.8);
  c *= 0.9 + is.x * 0.8 + tear * 0.5;
  float snow = smoothstep(0.24, 0.17, warm - 0.05 * steep * 0.2);
  // The sea: light over the shelves, then quickly deep and dark, with slow currents in it.
  float flow = lands(p * 2.0 + 2.2 * vec3(lands(p * 1.6, 4), lands(p * 1.6 + 7.0, 4), lands(p * 1.6 + 19.0, 4)), 6);
  vec3 water = mix(uGround[0], uGround[1], 0.16 + 0.5 * exp(-deep * 13.0) + flow * 0.3);
  water = mix(water, mix(uGround[1], vec3(0.1, 0.4, 0.4), 0.55), exp(-deep * 60.0) * (0.45 + 0.5 * smoothstep(0.3, 0.7, warm)));
  c = mix(c, water, is.y);
  shine = is.y;
  // Snow and ice; at sea it breaks into floes.
  float floes = smoothstep(0.0, 0.02, abs(torn(p * 9.0, 5)) - 0.006);
  float sea = smoothstep(0.985 - uSea.z * 0.9, 1.0 - uSea.z * 0.9, lat + tear * 0.1 + wet * 0.05) * mix(1.0, floes, 0.6) * step(0.001, uSea.z);
  float white = mix(snow * step(0.001, uSea.z), sea, is.y);
  c = mix(c, vec3(0.8, 0.86, 0.92) * (0.93 + is.x * 0.5), white);
  shine *= 1.0 - white * 0.9;
  return c;
}
/* Stone and dust: two grounds with a torn edge between them, dark plains, bright rays, and all that is steep is bare. */
vec3 bare(vec3 n, vec3 p, float h, vec3 is, float steep) {
  vec3 q = p * 1.35 + 61.0, off = vec3(lands(q, 4), lands(q + 17.0, 4), lands(q + 43.0, 4));
  float two = torn(q + off * 1.6, 10), fine = lands(p * 17.0 + 3.0, 6), wide = lands(p * 0.9 + 19.0, 3);
  float t = (h - 0.5) * 0.7 + 0.5 + fine * 0.22;
  vec3 dark = ramp(t * 0.62 + 0.06 + wide * 0.3), pale = ramp(t * 0.55 + 0.4 + wide * 0.3), c = mix(dark, pale, smoothstep(-0.085, 0.085, two));
  c = mix(c, mix(uGround[0], uGround[1], 0.3 + fine * 0.3 + two * 0.9), is.y * 0.86);
  c = mix(c, c * vec3(0.86, 0.8, 0.78), clamp(steep * 0.16, 0.0, 0.6));
  c *= clamp(1.0 + is.z * 0.55, 0.62, 1.2);
  if (uSea.w > 0.0) c = mix(c, uGround[0] * vec3(1.0, 0.86, 0.72), clamp(-is.z * 0.9, 0.0, 0.8) * uSea.w);
  if (uRock.z > 0.0) c = mix(c, uGround[4] * 1.06, clamp(rays(n), 0.0, 1.0) * uRock.z * (0.8 + fine));
  c *= 0.93 + fine * 0.6 + torn(p * 5.0 + 90.0, 8) * 0.3;
  if (uSea.z > 0.0) c = mix(c, vec3(0.84, 0.9, 0.96) * (0.95 + fine * 0.4), smoothstep(0.99 - uSea.z, 1.03 - uSea.z, abs(n.y) + 0.34 * two + 0.1 * is.x));
  return c;
}
/* Clouds of a giant: each belt has a colour of its own, the storms are of another, and the ends are grey. */
vec3 gas(vec3 n, vec3 p, float h, vec3 is) {
  vec3 c = ramp(h), warm = c * vec3(1.12, 0.92, 0.76);
  c = mix(c, warm, clamp(0.5 + 2.4 * lands(vec3(4.0, n.y * uHoles.z * 1.7 + is.x * 0.3, uRelief.y), 3), 0.0, 1.0));
  c = mix(c, mix(uGround[1], uGround[2], 0.5 + is.x) * vec3(1.18, 0.82, 0.68), smoothstep(0.75, 1.0, is.y) * 0.8);
  c = mix(c, uGround[4] * 1.05, smoothstep(0.12, 0.5, is.y) * smoothstep(0.75, 0.5, is.y) * 0.7);
  c *= 0.94 + is.z * 0.6 + is.x * 0.24;
  float end = smoothstep(0.62, 0.97, abs(n.y) + is.z * 0.12);
  return mix(c, mix(vec3(grey(c)), c, 0.45) * vec3(0.72, 0.76, 0.82) * (1.0 + is.z * 0.9), end * 0.85);
}
void main() {
  vec3 n = where(vec2(0.0));
  vec4 here = textureLod(uHigh, n, 0.0);
  float h = here.x, steep = length(slope()), shine = 0.0;
  vec3 is = here.yzw, p = n * uLand.x + own();
  vec3 c = uHoles.z > 0.0 ? gas(n, p, h, is) : uSea.x > 0.0 ? alive(n, p, h, is, steep, shine) : bare(n, p, h, is, steep);
  // Its towns: many near one another on the low lands, each a point of light.
  float town = 0.0;
  if (uTowns > 0.0) {
    // Along the coasts most of all, in knots, with threads of roads between them.
    float coast = smoothstep(uSea.x + 0.001, uSea.x + 0.006, h) * smoothstep(uSea.x + 0.26, uSea.x + 0.03, h);
    float knots = lands(p * 3.4 + 90.0, 5), many = smoothstep(-0.02, 0.34, knots + 0.12 * smoothstep(uSea.x + 0.09, uSea.x, h)) * coast;
    vec3 way = n;
    for (int k = 0; k < 3; k++) {
      way = TURNED * way;
      vec3 at = way * (k == 0 ? 74.0 : k == 1 ? 151.0 : 283.0), c = chance(ivec3(floor(at)) + k * 71);
      float size = mix(0.12, 0.36, c.z * c.z), d = length(fract(at) - 0.5 - (c - 0.5) * (0.96 - size * 2.0)) / size;
      town += many * exp(-d * d * 2.2) * step(1.0 - many * (k == 0 ? 0.5 : 0.8), c.x) * (0.3 + 0.7 * c.y) * (k == 0 ? 1.0 : 0.8);
    }
    float road = 1.0 - smoothstep(0.0, 0.018, abs(lands(p * 6.3 + 17.0, 4)));
    town += many * (many * 0.12 + road * 0.24);
  }
  // Over the middle: how the water shines; under it: the lights of the towns.
  ground = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 0.5 + 0.5 * shine - 0.5 * clamp(town, 0.0, 1.0));
}
`;

/** The third: which way its ground faces. */
export const FACING = `${WORLD}
${SLOPE}
out vec4 facing;
void main() {
  vec3 n = where(vec2(0.0));
  facing = vec4(normalize(n - uRelief.x * 0.115 * slope()) * 0.5 + 0.5, clamp(textureLod(uHigh, n, 0.0).x * 0.7, 0.0, 1.0));
}
`;

/**
 * The fourth, for a planet with clouds: they are a map of their own, for they drift over it and their shadow goes with
 * them. As from a satellite: storms that turn with long arms, a belt of towers at the middle, clear skies over the
 * deserts, and fields of small round clouds over the seas.
 */
export const COVER = `${WORLD}
out vec4 sky;
void main() {
  vec3 n = where(vec2(0.0)), q = n;
  float low = 0.0, eye = 0.0;
  for (int i = uMore; i < 13; i++) {
    vec3 c = chance(ivec3(i, int(uRelief.y * 10.0), 9));
    // Two small tight ones near the middle, the others wide, between there and the ends.
    bool tight = i < 2;
    float side = (i & 1) == 0 ? 1.0 : -1.0, size = tight ? 0.085 : 0.15 + 0.15 * c.z;
    vec3 mid = spot(side * (tight ? 0.24 + 0.1 * c.y : 0.52 + 0.32 * c.y), c.x * 6.2832);
    float d = length(n - mid) / size;
    if (d > 3.6) continue;
    q = round_(q, mid, side * (tight ? 5.2 : 3.4) * exp(-d * 1.25) * smoothstep(3.6, 1.8, d));
    // Its arms wind outwards; the air between them is clear.
    vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), mid)), o = n - mid;
    float turn = atan(dot(o, cross(mid, east)), dot(o, east)) * side, arm = sin(turn * 2.0 + log(d + 0.06) * 4.6 + c.z * 9.0);
    low += exp(-d * d * 0.55) * smoothstep(3.6, 2.4, d) * (tight ? 1.0 : 0.55) * (0.35 + 0.75 * arm * smoothstep(0.1, 0.6, d));
    if (tight) eye += exp(-d * d * 190.0);
  }
  vec3 x = q * 1.5 + own();
  x += 0.62 * vec3(lands(x * 1.2, 4), 0.4 * lands(x * 1.2 + 9.0, 4), lands(x * 1.2 + 23.0, 4));
  x += 0.16 * vec3(lands(x * 4.3, 3), lands(x * 4.3 + 5.0, 3), lands(x * 4.3 + 11.0, 3));
  float lat = abs(n.y), bank = torn(x * vec3(1.5, 2.5, 1.5), 9), thin = torn(x * vec3(2.6, 9.0, 2.6) + 51.0, 7);
  // How much of the sky is covered at this height of the globe.
  float much = 0.17 * exp(-pow(n.y / 0.11, 2.0)) - 0.12 * exp(-pow((lat - 0.33) / 0.15, 2.0)) + 0.13 * exp(-pow((lat - 0.78) / 0.2, 2.0)) + 0.1 * (uSea.y - 0.5) * 2.0;
  float d = bank + much + low * 0.24 - 0.035;
  // Towers and small round clouds: they stand apart, with clear air between.
  float small = 1.0 - abs(lands(x * 13.0, 4)) * 5.0, field = smoothstep(-0.12, 0.1, d) * smoothstep(0.2, 0.0, d);
  d += small * 0.055 * (0.4 + field) + lands(x * 34.0, 4) * 0.09;
  float full = smoothstep(0.0, 0.34, d) * clamp(0.86 + small * 0.1 + lands(x * 21.0 + 3.0, 5) * 0.75, 0.45, 1.0), veil = smoothstep(0.08, 0.4, thin + much * 0.6) * 0.34;
  sky = vec4(clamp(max(full, veil * (1.0 - full)) * (1.0 - clamp(eye, 0.0, 1.0) * 0.9), 0.0, 1.0));
}
`;

