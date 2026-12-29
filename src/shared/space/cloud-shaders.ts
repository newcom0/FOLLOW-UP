// The clouds of the galaxy: a real volume of gas and dust that the camera flies through. BLOCK makes the noise it is cut
// from, CLOUDS goes through it for each point of the picture, SKY puts the picture on the screen.
import { CHANCE, FILM } from "./card";

/** One slice of the noise: 128 points each way, without a seam. Soft hills, round bubbles, a second kind of hills, fine wisps. */
export const BLOCK = `
uniform float uSlice;
uniform float uSide;
out vec4 color;
${CHANCE}
vec3 lean(ivec3 c, int n, int k) { return chance(ivec3((c.x % n + n) % n, (c.y % n + n) % n, (c.z % n + n) % n) + k * 211) * 2.0 - 1.0; }
float hills(vec3 x, int n, int k) {
  x *= float(n);
  ivec3 p = ivec3(floor(x));
  vec3 w = fract(x), u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  float v[8];
  for (int i = 0; i < 8; i++) { ivec3 o = ivec3(i & 1, (i >> 1) & 1, i >> 2); v[i] = dot(lean(p + o, n, k), w - vec3(o)); }
  return mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
}
float bubbles(vec3 x, int n, int k) {
  x *= float(n);
  ivec3 p = ivec3(floor(x));
  float d = 1.0;
  for (int i = 0; i < 27; i++) {
    ivec3 o = ivec3(i % 3, (i / 3) % 3, i / 9) - 1;
    vec3 r = vec3(o) + lean(p + o, n, k) * 0.5 + 0.5 - fract(x);
    d = min(d, dot(r, r));
  }
  return 1.0 - sqrt(d);
}
float many(vec3 x, int n, int k) {
  float sum = 0.0, part = 0.55;
  for (int i = 0; i < 4; i++) { sum += part * hills(x, n, k + i); part *= 0.5; n *= 2; }
  return clamp(sum * 0.72 + 0.5, 0.0, 1.0);
}
void main() {
  vec3 x = vec3(gl_FragCoord.xy, uSlice + 0.5) / uSide;
  float round_ = bubbles(x, 4, 20) * 0.6 + bubbles(x, 8, 21) * 0.27 + bubbles(x, 16, 22) * 0.13;
  float fine = bubbles(x, 12, 30) * 0.5 + bubbles(x, 24, 31) * 0.5;
  color = vec4(many(x, 4, 1), round_, many(x, 5, 9), mix(fine, many(x, 16, 40), 0.4));
}
`;

/** Where the clouds are: the top of the bank under the way, and the foot of the islands over it; and the young stars on them. */
const LAND = `
vec2 land(vec3 p) {
  vec4 wide = textureLod(uNoise, p * vec3(0.044, 0.02, 0.044) + vec3(0.21, 0.4, 0.13), 0.0);
  return vec2(-3.1 + (wide.r - 0.5) * 6.4, 3.1 - (wide.b - 0.5) * 4.2);
}
/* x and z are its place; y how far over the bank it stands, or from 50 on, under the islands. */
vec3 lamp(vec3 l) {
  vec2 h = land(vec3(l.x, 0.0, l.z));
  return vec3(l.x, l.y > 40.0 ? h.y + l.y - 50.0 : h.x + l.y, l.z);
}
`;

