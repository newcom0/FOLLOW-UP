// How the galaxy's planets are made (HEIGHT, then GROUND, FACING and COVER: once for each, maps of its colours, its
// relief and its clouds) and how they are lit on every picture (GLOBE). Written for WebGL 2; planets.ts runs them.
import { CHANCE, FILM } from "./card";

/** What both steps begin with: the numbers of a world, and smooth chance in space. */
const WORLD = `
uniform float uFace;
uniform float uSide;
uniform vec4 uLand;
uniform vec4 uHoles;
uniform vec4 uSea;
uniform vec2 uRelief;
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
float worn(vec3 p) {
  float sum = 0.0, part = 0.5;
  vec3 slope = vec3(0.0);
  for (int i = uMore; i < 9; i++) { vec4 n = hill(p); slope += n.yzw * 0.75; sum += part * n.x / (1.0 + dot(slope, slope)); part *= 0.52; p = TURNED * p * 1.97; }
  return sum;
}
/* Craters of three sizes: a bowl, its raised edge, and what was thrown out round it. */
float holes(vec3 p) {
  float sum = 0.0, often = uHoles.y, deep = 1.0;
  for (int k = uMore; k < 3; k++) {
    vec3 x = p * often;
    ivec3 c = ivec3(floor(x));
    for (int i = uMore; i < 27; i++) {
      ivec3 to = c + ivec3(i % 3, (i / 3) % 3, i / 9) - 1;
      vec3 a = chance(to + k * 97), b = chance(to + k * 97 + 511);
      if (b.x > uHoles.x * 0.62) continue;
      float size = mix(0.16, 0.52, b.y * b.y), d = length(x - vec3(to) - a) / size;
      if (d > 2.2) continue;
      float bowl = d < 1.0 ? max(d * d - 1.0, -0.7) * 0.75 : 0.0;
      float edge = exp(-pow((d - 1.02) * (d < 1.0 ? 6.0 : 3.2), 2.0)) * 0.34;
      sum += (bowl + edge) * size * deep;
    }
    often *= 2.35;
    deep *= 0.46;
  }
  return sum;
}
/* The height of the ground there; and what it is: how twisted, sea or not, how deep in a crater. */
float height(vec3 n, out vec3 is) {
  vec3 p = n * uLand.x + uRelief.y * vec3(1.0, 1.7, 2.3);
  vec3 twist = uLand.y * vec3(lands(p * 1.1, 3), lands(p * 1.1 + 31.7, 3), lands(p * 1.1 + 77.1, 3));
  vec3 bent = p + twist * 1.3, near = p + twist * 0.12;
  is = vec3(0.0);
  if (uHoles.z > 0.0) {
    float wild = uHoles.w;
    float y = n.y + wild * 0.1 * lands(vec3(n.x, n.y * 2.6, n.z) * 2.2 + uRelief.y, 4) + wild * 0.035 * lands(vec3(bent.x * 5.0, n.y * 14.0, bent.z * 5.0), 4);
    float belt = 0.5 + 0.34 * sin(y * uHoles.z * 3.1 + 1.6 * sin(y * uHoles.z * 1.27 + uRelief.y)) + 0.16 * sin(y * uHoles.z * 9.7 + uRelief.y);
    float thread = lands(vec3(bent.x * 2.2, y * 34.0, bent.z * 2.2), 5) * 0.42;
    is.x = thread;
    return clamp(belt + thread, 0.0, 1.0);
  }
  float land = lands(bent * 1.25, 3) + 0.125 * lands(near * 9.0, 3);
  float h = 0.5 + land * 1.25;
  float high = smoothstep(0.4, 0.75, h);
  float hills = worn(near * 2.6 + 5.0);
  h += uLand.z * (high * 0.8 + 0.16) * hills * 0.8 + uLand.z * high * 0.05;
  float fine = lands(p * 9.0, 6);
  h += uLand.w * fine * 0.07;
  is.x = fine;
  if (uSea.w > 0.0) {
    float c1 = abs(lands(near * 2.1 + 13.0, 5)), c2 = abs(lands(near * 4.6 + 47.0, 4));
    float crack = max(1.0 - c1 * 26.0, 0.0) + 0.6 * max(1.0 - c2 * 22.0, 0.0);
    is.z -= crack * 0.8 * uSea.w;
    h -= crack * 0.07 * uSea.w;
  }
  if (uHoles.x > 0.0) {
    float pit = holes(n + uRelief.y);
    is.z += pit;
    h += pit * 0.7;
  }
  if (uSea.x > 0.0 && h < uSea.x) {
    is.y = smoothstep(uSea.x, uSea.x - 0.02, h);
    h = mix(h, uSea.x, is.y);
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
void main() {
  vec3 n = where(vec2(0.0));
  vec4 here = textureLod(uHigh, n, 0.0);
  float h = here.x;
  vec3 is = here.yzw;
  float steep = length(slope());

  // Its colours: by the height, spotted, worn where it is steep, darker in the holes and lighter on their edges.
  vec3 p = n * uLand.x + uRelief.y * vec3(1.0, 1.7, 2.3);
  float spots = lands(p * 3.1 + 61.0, 5), wide = lands(p * 0.9 + 19.0, 3);
  float t = uHoles.z > 0.0 ? h : (h - 0.5) * 1.15 + 0.5 + spots * 0.34 + is.x * 0.12;
  vec3 c = ramp(t);
  c *= 0.92 + wide * 0.7 + is.x * 0.2;
  c = mix(c, c * vec3(1.0, 0.86, 0.82), clamp(steep * 0.22, 0.0, 0.7) * (uHoles.z > 0.0 ? 0.0 : 1.0));
  c *= clamp(1.0 + is.z * 0.9, 0.45, 1.35);
  float shine = 0.0;
  if (is.y > 0.0) {
    c = mix(c, mix(uGround[0], uGround[1], 0.5 + spots), is.y);
    shine = is.y;
  }
  if (uSea.z > 0.0) {
    float cap = smoothstep(1.0 - uSea.z, 1.06 - uSea.z, abs(n.y) + 0.22 * spots + 0.06 * is.x);
    c = mix(c, vec3(0.86, 0.93, 0.98), cap);
    shine = max(shine * (1.0 - cap), cap * 0.25);
  }
  // Its towns: many near one another on the low lands, each a point of light.
  float town = 0.0;
  if (uTowns > 0.0) {
    // Along the coasts most of all, in knots, with threads of roads between them.
    float coast = smoothstep(uSea.x + 0.002, uSea.x + 0.012, h) * smoothstep(uSea.x + 0.26, uSea.x + 0.03, h);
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

/** The fourth, for a planet with clouds: they are a map of their own, for they drift over it and their shadow goes with them. */
export const COVER = `${WORLD}
out vec4 sky;
void main() {
  vec3 q = where(vec2(0.0)) * 1.9 + uRelief.y;
  q += 0.9 * vec3(lands(q * 1.3, 4), 0.35 * lands(q * 1.3 + 9.0, 4), lands(q * 1.3 + 23.0, 4));
  float bank = lands(q * vec3(1.5, 2.6, 1.5), 8), wisp = lands(q * vec3(4.1, 7.0, 4.1) + 51.0, 6);
  sky = vec4(clamp(smoothstep(0.03, 0.42, bank + 0.16 * wisp + 0.1 * (uSea.y - 0.5)) + 0.35 * smoothstep(0.12, 0.5, wisp) * smoothstep(-0.12, 0.1, bank), 0.0, 1.0));
}
`;

/** A square that holds a planet with its air and its rings. */
export const GLOBE_AT = `
uniform vec4 uAt;
uniform vec3 uScreen;
out vec2 q;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  q = c * uAt.w;
  vec2 px = uAt.xy + vec2(q.x, -q.y) * uAt.z;
  gl_Position = vec4(px / uScreen.xy * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

/** A planet as the camera sees it from where it is: its own light and shadows, its air, its clouds, its rings, and the mist before it. */
export const GLOBE = `
precision highp samplerCube;
in vec2 q;
uniform vec4 uAt;
uniform vec3 uScreen;
uniform float uFar;
uniform samplerCube uGround;
uniform samplerCube uFacing;
uniform samplerCube uSky;
uniform sampler2D uRing;
uniform mat3 uTurn;
uniform vec3 uSun;
uniform vec4 uAir;
uniform vec4 uGlow;
uniform vec4 uRings;
uniform vec4 uHow;
uniform vec4 uMist;
uniform vec4 uFire;
uniform vec4 uSkin;
uniform vec4 uVeil;
uniform vec4 uFourShade[2];
uniform float uTime;
out vec4 color;
${CHANCE}
${FILM}
/* Smooth chance in space with its slope: what is too fine for the map of the ground, when we are near. */
vec4 grit(vec3 x) {
  ivec3 p = ivec3(floor(x));
  vec3 w = fract(x), u = w * w * (3.0 - 2.0 * w), du = 6.0 * w * (1.0 - w);
  float v[8];
  for (int i = 0; i < 8; i++) v[i] = chance(p + ivec3(i & 1, (i >> 1) & 1, i >> 2)).x;
  float k1 = v[1] - v[0], k2 = v[2] - v[0], k3 = v[4] - v[0], k4 = v[0] - v[1] - v[2] + v[3], k5 = v[0] - v[2] - v[4] + v[6], k6 = v[0] - v[1] - v[4] + v[5], k7 = -v[0] + v[1] + v[2] - v[3] + v[4] - v[5] - v[6] + v[7];
  return vec4(v[0] + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z - 0.5,
    du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
}
float shine(vec3 n, vec3 v, float tight) { return pow(max(dot(n, normalize(uSun + v)), 0.0), tight); }
/* The rings: from the middle of the planet, how far out; how much of them is there, and their colour. */
vec4 ring(float far) {
  float u = (far - uRings.x) / (uRings.y - uRings.x);
  if (u < 0.0 || u > 1.0) return vec4(0.0);
  return texture(uRing, vec2(u, 0.5));
}
/* The clouds turn by themselves, a little faster than the ground. */
float veil(vec3 p, float lod) {
  vec2 a = vec2(cos(uVeil.y), sin(uVeil.y));
  return textureLod(uSky, vec3(p.x * a.x - p.z * a.y, p.y, p.x * a.y + p.z * a.x), lod).r;
}
/* What stands between this place and the sun: a moon, or the planet that this one goes round. */
float shaded(vec3 p) {
  float left = 1.0;
  for (int i = 0; i < 2; i++) {
    if (uFourShade[i].w <= 0.0) continue;
    vec3 to = uFourShade[i].xyz - p;
    float along = dot(to, uSun), off = length(to - uSun * along), r = uFourShade[i].w;
    if (along > 0.0) left *= 1.0 - 0.95 * smoothstep(r + 0.045, max(r - 0.045, r * 0.4), off);
  }
  return left;
}
void main() {
  float px = 1.0 / (uAt.z * uScreen.z);
  float d = length(q);
  vec3 eye = vec3(0.0, 0.0, uFar);
  vec3 v = normalize(vec3(q / sqrt(uFar * uFar - 1.0) * uFar, -uFar));
  vec3 axis = vec3(uTurn[0][1], uTurn[1][1], uTurn[2][1]);
  // With the sun behind it, all that is thin shines: air, dust and rings.
  float against = pow(max(dot(v, uSun), 0.0), 5.0);

  // The rings, before and behind it.
  vec4 band = vec4(0.0);
  float ringZ = -99.0;
  if (uRings.y > 0.0) {
    float down = dot(v, axis);
    float s = -dot(eye, axis) / (abs(down) < 1e-4 ? 1e-4 : down);
    vec3 at = eye + v * s;
    float far = length(at);
    band = s > 0.0 ? ring(far) : vec4(0.0);
    ringZ = dot(at, eye);
    if (band.a > 0.0) {
      // The planet's shadow falls on them. Seen from the side that the sun is not on, only what is thin lets it through.
      float along = dot(at, uSun), off = length(at - uSun * along);
      float lit = along > 0.0 ? 1.0 : smoothstep(0.94, 1.04, off);
      float same = step(0.0, dot(uSun, axis) * dot(-v, axis)), slant = 0.35 + 0.65 * sqrt(abs(dot(uSun, axis)));
      float through = mix((1.0 - band.a) * 0.9 + 0.12, 1.0, same);
      band.rgb *= vec3(1.0, 0.95, 0.88) * 1.7 * slant * through * mix(0.025, 1.0, lit) * (1.0 + 2.2 * against);
      band.a = clamp(band.a * (0.92 + 0.5 * (1.0 - abs(down))), 0.0, 1.0);
    }
  }
  vec3 c = vec3(0.0);
  float a = 0.0;
  // Its air, seen beside it: bright where the sun reaches it, red where that only just does, and a thin bow against the sun.
  float over = max(d - 1.0, 0.0);
  vec3 side = normalize(vec3(q / max(d, 1e-3), 1.0 / uFar));
  float up_ = dot(side, uSun), day = smoothstep(-0.3, 0.42, up_ + 0.55 * against);
  float thin = uAir.a * smoothstep(0.32, 0.06, over);
  float haze = thin * day * (exp(-over * 46.0) * 0.7 + exp(-over * 11.0) * 0.1) * (0.75 + 3.2 * against);
  vec3 air = mix(vec3(1.0, 0.42, 0.16), uAir.rgb, smoothstep(-0.16, 0.3, up_));
  // On the other side of it the black hole colours the air.
  float warm = uAir.a * uFire.w * pow(max(dot(side, normalize(vec3(uFire.xy, 1e-3))), 0.0), 3.0) * exp(-over * 26.0) * 0.22 * smoothstep(0.32, 0.1, over);
  c = air * haze * 1.5 + vec3(1.0, 0.5, 0.2) * warm;
  a = clamp(haze * 0.6, 0.0, 1.0);
  if (ringZ < 0.0 || d >= 1.0) { c = mix(c, band.rgb, band.a); a = mix(a, 1.0, band.a); }

  float cover = clamp((1.0 - d) / px + 0.5, 0.0, 1.0);
  if (cover > 0.0) {
    float b = dot(eye, v), h = b * b - dot(eye, eye) + 1.0;
    vec3 n = normalize(eye + v * (-b - sqrt(max(h, 0.0))));
    vec3 there = uTurn * n;
    vec4 g = texture(uGround, there), f = texture(uFacing, there);
    vec3 own = pow(g.rgb, vec3(2.2));
    // From near, the grounds are told apart better: less air is between.
    own *= mix(1.0, clamp(0.55 + dot(own, vec3(0.3, 0.5, 0.2)) * 1.7, 0.55, 1.25), smoothstep(200.0, 700.0, uAt.z * uScreen.z));
    float water = max(g.a * 2.0 - 1.0, 0.0), towns = max(1.0 - g.a * 2.0, 0.0);
    vec3 ground = f.xyz * 2.0 - 1.0;
    float wide = uAt.z * uScreen.z, close = smoothstep(120.0, 300.0, wide);
    if (close > 0.0) {
      if (uSkin.x > 0.5) {
        // A giant of gas: threads along its belts.
        vec4 a1 = grit(vec3(there.x * 9.0, there.y * 120.0, there.z * 9.0) + uSkin.w), b2 = grit(vec3(there.x * 26.0, there.y * 260.0, there.z * 26.0) + uSkin.w);
        own *= 1.0 + close * (a1.x * 0.3 + b2.x * 0.2);
      } else {
        float land_ = 1.0 - water * 0.92;
        vec4 a1 = grit(there * 85.0 + uSkin.w), b2 = grit(there * 190.0 + uSkin.w), c2 = grit(there * 410.0 + uSkin.w);
        // What is flat is smooth, what is steep is rough.
        land_ *= clamp(length(cross(ground, there)) * 5.0, 0.12, 1.0);
        vec3 slope = (a1.yzw * 0.5 + b2.yzw * 0.4 + c2.yzw * 0.26) * land_ * close * uSkin.z;
        slope -= there * dot(slope, there);
        ground = normalize(ground - slope * 0.3);
        own *= 1.0 + close * land_ * (a1.x * 0.2 + b2.x * 0.2 + c2.x * 0.16);
      }
    }
    vec3 face = normalize(ground * uTurn);
    float sun = dot(face, uSun), high = dot(n, uSun);
    // Day, the edge of the night, and night: a hill there still catches the light, a valley has none.
    float open_ = smoothstep(-0.1, 0.16, high) * shaded(n);
    float lit = max(sun, 0.0) * open_;
    vec3 sunThere = uTurn * uSun, along = sunThere - there * high;
    float level = max(length(along), 1e-3);
    vec3 to = along / level;
    if (uSkin.x < 0.5 && wide > 60.0 && high > -0.16 && high < 0.72) {
      // What is high throws a shadow, long where the sun is low.
      float lod = max(0.0, log2(max(length(dFdx(there)), length(dFdy(there))) * float(textureSize(uFacing, 0).x) * 0.5));
      float tall = uSkin.z * 0.15, here = f.a * tall, rise = max(high, 0.0) / level, dark = 0.0;
      for (int i = 0; i < 6; i++) {
        float far = 0.006 * pow(1.62, float(i));
        float other = textureLod(uFacing, there + to * far, max(lod, float(i) * 0.5)).a * tall;
        dark = max(dark, (other - here - rise * far - far * far * 0.5) / (0.004 + far * 0.16));
      }
      lit *= 1.0 - 0.9 * clamp(dark, 0.0, 1.0) * smoothstep(60.0, 140.0, wide);
    }
    if (uRings.y > 0.0) {
      float t = -dot(n, axis) / (abs(dot(uSun, axis)) < 1e-3 ? 1e-3 : dot(uSun, axis));
      if (t > 0.0) lit *= 1.0 - 0.85 * ring(length(n + uSun * t)).a;
    }
    // Where the sun is low its light has come through much air.
    vec3 sunlight = mix(vec3(1.0, 0.96, 0.9), mix(vec3(1.0, 0.3, 0.09), vec3(1.0, 0.94, 0.86), smoothstep(-0.05, 0.36, high)), clamp(uAir.a * 1.1, 0.0, 1.0)) * 1.9;
    float bank = 0.0, bankLit = 0.0;
    if (uVeil.x > 0.0) {
      float lod = max(0.0, log2(max(length(dFdx(there)), length(dFdy(there))) * float(textureSize(uSky, 0).x) * 0.5));
      bank = veil(there, lod);
      float toSun = veil(there + to * 0.012, lod), shade = veil(there + to * 0.02 * clamp(level / max(high, 0.22), 0.4, 2.5), max(lod, 1.5));
      if (close > 0.0) bank = clamp(bank + close * 0.8 * (grit(there * 120.0).x + 0.7 * grit(there * 270.0).x) * bank * (1.0 - bank), 0.0, 1.0);
      lit *= 1.0 - 0.72 * shade * uVeil.x;
      bankLit = max(high * 0.85 + 0.12, 0.0) * open_ * clamp(0.72 + (bank - toSun) * 1.9, 0.3, 1.25);
      bank *= uVeil.x;
    }
    float grazing = 1.0 - max(dot(n, -v), 0.0), rim = pow(grazing, 5.0), behind = against * rim;
    // What the clouds of space round it give back, and the light that its own air spreads into the night.
    vec3 sky = uGlow.rgb * (0.55 - 0.45 * face.y) * uGlow.a + uAir.rgb * uAir.a * 0.16 * smoothstep(-0.32, 0.25, high);
    vec3 s = own * (sunlight * lit + sky);
    // The fire of the black hole on its edge, and its own towns in the night.
    vec3 fire = vec3(1.0, 0.52, 0.2) * uFire.w;
    s += fire * (own + 0.03) * pow(max(dot(face, uFire.xyz) + 0.06, 0.0), 1.7) * 0.6;
    s += vec3(1.0, 0.62, 0.27) * towns * uSkin.y * smoothstep(0.08, -0.14, high) * (0.88 + 0.12 * sin(uTime * 2.0 + there.x * 90.0)) * 1.7;
    s += sunlight * water * (shine(normalize(mix(n, face, 0.4)), -v, 110.0) * 0.8 + shine(n, -v, 14.0) * 0.07) * smoothstep(0.0, 0.2, high) * shaded(n) * (1.0 - bank);
    s = mix(s, vec3(0.86, 0.88, 0.92) * (sunlight * bankLit + sky * 0.8), bank * 0.94);
    // Its air over the ground: a veil that is thicker towards the edge, a bright line there, red at the edge of the night.
    vec3 through = mix(vec3(1.0, 0.36, 0.13), uAir.rgb, smoothstep(-0.1, 0.34, high));
    float veiled = uAir.a * (rim * 0.72 + grazing * grazing * 0.24 + 0.03) * smoothstep(-0.2, 0.55, high + 0.5 * behind);
    s = mix(s, through * (0.82 + 2.2 * behind) * mix(0.35, 1.0, shaded(n)), clamp(veiled, 0.0, 0.82));
    s += fire * rim * pow(max(dot(n, uFire.xyz) + 0.2, 0.0), 1.5) * (0.25 + 0.75 * uAir.a) * 0.7;
    s *= uHow.x;
    // The eye sees less colour than a painter puts there.
    s = mix(s, vec3(dot(s, vec3(0.3, 0.5, 0.2))), max(uHow.y, 0.16));
    c = mix(c, s, cover);
    a = mix(a, 1.0, cover);
    if (ringZ > 0.0) { c = mix(c, band.rgb, band.a); }
  }
  // The mist between us and it.
  c = mix(c, uMist.rgb, uMist.a);
  color = vec4(film(c), 1.0) * a * uHow.z;
  color.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 * color.a;
}
`;

/** Soft chance on a picture without a seam: the mist is cut from it. */
export const WISPS = `
uniform float uSide;
out vec4 color;
${CHANCE}
float hills(vec2 x, int n, int k) {
  x *= float(n);
  ivec2 p = ivec2(floor(x));
  vec2 w = fract(x), u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  float v[4];
  for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1), c = (p + o) % n; v[i] = dot(chance(ivec3(c, k)).xy * 2.0 - 1.0, w - vec2(o)); }
  return mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y);
}
float many(vec2 x, int n, int k) {
  float sum = 0.0, part = 0.6;
  for (int i = 0; i < 6; i++) { sum += part * hills(x, n, k + i * 17); part *= 0.52; n *= 2; }
  return clamp(sum * 0.95 + 0.5, 0.0, 1.0);
}
void main() {
  vec2 x = gl_FragCoord.xy / uSide;
  vec2 bent = fract(x + 0.09 * (vec2(many(x, 3, 300), many(x, 3, 400)) - 0.5));
  color = vec4(many(bent, 3, 1), many(bent, 6, 90), many(x, 5, 200), 1.0);
}
`;
/** A piece of mist in space, lit by the sun and the black hole. */
export const MIST = `
in vec2 q;
uniform sampler2D uWisps;
uniform vec4 uLight;
uniform vec4 uOwn;
out vec4 color;
${FILM}
void main() {
  float d = length(q);
  if (d >= 1.0) discard;
  float a = uOwn.x * 6.2831853;
  vec2 p = mat2(cos(a), sin(a), -sin(a), cos(a)) * q * 0.36 + uOwn.xx * vec2(7.3, 3.1), flow = vec2(uOwn.y * 0.0035, uOwn.y * 0.0012);
  vec4 wide = texture(uWisps, p + flow), fine = texture(uWisps, p * 2.3 - flow * 1.7 + (wide.rg - 0.5) * 0.14);
  float body = smoothstep(0.3, 0.86, wide.r * 0.72 + fine.g * 0.42), edge = 1.0 - smoothstep(0.1, 1.0, d);
  float thick = body * edge * edge * uLight.a;
  // Where it is thin the light behind it comes through.
  vec3 c = uLight.rgb * (0.55 + 0.9 * fine.b) * (1.15 - 0.5 * body);
  color = vec4(film(c), 1.0) * clamp(thick, 0.0, 0.94);
}
`;
/** What the sun does in the lens: a glow over everything, and a thin line across. */
export const GLARE = `
in vec2 q;
uniform vec4 uHow;
out vec4 color;
void main() {
  float d = length(q);
  float glow = 0.012 / (d * d + 0.022) * smoothstep(1.0, 0.25, d), wide = 0.09 * pow(max(1.0 - d, 0.0), 2.0);
  float line = exp(-abs(q.y) * 170.0) * exp(-abs(q.x) * 4.6) * 0.42 * smoothstep(1.0, 0.5, abs(q.x));
  vec3 c = vec3(1.0, 0.8, 0.58) * (glow * 0.62 + wide) + vec3(0.7, 0.8, 1.0) * line;
  color = vec4(c * uHow.x, 0.0);
}
`;
/** The planets and the mist as one picture shows them while the camera moves: drawn out along the way they go. */
export const SMEAR = `
uniform sampler2D uPicture;
uniform vec3 uScreen;
uniform vec4 uLens;
uniform mat3 uBack;
uniform vec3 uStep;
out vec4 color;
void main() {
  vec2 all = uScreen.xy * uScreen.z, uv = gl_FragCoord.xy / all;
  vec2 v = vec2(uv.x * uScreen.x - uLens.x, uv.y * uScreen.y - uLens.y) / uLens.z;
  vec3 before = uBack * vec3(v, -1.0) * uLens.w + uStep;
  vec2 run = (before.xy / max(-before.z, 0.3) - v) * uLens.z / uScreen.xy;
  run *= min(1.0, 0.13 / max(length(run), 1e-5));
  float jump = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  color = vec4(0.0);
  for (int i = 0; i < 12; i++) color += texture(uPicture, uv + run * ((float(i) + jump) / 12.0 - 0.5));
  color /= 12.0;
}
`;
