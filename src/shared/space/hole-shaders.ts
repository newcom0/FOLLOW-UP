// The black hole of the galaxy. BEND follows the light round it, once: from each point of its picture backwards, bent as
// a mass without spin bends it, until it falls in or goes away; what is kept is where it met the disc of hot gas. HOLE
// puts it on the screen from that, with the gas turning: near the middle fast, outside slowly, the side that comes
// towards us brighter. Lengths are in its own radius.
import { FILM } from "./card";

/** What the picture of it reaches to each side. */
export const REACH = [13.4, 7.6] as const;
/** The dark in its middle, and the light bent round it into one ring. */
export const SHADOW = 2.6;

export const BEND = `
uniform vec2 uPart;
uniform vec2 uReach;
uniform float uTilt;
layout(location = 0) out vec4 met;
layout(location = 1) out vec4 gone;
void main() {
  vec2 b = (gl_FragCoord.xy / uPart * 2.0 - 1.0) * uReach;
  vec3 eye = vec3(0.0, sin(uTilt), cos(uTilt)), up = vec3(0.0, cos(uTilt), -sin(uTilt));
  vec3 p = eye * 30.0 + vec3(b.x, 0.0, 0.0) + up * b.y, v = -eye, turn = cross(p, v);
  float h2 = dot(turn, turn), least = 99.0, fell = 0.0;
  int n = 0;
  met = vec4(0.0);
  for (int i = 0; i < 520; i++) {
    float r = length(p);
    least = min(least, r);
    if (r < 1.01) { fell = 1.0; break; }
    if (r > 32.0 && dot(p, v) > 0.0) break;
    float s = clamp((r - 1.0) * 0.11 + 0.012, 0.012, 0.09 * r);
    vec3 was = p;
    v -= 1.5 * h2 * p / (r * r * r * r * r) * s * 0.5;
    p += v * s;
    r = length(p);
    v -= 1.5 * h2 * p / (r * r * r * r * r) * s * 0.5;
    if (was.y * p.y < 0.0 && n < 2) {
      vec2 at = mix(was, p, was.y / (was.y - p.y)).xz;
      if (n == 0) met.xy = at; else met.zw = at;
      n++;
    }
  }
  gone = vec4(fell, least, 0.0, 1.0);
}
`;