/** Through the clouds: the light that comes from each direction and what still shines through (color), and how far they are (deep). */
export const CLOUDS = `
uniform sampler3D uNoise;
uniform vec2 uPart;
uniform vec3 uEye;
uniform mat3 uLook;
uniform vec2 uWide;
uniform float uSteps;
uniform float uFine;
uniform float uDrift;
uniform float uTurn;
uniform vec4 uHole;
uniform vec4 uFourLamp[6];
layout(location = 0) out vec4 color;
layout(location = 1) out vec4 deep;
const float FAR = 21.0;
${LAND}
const float NINE[9] = float[9](0.0, 5.0, 7.0, 3.0, 8.0, 1.0, 6.0, 2.0, 4.0);
/* Where on its step each ray begins. In the quick picture nine rays share the work, three by three: EVEN puts exactly those together again. */
float dither(vec2 p) {
  if (uFine < 0.5) { ivec2 c = ivec2(gl_FragCoord.xy) % 3; return fract((NINE[c.x + c.y * 3] + 0.5) / 9.0 + uTurn * 0.0694); }
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}
/* Where there may be clouds: a bank under the way, islands over it, and dark space between. */
vec2 place(vec3 p) {
  vec2 h = land(p);
  float ground = h.x, roof = h.y;
  float island = smoothstep(0.44, 0.6, textureLod(uNoise, vec3(p.x * 0.021, 0.71, p.z * 0.021), 0.0).b);
  float low = smoothstep(1.0, -1.7, p.y - ground) * smoothstep(-8.6, -5.4, p.y);
  float up = smoothstep(-0.7, 0.9, p.y - roof) * smoothstep(7.4, 4.8, p.y) * island;
  return vec2(max(low, up), up > low ? 1.0 : 0.0);
}
float gas(vec3 p, float s, bool fine) {
  vec3 twist = textureLod(uNoise, p * 0.083 + 0.37, 0.0).rbr - 0.5;
  vec3 q = p + twist * vec3(2.3, 1.3, 2.3);
  vec4 a = textureLod(uNoise, q * vec3(0.13, 0.17, 0.13) + vec3(0.0, uDrift, 0.0), 0.0);
  float body = clamp((a.r - (1.0 - a.g) * 0.42) * 1.75, 0.0, 1.0);
  float d = clamp(s * 1.3 + body * 1.1 - 1.3, 0.0, 1.0);
  if (d <= 0.0) return 0.0;
  vec4 b = textureLod(uNoise, q * 0.43 + 0.11, 0.0);
  d -= (1.0 - d) * (1.0 - b.g) * 0.5;
  if (fine && d > 0.0) {
    vec4 c = textureLod(uNoise, (p + twist * 3.0) * 1.27 + 0.53, 0.0);
    d -= (1.0 - d * 0.55) * (1.0 - c.a) * 0.3;
  }
  return clamp(d, 0.0, 1.0);
}
void main() {
  vec2 v = (gl_FragCoord.xy / uPart * 2.0 - 1.0) * uWide;
  vec3 way = normalize(uLook * vec3(v, -1.0));
  // Round the black hole the space is swept clean, and the clouds near it have its light behind them.
  float to_ = dot(way, uHole.xyz) * uHole.w, clear = 1.0 - 0.8 * smoothstep(0.945, 0.992, to_);
  vec3 fire = vec3(1.0, 0.44, 0.16) * pow(max(to_, 0.0), 26.0) * 0.55;
  float t = 0.35 + 0.12 * dither(gl_FragCoord.xy), through = 1.0, far = 0.0, weight = 0.0;
  vec3 sum = vec3(0.0);
  int n = int(uSteps);
  float grow = pow(FAR / 0.5, 1.0 / uSteps);
  float jump = dither(gl_FragCoord.xy + 17.0);
  float last = t;
  vec3 lamps[6];
  for (int k = 0; k < 6; k++) lamps[k] = lamp(uFourLamp[k].xyz);
  bool inside = false;
  for (int i = 0; i < n; i++) {
    // Longer steps the further it is, and shorter ones in the gas.
    float ds = (last + 0.6) * (grow - 1.0) * (inside ? 0.6 : 1.5);
    if (last > FAR) break;
    t = last + ds * jump;
    last += ds;
    inside = false;
    vec3 p = uEye + way * t;
    if (p.y < -8.6 || p.y > 7.5) continue;
    vec2 s = place(p);
    s.x *= clear;
    if (s.x < 0.12) continue;
    inside = uFine > 0.5;
    float d = gas(p, s.x, uFine > 0.5);
    if (d < 0.004) continue;
    float fade = smoothstep(FAR, FAR * 0.4, t) * smoothstep(0.6, 3.6, t);
    // How much of the light from above still arrives here.
    vec3 up = p + vec3(-0.4, 0.8, -0.44) * 0.42;
    float over = gas(up, place(up).x, false);
    if (uFine > 0.5) { up += vec3(-0.4, 0.8, -0.44) * 0.8; over += gas(up, place(up).x, false) * 1.1; } else over *= 1.8;
    float lit = exp(-over * 2.3 - d * 0.9);
    vec4 where = textureLod(uNoise, p * vec3(0.026, 0.03, 0.026) + vec3(0.63, 0.17, 0.42), 0.0);
    vec4 near = textureLod(uNoise, p * 0.071 + vec3(0.12, 0.83, 0.3), 0.0);
    // Its colours: indigo in the deep, violet, and almost white where the light falls; teal and a red brown at the edges.
    vec3 violet = mix(vec3(0.02, 0.012, 0.13), vec3(0.17, 0.075, 0.62), smoothstep(0.03, 0.75, lit));
    vec3 teal = mix(vec3(0.004, 0.03, 0.085), vec3(0.03, 0.26, 0.42), lit);
    vec3 ember = mix(vec3(0.016, 0.004, 0.012), vec3(0.24, 0.06, 0.07), lit);
    vec3 own = mix(violet, teal, smoothstep(0.54, 0.72, where.b) * 0.85);
    own = mix(own, ember, smoothstep(0.55, 0.7, where.r) * 0.85);
    own = mix(own, vec3(0.74, 0.62, 1.0), pow(lit, 2.5) * smoothstep(0.42, 0.7, near.r) * 0.8);
    // Dust that swallows the light: dark holes and lanes.
    float dust = smoothstep(0.5, 0.68, near.b);
    vec3 glow = own * (0.05 + 0.8 * lit * lit + 0.12 * lit) * (1.0 - dust * 0.9) + fire * (own + 0.06) * (0.35 + lit);
    // The young stars inside them light the gas round them.
    for (int k = 0; k < 6; k++) {
      vec3 to = lamps[k] - p;
      float r2 = dot(to, to);
      glow += (own * 1.6 + vec3(0.2, 0.19, 0.36)) * uFourLamp[k].w * exp(-sqrt(r2) * 0.8) / (0.05 + r2) * (1.0 - dust * 0.6) * 1.7;
    }
    float thick = d * fade * (1.9 + dust * 2.0) * ds;
    float keep = exp(-thick * 1.9);
    sum += through * (1.0 - keep) * glow;
    far += through * (1.0 - keep) * t;
    weight += through * (1.0 - keep);
    through *= keep;
    if (through < 0.015) break;
  }
  color = vec4(sum, through);
  deep = vec4(weight > 0.02 ? far / weight : FAR, 0.0, 0.0, 1.0);
}
`;

