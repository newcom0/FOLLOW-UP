// How the galaxy's planets are lit on every picture (GLOBE), the fine ground that is seen from near (DETAIL), and the mist,
// the glare and the blur between them. What makes their surfaces is in planet-shaders.ts; planets.ts runs both.
import { CHANCE, FILM } from "./card";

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
uniform sampler2D uSlopes;
uniform sampler2D uSpots;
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
${FILM}
/* What is too fine for the maps of this planet: the same small ground, laid on from three sides. "often": how small it is. */
struct Fine { vec3 slope; vec4 spots; };
Fine fine(vec3 p, vec3 much, float often, float pits) {
  vec4 a = texture(uSlopes, p.yz * often), b = texture(uSlopes, p.zx * often + 0.37), c = texture(uSlopes, p.xy * often + 0.71);
  vec2 x = mix(a.zw, a.xy, pits) - 0.5, y = mix(b.zw, b.xy, pits) - 0.5, z = mix(c.zw, c.xy, pits) - 0.5;
  Fine f;
  f.slope = (much.x * vec3(0.0, x) + much.y * vec3(y.y, 0.0, y.x) + much.z * vec3(z, 0.0)) * 3.1;
  f.spots = much.x * texture(uSpots, p.yz * often) + much.y * texture(uSpots, p.zx * often + 0.37) + much.z * texture(uSpots, p.xy * often + 0.71) - 0.5;
  return f;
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
    float water = max(g.a * 2.0 - 1.0, 0.0), towns = max(1.0 - g.a * 2.0, 0.0);
    vec3 ground = f.xyz * 2.0 - 1.0, spots = vec3(0.0);
    float wide = uAt.z * uScreen.z, close = smoothstep(70.0, 170.0, wide), near = smoothstep(420.0, 900.0, wide);
    if (close > 0.0) {
      vec3 much = pow(abs(there), vec3(6.0));
      much /= much.x + much.y + much.z;
      Fine a1 = fine(there, much, 2.3, uSkin.y);
      if (near > 0.0) { Fine b1 = fine(there.yzx, much.yzx, 7.1, uSkin.y); a1.slope += b1.slope.zxy * 0.6 * near; a1.spots += b1.spots * 0.6 * near; }
      spots = a1.spots.zwx;
      if (uSkin.x > 0.5) own *= 1.0 + close * a1.spots.w * 0.24;
      else {
        // What is flat is smooth, what is steep is rough; the sea has none of it.
        float land_ = (1.0 - water) * close, rough = clamp(length(cross(ground, there)) * 3.4 + 0.3, 0.3, 1.0);
        vec3 slope = a1.slope * land_ * rough * uSkin.z;
        slope -= there * dot(slope, there);
        ground = normalize(ground - slope * 0.34);
        own *= 1.0 + land_ * (mix(a1.spots.y, a1.spots.x, uSkin.y) * 0.42 + a1.spots.w * 0.3);
      }
    }
    vec3 face = normalize(ground * uTurn);
    float sun = dot(face, uSun), high = dot(n, uSun);
    // Day, the edge of the night, and night: a hill there still catches the light, a valley has none.
    float open_ = smoothstep(-0.06, 0.1, high) * shaded(n);
    float seen = max(dot(face, -v), 0.0), lit = max(sun, 0.0);
    // Dust and stone throw the light back to where it came from: without air a ball looks flat, and dark all at once at the edge of its night.
    lit = mix(lit, 1.32 * lit / (lit + seen + 0.12), (1.0 - clamp(uAir.a * 1.6, 0.0, 1.0)) * 0.72 * (1.0 - uSkin.x)) * open_;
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
    vec3 sunlight = mix(vec3(1.0, 0.96, 0.9), mix(vec3(1.0, 0.42, 0.18), vec3(1.0, 0.95, 0.89), smoothstep(-0.04, 0.2, high)), clamp(uAir.a * 1.1, 0.0, 1.0)) * 1.72;
    float bank = 0.0, bankLit = 0.0;
    if (uVeil.x > 0.0) {
      float lod = max(0.0, log2(max(length(dFdx(there)), length(dFdy(there))) * float(textureSize(uSky, 0).x) * 0.5));
      bank = veil(there, lod);
      float toSun = veil(there + to * 0.012, lod), shade = veil(there + to * 0.02 * clamp(level / max(high, 0.22), 0.4, 2.5), max(lod, 1.5));
      // Their edges are made of small round clouds.
      float torn = spots.x * 0.9 + spots.y * 0.35;
      bank = mix(bank, smoothstep(0.02, 0.98, bank + torn * (0.35 + 0.65 * near) * smoothstep(0.0, 0.2, bank) * 0.8), close);
      lit *= 1.0 - 0.72 * shade * uVeil.x;
      bankLit = max(high * 0.85 + 0.12, 0.0) * open_ * clamp(0.8 + (bank - toSun) * 1.7 + spots.x * 0.35 * close, 0.32, 1.3);
      bank *= uVeil.x;
    }
    float grazing = 1.0 - max(dot(n, -v), 0.0), rim = pow(grazing, 5.0), behind = against * rim;
    // What the clouds of space round it give back, and the light that its own air spreads into the night.
    vec3 sky = uGlow.rgb * (0.55 - 0.45 * face.y) * uGlow.a * 0.55 + uAir.rgb * uAir.a * 0.15 * smoothstep(-0.2, 0.25, high);
    vec3 s = own * (sunlight * lit + sky);
    // The fire of the black hole on its edge, and its own towns in the night.
    vec3 fire = vec3(1.0, 0.52, 0.2) * uFire.w;
    s += fire * (own + 0.03) * pow(max(dot(face, uFire.xyz) + 0.06, 0.0), 1.7) * 0.6;
    s += vec3(1.0, 0.62, 0.27) * towns * smoothstep(0.08, -0.14, high) * (0.88 + 0.12 * sin(uTime * 2.0 + there.x * 90.0)) * 1.7;
    // The sun on the sea: waves break it into a wide path of glitter, not a ball.
    float gleam = shine(n, -v, 34.0) * (0.24 + 0.5 * max(spots.y + spots.x * 0.4, -0.3)) + shine(n, -v, 7.0) * 0.05;
    s += sunlight * water * max(gleam, 0.0) * smoothstep(0.0, 0.2, high) * shaded(n) * (1.0 - bank);
    s = mix(s, vec3(0.86, 0.88, 0.92) * (sunlight * bankLit + sky * 0.8), bank * 0.94);
    // Its air over the ground: a veil that is thicker towards the edge, a bright line there, red at the edge of the night.
    vec3 through = mix(vec3(1.0, 0.42, 0.18), uAir.rgb, smoothstep(-0.08, 0.2, high));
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

/**
 * The ground from near, once for all planets: a picture without a seam that is laid over each of them from three sides,
 * for what is too fine for its own maps. Red and green: how the ground with small craters slopes; blue and the last: how
 * bare stone slopes. "uStep" 1: how light it is there (craters, stone), small round clouds, and grains.
 */
export const DETAIL = `
uniform float uSide;
uniform float uStep;
out vec4 color;
${CHANCE}
/* Smooth chance on a picture that repeats after n. */
float hills(vec2 x, int n, int k) {
  x *= float(n);
  ivec2 p = ivec2(floor(x));
  vec2 w = fract(x), u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  float v[4];
  for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1), c = (p + o) % n; v[i] = dot(chance(ivec3(c, k)).xy * 2.0 - 1.0, w - vec2(o)); }
  return mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y);
}
/* Small craters, many more of the smaller ones. */
float pits(vec2 x) {
  float sum = 0.0;
  int n = 9;
  for (int k = 0; k < 5; k++) {
    vec2 at = x * float(n);
    ivec2 c = ivec2(floor(at));
    for (int i = 0; i < 9; i++) {
      ivec2 o = ivec2(i % 3, i / 3) - 1, cell = (c + o + n) % n;
      vec3 a = chance(ivec3(cell, 40 + k)), b = chance(ivec3(cell, 90 + k));
      if (b.x > 0.75) continue;
      float size = mix(0.12, 0.42, b.y * b.y), d = length(at - vec2(c + o) - a.xy) / size;
      if (d > 2.2) continue;
      sum += ((d < 1.0 ? (d * d - 1.0) * 0.6 : 0.0) + exp(-pow((d - 1.0) * (d < 1.0 ? 6.0 : 3.6), 2.0)) * 0.3) * size / float(n) * mix(1.0, 0.3, b.z);
    }
    n = n * 2 + 1;
  }
  return sum;
}
float grains(vec2 x) { return 0.5 * hills(x, 64, 7) + 0.4 * hills(x, 128, 8) + 0.3 * hills(x, 256, 9); }
/* Stone: ridges on ridges. */
float stone(vec2 x) {
  float sum = 0.0, part = 0.034, before = 1.0;
  int n = 10;
  for (int i = 0; i < 6; i++) { float v = 1.0 - abs(hills(x, n, 20 + i)) * 2.2; v = v * v * before; sum += v * part; before = clamp(v * 1.4, 0.0, 1.0); part *= 0.55; n *= 2; }
  return sum;
}
vec2 both(vec2 x) { x = fract(x); float g = grains(x) * 0.0022; return vec2(pits(x) + g, stone(x) + g); }
void main() {
  vec2 x = gl_FragCoord.xy / uSide, h = both(x);
  if (uStep < 0.5) {
    float e = 1.0 / uSide;
    vec2 a = (both(x + vec2(e, 0.0)) - h) / e, b = (both(x + vec2(0.0, e)) - h) / e;
    color = vec4(a.x, b.x, a.y, b.y) * 0.32 + 0.5;
    return;
  }
  float cloud = 0.0, part = 0.6;
  for (int i = 0, n = 11; i < 5; i++, n *= 2) { cloud += part * (1.0 - abs(hills(x, n, 60 + i)) * 3.6); part *= 0.5; }
  color = clamp(vec4(h.x * 14.0, h.y * 9.0 - 0.32, cloud * 0.5, grains(x)) + 0.5, 0.0, 1.0);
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