export const HOLE_AT = `
uniform vec4 uAt;
uniform vec3 uScreen;
uniform float uLean;
uniform vec2 uReach;
out vec2 q;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  q = c * uReach;
  vec2 px = mat2(cos(uLean), sin(uLean), -sin(uLean), cos(uLean)) * q * uAt.z;
  gl_Position = vec4((uAt.xy + vec2(px.x, -px.y)) / uScreen.xy * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

export const HOLE = `
in vec2 q;
uniform vec4 uAt;
uniform vec3 uScreen;
uniform vec2 uReach;
uniform sampler2D uMet;
uniform sampler2D uGone;
uniform sampler3D uNoise;
uniform sampler2D uVeil;
uniform float uTime;
uniform vec4 uHow;
out vec4 color;
${FILM}
/* The gas at a place of the disc: its light, and how much it hides. */
vec4 gas(vec2 at) {
  float r = length(at);
  if (r < 2.35 || r > 11.5) return vec4(0.0);
  float a = atan(at.y, at.x) / 6.2831853, pace = 1.15 / pow(r, 1.5);
  float n = 0.0, fine = 0.0;
  // It winds up as it turns: two pictures of it take turns, each before it is wound too tight.
  for (int k = 0; k < 2; k++) {
    float part = fract(uTime / 34.0 + float(k) * 0.5), t = (part - 0.5) * 34.0;
    float turn = a - pace * t + 0.05 * r;
    float weight = 1.0 - abs(part * 2.0 - 1.0);
    vec4 wide = textureLod(uNoise, vec3(r * 0.085, turn * 2.0, 0.31 + float(k) * 0.4), 0.0);
    vec4 thin = textureLod(uNoise, vec3(r * 0.41, turn * 1.0, 0.77 + float(k) * 0.3), 0.0);
    n += weight * (wide.r * 0.6 + wide.g * 0.4);
    fine += weight * (thin.r * 0.62 + thin.b * 0.38);
  }
  float body = smoothstep(0.36, 0.68, n * 0.4 + fine * 0.62);
  float inner = smoothstep(2.4, 3.3, r), outer = smoothstep(11.4, 4.6, r + (0.5 - n) * 5.0);
  float heat = pow(3.0 / r, 1.55) * inner;
  vec3 c = mix(vec3(0.95, 0.2, 0.045), vec3(1.0, 0.5, 0.17), smoothstep(0.08, 0.36, heat));
  c = mix(c, vec3(1.0, 0.86, 0.66), smoothstep(0.32, 0.95, heat));
  // The side that comes towards us is brighter and whiter.
  float beam = 1.0 + 0.62 * (at.x / r) * sqrt(3.0 / r);
  c = mix(c, vec3(0.92, 0.95, 1.0), clamp((beam - 1.15) * 0.9, 0.0, 0.4) * heat);
  float light = (0.1 + 0.75 * body + 1.15 * body * body) * (0.1 + heat) * beam * beam * 1.95 * outer * inner;
  return vec4(c * light, clamp((0.22 + 0.95 * body) * inner * outer * 1.2, 0.0, 0.96));
}
/* Where the light met the disc. Beside a place where it goes another way round, only the nearest is true: nothing is between them. */
vec4 meets(vec2 uv) {
  vec2 size = vec2(textureSize(uMet, 0)), at = uv * size - 0.5, w = fract(at);
  ivec2 p = ivec2(floor(at)), most = ivec2(size) - 1;
  vec4 a = texelFetch(uMet, clamp(p, ivec2(0), most), 0), b = texelFetch(uMet, clamp(p + ivec2(1, 0), ivec2(0), most), 0);
  vec4 c = texelFetch(uMet, clamp(p + ivec2(0, 1), ivec2(0), most), 0), d = texelFetch(uMet, clamp(p + 1, ivec2(0), most), 0);
  vec4 near = w.y < 0.5 ? (w.x < 0.5 ? a : b) : (w.x < 0.5 ? c : d), all = mix(mix(a, b, w.x), mix(c, d, w.x), w.y);
  vec4 off = max(max(abs(a - near), abs(b - near)), max(abs(c - near), abs(d - near)));
  return vec4(max(off.x, off.y) > 1.6 ? near.xy : all.xy, max(off.z, off.w) > 1.6 ? near.zw : all.zw);
}
void main() {
  vec2 uv = q / uReach * 0.5 + 0.5;
  vec4 met = meets(uv), gone = texture(uGone, uv);
  vec4 first = gas(met.xy), second = gas(met.zw);
  float dark = smoothstep(0.25, 0.75, gone.x), d = length(q);
  vec3 s = first.rgb + second.rgb * (1.0 - first.a);
  float hides = 1.0 - (1.0 - first.a) * (1.0 - second.a) * (1.0 - dark);
  // The light that went round it more than once: one thin ring on the edge of the dark.
  float px = 1.0 / (uAt.z * uScreen.z);
  float ring = exp(-pow((d - 2.66) / max(0.055, px), 2.0));
  s += vec3(1.0, 0.8, 0.56) * ring * (0.95 + 0.5 * q.x / d) * (1.0 - first.a * 0.7);
  // How it shines into the space round it.
  float edge = smoothstep(1.0, 0.55, length(q / uReach));
  vec3 glow = vec3(1.0, 0.46, 0.17) * (0.17 * exp(-abs(q.y) * 0.75 - abs(q.x) * 0.16) + 0.06 * exp(-d * 0.22)) * edge * (1.0 - dark);
  // The gas of the galaxy stands before it.
  vec2 at = gl_FragCoord.xy / (uScreen.xy * uScreen.z);
  float veil = mix(0.8, 1.0, smoothstep(0.05, 0.85, textureLod(uVeil, at, 1.5).a)) * uHow.x;
  color = vec4(film(s * 1.25) + film(glow), hides) * veil;
}
`;