/** The nine rays of the quick picture put together again: every point is the middle of the three by three round it. */
export const EVEN = `
uniform sampler2D uRaw;
uniform sampler2D uRawDeep;
layout(location = 0) out vec4 color;
layout(location = 1) out vec4 deep;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(uRaw, 0) - 1;
  color = vec4(0.0);
  deep = vec4(0.0);
  for (int i = 0; i < 9; i++) {
    ivec2 c = clamp(at + ivec2(i % 3, i / 3) - 1, ivec2(0), last);
    color += texelFetch(uRaw, c, 0) / 9.0;
    deep += texelFetch(uRawDeep, c, 0) / 9.0;
  }
}
`;

/** The picture of the clouds on the screen, with the dark behind them, their glow, and the camera a little beside where it was made. */
export const SKY = `
uniform sampler3D uNoise;
uniform sampler2D uStill;
uniform sampler2D uDeep;
uniform sampler2D uRush;
uniform vec2 uPart;
uniform vec2 uWide;
uniform float uOver;
uniform vec3 uOff;
uniform mat3 uTurned;
uniform mat3 uBack;
uniform vec3 uStep;
uniform vec4 uSun;
uniform sampler2D uRushDeep;
uniform mat3 uLook;
uniform vec4 uHow;
uniform vec4 uGoing;
uniform vec4 uHole;
uniform float uTime;
out vec4 color;
${CHANCE}
${FILM}
vec4 still(vec2 v) {
  // The gas goes on moving, very slowly.
  vec3 flow = textureLod(uNoise, vec3(v * 0.55 + 0.3, uTime * 0.0045), 0.0).rbr - 0.5;
  // The same place as it was seen from where the picture was made.
  vec3 way = uTurned * vec3(v + flow.xy * 0.03, -1.0);
  vec2 to = way.xy / max(-way.z, 0.2);
  for (int i = 0; i < 2; i++) {
    vec3 at = uOff + way * max(textureLod(uDeep, to / uWide / uOver * 0.5 + 0.5, 0.0).r, 1.5);
    to = at.xy / max(-at.z, 0.2);
  }
  vec2 uv = to / uWide / uOver * 0.5 + 0.5;
  vec2 grain = 0.9 / vec2(textureSize(uStill, 0));
  vec4 c = (texture(uStill, uv + grain * vec2(1.0, 0.4)) + texture(uStill, uv + grain * vec2(-0.4, 1.0)) + texture(uStill, uv - grain * vec2(1.0, 0.4)) + texture(uStill, uv - grain * vec2(-0.4, 1.0))) * 0.25;
  c.rgb = c.rgb * 0.86 + textureLod(uStill, uv, 3.0).rgb * 0.1 + textureLod(uStill, uv, 5.5).rgb * 0.13;
  return c;
}
vec4 rush(vec2 v) {
  // Drawn out along the way that each place goes over the screen, the near ones most.
  vec2 uv = v / uWide * 0.5 + 0.5;
  // How deep it is here, softly: where a near cloud ends before a far one the way would jump.
  vec2 wide = 2.5 / vec2(textureSize(uRushDeep, 0));
  float deep = 0.0;
  for (int i = 0; i < 5; i++) deep += clamp(textureLod(uRushDeep, uv + wide * vec2(ivec2[5](ivec2(0), ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1))[i]), 0.0).r, 1.5, 14.0) * 0.2;
  vec3 before = uBack * vec3(v, -1.0) * deep + uStep;
  vec2 run = (before.xy / max(-before.z, 0.3) - v) / uWide * 0.5;
  run *= min(1.0, 0.16 / max(length(run), 1e-4));
  vec4 c = vec4(0.0);
  float jump = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (int i = 0; i < 9; i++) c += textureLod(uRush, uv + run * ((float(i) + jump) / 9.0 - 0.5), 0.0);
  c /= 9.0;
  c.rgb += textureLod(uRush, uv, 3.0).rgb * 0.1 + textureLod(uRush, uv, 4.5).rgb * 0.12;
  return c;
}
void main() {
  vec2 v = (gl_FragCoord.xy / uPart * 2.0 - 1.0) * uWide;
  vec2 flat_ = v;
  if (uHole.w > 0.0) {
    vec2 to = v - uHole.xy;
    float far = length(to) / uHole.z;
    v = uHole.xy + to * (1.0 - 13.0 / (far * far + 0.6) * smoothstep(30.0, 6.0, far));
  }
  vec4 c = uGoing.w <= 0.0 ? still(v) : uGoing.w >= 1.0 ? rush(v) : mix(still(v), rush(v), uGoing.w);
  if (uHole.w > 0.0) c.a = mix(c.a, 1.0, 0.8 * smoothstep(8.0, 4.0, length(v - uHole.xy) / uHole.z));
  vec3 way = normalize(uLook * vec3(v, -1.0));
  vec4 veil = textureLod(uNoise, way * 0.16 + 0.44, 0.0);
  vec3 dark = mix(vec3(0.0016, 0.0018, 0.0062), vec3(0.0026, 0.0045, 0.018), smoothstep(0.35, 0.75, veil.r)) + vec3(0.002, 0.007, 0.018) * smoothstep(0.5, 0.0, abs(way.y + 0.05)) * veil.b;
  vec3 s = dark * c.a + c.rgb * uHow.x;
  if (uSun.w > 0.0) {
    // The sun: a white disc with a soft edge, its glow in space, and the clouds before it lit from behind.
    float to_ = dot(way, uSun.xyz), off = acos(clamp(to_, -1.0, 1.0));
    float wide = max(to_, 0.0);
    s += vec3(1.0, 0.9, 0.76) * (smoothstep(0.034, 0.024, off) * 14.0 + 0.0011 / (off * off + 0.0012)) * mix(0.12, 1.0, c.a);
    s += c.rgb * vec3(1.5, 1.0, 0.62) * (pow(wide, 7.0) * 1.7 + pow(wide, 40.0) * 3.0) + vec3(0.07, 0.042, 0.024) * pow(wide, 14.0);
  }
  float edge = dot(flat_ / uWide, flat_ / uWide);
  s *= 1.0 - 0.34 * smoothstep(0.35, 1.9, edge);
  color = vec4(film(s) + (chance(ivec3(gl_FragCoord.xy, 7)) - 0.5) / 255.0, 1.0);
}
`;

/** What is small and bright: stars near and far, glittering dust, lamps in the clouds, and bits near the camera, out of focus. */
export const SPARKS_AT = `
uniform sampler3D uNoise;
uniform sampler2D uStill;
uniform vec3 uEye;
uniform mat3 uLook;
uniform vec2 uWide;
uniform vec3 uScreen;
uniform mat3 uBack;
uniform vec3 uStep;
uniform float uTime;
uniform float uKind;
uniform vec4 uHow;
uniform vec4 uHand;
uniform vec4 uHole;
uniform vec4 uFourLamp[6];
out vec2 q;
out vec4 tint;
flat out float what;
flat out float body;
${CHANCE}
${LAND}
vec3 seen(vec3 p) { return p * uLook; }
void main() {
  int id = gl_InstanceID;
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec3 a = chance(ivec3(id, int(uKind) * 57, 3)), b = chance(ivec3(id, int(uKind) * 57, 11));
  vec3 p;
  float size = 1.0;
  q = c;
  what = 0.0;
  tint = vec4(1.0);
  bool fixed_ = false;
  if (uKind < 0.5) {
    // Far away: they do not come nearer.
    float up = a.x * 2.0 - 1.0, round_ = a.y * 6.2831853, flat_ = sqrt(1.0 - up * up);
    p = vec3(flat_ * cos(round_), up, flat_ * sin(round_)) * 900.0;
    fixed_ = true;
    float big = pow(b.x, 9.0);
    size = 0.7 + big * 1.7;
    tint = vec4(mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.86, 0.72), step(0.8, b.y)), 0.26 + 0.6 * b.z * b.z + big * 0.8);
    tint.a *= 0.82 + 0.18 * sin(uTime * (0.5 + a.z * 1.6) + a.y * 40.0);
  } else if (uKind < 1.5) {
    // Near ones, that fly past.
    vec3 room = vec3(26.0, 13.0, 26.0);
    p = mod(a * room - uEye, room) - room * 0.5;
    float d = length(p);
    size = clamp(5.5 / d, 0.5, 1.9) * (0.7 + 0.6 * b.x);
    tint = vec4(mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.8), step(0.75, b.y)), (0.3 + 0.55 * b.z) * smoothstep(12.5, 8.0, d) * smoothstep(0.25, 1.0, d));
  } else if (uKind < 2.5) {
    // Glittering dust, strewn along curves.
    int strand = id / 90;
    vec3 s = chance(ivec3(strand, 91, 5)), e = chance(ivec3(strand, 91, 23));
    vec3 room = vec3(17.0, 40.0, 17.0);
    vec3 mid = vec3(s.x, 0.0, s.y) * room;
    mid.xz = mod(mid.xz - uEye.xz, room.xz) - room.xz * 0.5;
    float along = (a.x - 0.5) * (0.7 + e.x * 1.3) + s.z * 6.2831853, r = 1.4 + e.y * 5.0;
    p = mid + vec3(cos(along) * r, 0.0, sin(along) * r * 0.8);
    p += (b - 0.5) * vec3(0.55, 0.0, 0.55) * b.x * (0.3 + a.y);
    p.y = land(vec3(p.x + uEye.x, 0.0, p.z + uEye.z)).x + 0.2 + e.z * 0.7 + (b.y - 0.5) * 0.3 * b.x - uEye.y;
    float d = length(p);
    size = clamp(5.0 / d, 0.6, 1.5) * (0.6 + 0.8 * a.z);
    float blink = pow(0.5 + 0.5 * sin(uTime * (0.8 + a.z * 2.4) + a.y * 60.0), 3.0);
    tint = vec4(mix(vec3(0.62, 0.85, 1.0), vec3(0.95, 0.88, 1.0), b.z), (0.25 + 0.75 * blink) * smoothstep(11.0, 6.0, d) * smoothstep(0.8, 2.0, d));
  } else if (uKind < 3.5) {
    p = lamp(uFourLamp[id].xyz) - uEye;
    what = 1.0;
    float d = length(p);
    size = clamp(260.0 / (d + 0.8), 16.0, 96.0) * uScreen.y / 945.0;
    tint = vec4(0.78, 0.84, 1.0, clamp(0.3 + uFourLamp[id].w * 7.0, 0.0, 1.0) * step(0.001, uFourLamp[id].w) * (0.86 + 0.14 * sin(uTime * 0.9 + float(id) * 2.1)) * smoothstep(0.5, 2.0, d));
  } else {
    // Near the camera, out of focus.
    vec3 room = vec3(13.0, 8.0, 13.0);
    p = mod(a * room - uEye + vec3(uTime * 0.012, 0.0, 0.0), room) - room * 0.5;
    float d = length(p);
    what = 2.0;
    size = (2.2 + 7.0 * b.x * b.x) * clamp(4.0 / d, 0.6, 2.2) * uScreen.y / 945.0;
    tint = vec4(b.y > 0.3 ? vec3(0.85, 0.42, 0.17) : vec3(0.52, 0.36, 0.95), (0.07 + 0.2 * b.z) * smoothstep(6.4, 4.6, d) * smoothstep(1.2, 2.4, d));
  }
  vec3 at = seen(p), was = uBack * at + (fixed_ ? vec3(0.0) : uStep);
  if (at.z > -0.12) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  was.z = min(was.z, -0.12);
  vec2 px = at.xy / -at.z / uWide * uScreen.xy * 0.5, from = was.xy / -was.z / uWide * uScreen.xy * 0.5;
  vec2 run = px - from;
  float long_ = min(length(run), uScreen.x * 0.4);
  vec2 ahead = long_ > 0.01 ? run / max(length(run), 1e-4) : vec2(1.0, 0.0);
  if (fixed_ && uHole.w > 0.0) {
    // A star behind the black hole is seen beside it, and brighter.
    vec2 o = uHole.xy / uWide * uScreen.xy * 0.5, to = px - o;
    float one = uHole.z / uWide.y * uScreen.y * 0.5, far = length(to) / one, seen_ = 0.5 * (far + sqrt(far * far + 52.0 * smoothstep(30.0, 6.0, far)));
    px = o + to / max(far, 1e-3) * seen_;
    tint.a *= 1.0 + 0.8 * smoothstep(8.0, 3.6, seen_);
  }
  if (what > 0.5) long_ *= what > 1.5 ? 0.35 : 0.0;
  float grown = size * 1.6 + (what > 0.5 ? 0.0 : 0.6);
  vec2 to = px - ahead * long_ * (0.5 - 0.5 * c.x) + (ahead * c.x + vec2(-ahead.y, ahead.x) * c.y) * grown;
  body = long_ * 0.5 / grown;
  q = c * vec2(body + 1.0, 1.0);
  // What the hand is on shines.
  float felt = uHand.z * smoothstep(uHand.w, uHand.w * 0.2, length(px - uHand.xy));
  if (what < 1.5 && uKind > 0.5) { tint.a *= 1.0 + felt * 3.0; to = px + (to - px) * (1.0 + felt * 0.7); }
  // A streak is as bright all along as the point was in one place, only a little.
  tint.a *= mix(1.0, 0.42, smoothstep(0.0, 60.0, long_)) * uHow.y;
  tint.a *= what > 0.5 && what < 1.5 ? mix(0.4, 1.0, textureLod(uStill, px / uScreen.xy + 0.5, 4.0).a) : what > 1.5 ? smoothstep(0.95, 0.35, textureLod(uStill, px / uScreen.xy + 0.5, 3.0).a) : pow(textureLod(uStill, px / uScreen.xy + 0.5, 0.0).a, uKind < 1.5 ? 1.0 : 0.35);
  gl_Position = vec4(to / uScreen.xy * 2.0, 0.0, 1.0);
}`;
export const SPARKS = `
in vec2 q;
in vec4 tint;
flat in float what;
flat in float body;
out vec4 color;
void main() {
  float a;
  vec3 c = tint.rgb;
  if (what < 0.5) {
    float d = length(vec2(max(abs(q.x) - body, 0.0), q.y));
    a = exp(-d * d * 5.0) * mix(1.0, 0.5 + 0.5 * q.x / (body + 1.0), min(body, 1.0));
  } else if (what < 1.5) {
    // A star in the gas: a hot core, a wide glow, and the fine cross of a lens.
    float d = length(q), arms = exp(-abs(q.x) * 44.0) * exp(-abs(q.y) * 3.6) + exp(-abs(q.y) * 44.0) * exp(-abs(q.x) * 3.6);
    vec2 t = vec2(q.x + q.y, q.x - q.y) * 0.7071;
    arms += 0.4 * (exp(-abs(t.x) * 60.0) * exp(-abs(t.y) * 7.0) + exp(-abs(t.y) * 60.0) * exp(-abs(t.x) * 7.0));
    a = exp(-d * 19.0) * 1.9 + exp(-d * 6.0) * 0.42 + arms * 0.5;
    a *= smoothstep(1.0, 0.55, d);
    c = mix(vec3(0.42, 0.4, 1.0), c, clamp(a * 1.4, 0.0, 1.0));
  } else {
    float d = length(q);
    a = smoothstep(1.0, 0.86, d) * (0.72 + 0.4 * smoothstep(0.3, 0.92, d));
  }
  color = vec4(c * a * tint.a, 0.0);
}
`;
