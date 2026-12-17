// The galaxy (Yasser, 17 December 2026: his reference video of tilted rings in a navy sky, "put planets instead",
// "the system is like a tree graph", "the planets will be our buttons… every planet will have a name, when I press on
// it an animation takes me to it and I see it connect to other planets: those are the pages").
//
// Two groups share one sky:
// - the map: one named planet per page, joined as a tree from the sun in the middle (the company). It sways a little
//   but never tumbles, so its planets stay easy to press. The camera flies from planet to planet.
// - the field: the reference's sky behind it, about a hundred small ringed planets linked as their own faint tree,
//   slowly tumbling.
// Every planet sits in the dark middle of its own ring of dust (the reference's points, wobble, colour ramp and
// twinkle). Plain WebGL 2, no library. Light theme: the same sky drawn as ink on paper (multiplied, not added).

const TAU = Math.PI * 2;

/** The reference's numbers (the scene prompt with Yasser's chosen settings). */
const P = {
  galaxyCount: 107,
  spread: 12.5,
  flattenY: 0.84,
  concentration: 4,
  R: 1.7,
  tumbleSpeed: 0.125,
  wobbleAmount: 0.175,
  wobbleSpeed: 0.35,
  gradientPow: 1.4,
  twinkleAmount: 0.87,
  twinkleSpeed: 4,
  atmoCount: 350,
  atmoSize: 14,
  atmoSpeed: 0.8,
};

export type Rgb = [number, number, number];
export interface SkyColors {
  bg: Rgb;
  core: Rgb;
  mid: Rgb;
  rim: Rgb;
  twinkle: Rgb;
  flameA: Rgb;
  flameB: Rgb;
  mote: Rgb;
  /** The planets' own colours. */
  planets: Rgb[];
  light: boolean;
}

/** One page on the map. The first node is the sun (no parent); every other one hangs from an earlier node. */
export interface SkyNode {
  key: string;
  parent: number | null;
}

/**
 * What the camera shows: one planet of the map with the planets it links to (or the whole map), fitted into a part of
 * the screen (CSS px). Its branch is turned upright, the planet it hangs from above it.
 */
export interface SkyView {
  focus: number;
  whole: boolean;
  area: { x: number; y: number; w: number; h: number };
  screen: { w: number; h: number };
  /** The camera's distance, when it is set rather than fitted. */
  distance?: number;
}

export interface Sky {
  setColors(c: SkyColors): void;
  /** Moves the camera; `animate` flies there (a short arc out and back in), otherwise it jumps. */
  setView(v: SkyView, animate: boolean): void;
  /** The planet under the pointer or the keyboard: it lights up with its links. -1 for none. */
  setHover(i: number): void;
  resize(): void;
  /** Draws one frame; `still` draws a finished picture with no movement (reduce motion). */
  frame(nowMs: number, still?: boolean): void;
  /**
   * After each frame: for every map planet its place on the screen in CSS px: x, y, the planet's radius, and 1 when
   * it is in front of the camera (0 behind it). Four numbers per planet.
   */
  onPlace?: (places: Float32Array) => void;
  destroy(): void;
}

/** The same sky on every visit: a small seeded random. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rotates v by Euler angles in three.js's XYZ order (Rx · Ry · Rz · v). */
function rotate(v: Rgb, ax: number, ay: number, az: number): Rgb {
  let [x, y, z] = v;
  let c = Math.cos(az), s = Math.sin(az);
  [x, y] = [c * x - s * y, s * x + c * y];
  c = Math.cos(ay); s = Math.sin(ay);
  [x, z] = [c * x + s * z, -s * x + c * z];
  c = Math.cos(ax); s = Math.sin(ax);
  [y, z] = [c * y - s * z, s * y + c * z];
  return [x, y, z];
}

// ─── Matrices (column-major, like WebGL) ───

type M4 = Float32Array;

function mul(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}

/** Turned by ax about x after ay about y (Rx · Ry), then moved by (tx, ty, tz). */
function model(ax: number, ay: number, tx = 0, ty = 0, tz = 0): M4 {
  const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay);
  const m = new Float32Array(16);
  m[0] = cy; m[1] = sx * sy; m[2] = -cx * sy;
  m[5] = cx; m[6] = sx;
  m[8] = sy; m[9] = -sx * cy; m[10] = cx * cy;
  m[12] = tx; m[13] = ty; m[14] = tz;
  m[15] = 1;
  return m;
}

/** A camera at eye looking at target, turned so that `up` (in the x-y plane, an angle) points up on the screen. */
function lookAt(eye: Rgb, target: Rgb, upAngle: number): M4 {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  const zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;
  const ux = Math.cos(upAngle), uy = Math.sin(upAngle);
  // x = up × z, y = z × x
  let xx = uy * zz, xy = -ux * zz, xz = ux * zy - uy * zx;
  const xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const m = new Float32Array(16);
  m[0] = xx; m[4] = xy; m[8] = xz;
  m[1] = yx; m[5] = yy; m[9] = yz;
  m[2] = zx; m[6] = zy; m[10] = zz;
  m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  m[15] = 1;
  return m;
}

/** A perspective whose middle is moved to (sx, sy) on the screen (-1…1), so the planet in focus can sit off-centre. */
function perspective(fovy: number, aspect: number, near: number, far: number, sx: number, sy: number): M4 {
  const f = 1 / Math.tan(fovy / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[8] = -sx;
  m[9] = -sy;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

// ─── Shaders ───

const BG_VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

// The reference's corner flames over the night, as it gave them (without the empty bloom textures).
const BG_FS = `#version 300 es
precision highp float;
uniform float uTime; uniform vec3 uFA; uniform vec3 uFB; uniform vec3 uBg; uniform float uLight;
in vec2 vUv; out vec4 o;
vec3 warp3d(vec3 pos, float t) {
  float curv = .8, a = 1.9, b = 0.7; pos *= 2.;
  pos.x += curv * sin(t + a * pos.y) + t * b; pos.y += curv * cos(t + a * pos.x);
  pos.y += curv * sin(t + a * pos.z) + t * b; pos.z += curv * cos(t + a * pos.y);
  pos.z += curv * sin(t + a * pos.x) + t * b; pos.x += curv * cos(t + a * pos.z);
  return 0.5 + 0.5 * cos(pos.xyz + vec3(1, 2, 4));
}
void main() {
  vec2 uv = 2. * vUv - 1.;
  vec3 w = pow(warp3d(vec3(uv.x, sin(uv.y), uv.y), uTime * 1.5), vec3(1.5));
  vec3 col = 1.5 * uFA * w.x; col *= w.y; col += uFB * w.z;
  col *= smoothstep(0.6, 1., abs(uv.y));
  col *= smoothstep(-.5, 1., -uv.y * uv.x); col *= smoothstep(-.5, 1., -uv.y * uv.x);
  if (uLight > 0.5) {
    vec3 bg = uBg * (1.0 - 0.05 * length(uv));
    float k = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);
    o = vec4(mix(bg, uFA * 0.92 + 0.08, k * 0.35), 1.0);
  } else {
    vec3 bg = uBg * (1.0 - 0.4 * length(uv));
    o = vec4(bg + col * 0.2, 1.0);
  }
}`;

// The ring dust: the reference's points, with its wobble, its colour ramp and its twinkle. aGroup: 0 the map, 1 the
// field. The ring of the planet in focus (or under the pointer) burns brighter.
const STAR_VS = `#version 300 es
in vec3 aPos; in float aShell; in float aSize; in float aId; in float aWob; in float aGroup; in float aNode;
uniform mat4 uMap; uniform mat4 uField; uniform mat4 uP; uniform float uTime; uniform float uAnimate;
uniform float uWobA; uniform float uWobS; uniform float uPx; uniform float uFocus; uniform float uHover;
out float vShell; out float vId; out float vBoost;
void main() {
  vShell = aShell; vId = aId;
  vBoost = aGroup > 0.5 ? 0.75 : (abs(aNode - uFocus) < 0.5 ? 1.9 : abs(aNode - uHover) < 0.5 ? 1.6 : 1.0);
  float ph = aId * 6.2831853;
  vec3 wob = vec3(sin(uTime * uWobS + ph), cos(uTime * uWobS * 1.3 + ph), sin(uTime * uWobS * 0.7 + ph)) * uWobA * aWob;
  vec4 mv = (aGroup > 0.5 ? uField : uMap) * vec4(aPos + wob, 1.0);
  gl_PointSize = max(aSize / -mv.z * (0.5 + 0.5 * uAnimate) * uPx, 1.0);
  vec4 res = uP * mv;
  float a = pow(uAnimate, 0.6);
  res.xy *= clamp(2.0 * a + pow(aId, 0.7) - 1.0, 0.0, 1.0);
  gl_Position = res;
}`;
const STAR_FS = `#version 300 es
precision highp float;
uniform float uTime; uniform float uOpacity; uniform float uLight;
uniform vec3 uCore; uniform vec3 uMid; uniform vec3 uRim; uniform vec3 uTw;
uniform float uGP; uniform float uTwA; uniform float uTwS;
in float vShell; in float vId; in float vBoost; out vec4 o;
vec3 grad3(vec3 a, vec3 b, vec3 c, float t) {
  return t < 0.5 ? mix(a, b, t * 2.0) : mix(b, c, clamp((t - 0.5) * 2.0, 0.0, 1.0));
}
void main() {
  float t = pow(vShell, uGP);
  vec3 col = grad3(uCore, uMid, uRim, t);
  float tw = 0.5 + 0.5 * sin(uTime * uTwS + vId * 100.0);
  col = mix(col, uTw, tw * uTwA * (1.0 - t));
  col *= (0.45 + 0.85 * (1.0 - t)) * vBoost;
  float tex = 1.0 - smoothstep(0.5, 1.0, length(2.0 * gl_PointCoord - 1.0));
  if (uLight > 0.5) o = vec4(mix(vec3(1.0), col, min(1.0, tex * uOpacity * 0.5 * vBoost)), 1.0);
  else o = vec4(col * tex, tex * uOpacity);
}`;

// A planet: a lit sphere drawn on one point (uGlow = 1), or its soft glow around it (uGlow > 1).
const PLANET_VS = `#version 300 es
in vec3 aCenter; in float aRadius; in vec3 aColA; in vec3 aColB; in float aSeed; in float aSun; in float aGroup; in float aNode;
uniform mat4 uMap; uniform mat4 uField; uniform mat4 uP; uniform float uAnimate; uniform float uProj; uniform float uGlow;
uniform float uFocus; uniform float uHover;
out vec3 vColA; out vec3 vColB; out float vSeed; out float vSun; out float vFade; out float vLit;
void main() {
  vColA = aColA; vColB = aColB; vSeed = aSeed; vSun = aSun;
  vLit = aGroup > 0.5 ? 0.0 : (abs(aNode - uFocus) < 0.5 ? 1.0 : abs(aNode - uHover) < 0.5 ? 0.7 : 0.25);
  vec4 mv = (aGroup > 0.5 ? uField : uMap) * vec4(aCenter, 1.0);
  float px = aRadius * uProj / max(-mv.z, 0.1) * smoothstep(0.2, 1.0, uAnimate);
  gl_PointSize = min(px * 2.0 * uGlow, 1024.0);
  vFade = (1.0 - smoothstep(16.0, 30.0, -mv.z)) * (aGroup > 0.5 ? 0.7 : 1.0);
  gl_Position = uP * mv;
}`;
const PLANET_FS = `#version 300 es
precision highp float;
uniform float uTime; uniform float uOpacity; uniform float uGlow; uniform float uLight; uniform vec3 uTw; uniform vec3 uBg;
in vec3 vColA; in vec3 vColB; in float vSeed; in float vSun; in float vFade; in float vLit; out vec4 o;
void main() {
  vec2 p = (gl_PointCoord * 2.0 - 1.0) * uGlow; p.y = -p.y;
  float r2 = dot(p, p);
  if (uGlow > 1.0) {
    // The glow: only outside the planet's edge, fading out. Stronger round the planet in focus.
    float r = sqrt(r2);
    if (r < 0.98) discard;
    float g = exp(-(r - 1.0) * (vSun > 0.5 ? 1.6 : 3.0)) * (1.0 - smoothstep(uGlow * 0.8, uGlow, r));
    vec3 c = mix(vColB, uTw, 0.45) * g * (vSun > 0.5 ? 0.4 : 0.1 + 0.4 * vLit) * vFade;
    o = vec4(c * uOpacity, 1.0);
    return;
  }
  if (r2 > 1.0) discard;
  vec3 n = vec3(p, sqrt(1.0 - r2));
  vec3 L = normalize(vec3(-0.55, 0.55, 0.62));
  float lit = smoothstep(-0.2, 0.75, dot(n, L));
  // Soft bands, tipped by each planet's own angle, drifting slowly.
  float tilt = vSeed * 3.0;
  vec2 q = vec2(cos(tilt) * n.x - sin(tilt) * n.y, sin(tilt) * n.x + cos(tilt) * n.y);
  float band = 0.5 + 0.5 * sin(q.y * (4.0 + vSeed * 7.0) + sin(q.x * 3.0 + vSeed * 30.0 + uTime * 0.12) * 0.9);
  vec3 base = mix(vColA, vColB, band * 0.75);
  vec3 col;
  if (vSun > 0.5) {
    // The sun in the middle (the company) gives its own light: bright in the middle, darker and bluer at the rim,
    // with slow currents on its face.
    float core = pow(n.z, 0.8);
    float flow = 0.5 + 0.5 * sin(n.y * 5.0 + sin(n.x * 3.0 + uTime * 0.2) * 0.8 + uTime * 0.08);
    vec3 face = mix(vColA * 0.55, vColB, core);
    col = face * (0.45 + 0.5 * core) * (0.96 + 0.06 * flow);
  } else {
    base = mix(base, uBg + 0.08, 0.28 - 0.18 * vLit);
    col = base * (0.05 + (0.75 + 0.35 * vLit) * lit);
    float fres = pow(1.0 - n.z, 2.6);
    col += mix(vColB, uTw, 0.55) * fres * (0.25 + 0.6 * lit + 0.6 * vLit);
  }
  if (uLight < 0.5) col = mix(uBg, col, vFade);
  float edge = 1.0 - smoothstep(0.92, 1.0, r2);
  o = vec4(col, edge * uOpacity);
}`;

// The tree's links, drawn as thin bands that keep their width on the screen. Small lights run outward along them.
// The links of the planet in focus (or under the pointer) are wider and brighter.
const LINK_VS = `#version 300 es
in vec2 aCorner; in vec3 aA; in vec3 aB; in float aGroup; in float aNodeA; in float aNodeB; in float aSeed;
uniform mat4 uMap; uniform mat4 uField; uniform mat4 uP; uniform vec2 uRes; uniform float uFocus; uniform float uHover; uniform float uPx;
out float vT; out float vSeed; out float vFade; out float vHi; out float vAcross; out float vGroup;
void main() {
  mat4 mv = aGroup > 0.5 ? uField : uMap;
  vec4 a = mv * vec4(aA, 1.0); vec4 b = mv * vec4(aB, 1.0);
  vec4 ca = uP * a; vec4 cb = uP * b;
  vec2 sa = ca.xy / max(ca.w, 0.01) * uRes * 0.5; vec2 sb = cb.xy / max(cb.w, 0.01) * uRes * 0.5;
  vec2 dir = normalize(sb - sa + vec2(1e-4)); vec2 nrm = vec2(-dir.y, dir.x);
  bool focus = abs(aNodeA - uFocus) < 0.5 || abs(aNodeB - uFocus) < 0.5;
  bool hover = abs(aNodeA - uHover) < 0.5 || abs(aNodeB - uHover) < 0.5;
  vHi = aGroup > 0.5 ? 0.0 : focus ? 1.0 : hover ? 0.75 : 0.3;
  float width = (aGroup > 0.5 ? 1.0 : 1.2 + 1.6 * vHi) * uPx;
  vec4 c = aCorner.x < 0.5 ? ca : cb;
  c.xy += nrm * aCorner.y * width / uRes * 2.0 * c.w;
  vT = aCorner.x; vSeed = aSeed; vAcross = aCorner.y; vGroup = aGroup;
  vFade = 1.0 - smoothstep(14.0, 28.0, -(aCorner.x < 0.5 ? a.z : b.z));
  gl_Position = c;
}`;
const LINK_FS = `#version 300 es
precision highp float;
uniform float uTime; uniform float uOpacity; uniform float uLight; uniform vec3 uA; uniform vec3 uB;
in float vT; in float vSeed; in float vFade; in float vHi; in float vAcross; in float vGroup; out vec4 o;
void main() {
  float run = fract(uTime * (0.16 + 0.12 * vSeed + 0.15 * vHi) + vSeed * 7.0);
  float pulse = exp(-pow((vT - run) * 9.0, 2.0));
  float soft = 1.0 - smoothstep(0.35, 1.0, abs(vAcross));
  float base = vGroup > 0.5 ? 0.1 : 0.22 + 0.5 * vHi;
  float a = (base + (0.6 + 0.6 * vHi) * pulse) * vFade * uOpacity * soft;
  vec3 c = mix(uA, uB, vT);
  if (uLight > 0.5) o = vec4(mix(vec3(1.0), c, min(1.0, a * 0.8)), 1.0);
  else o = vec4(c * a, 1.0);
}`;

// The drifting motes, held in front of the camera (the reference's ambient motes).
const MOTE_VS = `#version 300 es
in vec3 aPos; in float aSize;
uniform float uTime; uniform vec2 uRes; uniform mat4 uP;
out float vA;
vec3 warp(vec3 p, float t){ float c=0.9,a=1.9,b=0.02,s=0.05; p*=2.;
  p.x+=c*sin(s*t+a*p.y)+t*b; p.y+=c*cos(s*t+a*p.x); p.y+=c*sin(s*t+a*p.z)+t*b;
  p.z+=c*cos(s*t+a*p.y); p.z+=c*sin(s*t+a*p.x)+t*b; p.x+=c*cos(s*t+a*p.z);
  return cos(p+vec3(1,2,4)); }
void main(){
  vec3 v = aPos * 4.0 + warp(aPos, uTime) * 1.2;
  vec4 mv = vec4(v, 1.0);
  float r = length(v); float farF = 1.0 - smoothstep(5.0, 6.5, r); float nearF = smoothstep(0.0, 0.5, -mv.z);
  vA = farF * nearF;
  gl_PointSize = max(aSize * uRes.y / 900.0 / max(-mv.z, 0.05), 1.0);
  gl_Position = uP * mv;
}`;
const MOTE_FS = `#version 300 es
precision highp float;
uniform vec3 uColor; uniform float uLight; in float vA; out vec4 o;
void main(){ vec2 p = gl_PointCoord - 0.5; float l = length(p); if (l > 0.5) discard;
  float tex = smoothstep(0.5, 0.0, l);
  if (uLight > 0.5) o = vec4(mix(vec3(1.0), uColor, tex * vA * 0.35), 1.0);
  else o = vec4(uColor * tex, tex * vA * 0.55); }`;

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const make = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, make(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, make(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "program");
  const loc = new Map<string, WebGLUniformLocation | null>();
  const u = (name: string) => {
    if (!loc.has(name)) loc.set(name, gl.getUniformLocation(prog, name));
    return loc.get(name)!;
  };
  return { prog, u };
}

/** One vertex array: each attribute is [name, size, data, per-instance]. */
function buffers(gl: WebGL2RenderingContext, prog: WebGLProgram, attrs: [string, number, Float32Array, boolean?][]) {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const bufs: WebGLBuffer[] = [];
  for (const [name, size, data, instanced] of attrs) {
    const at = gl.getAttribLocation(prog, name);
    if (at < 0) continue;
    const b = gl.createBuffer()!;
    bufs.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
    if (instanced) gl.vertexAttribDivisor(at, 1);
  }
  gl.bindVertexArray(null);
  return { vao, bufs };
}

interface Body {
  o: Rgb;
  /** The planet's radius; its ring is a little more than twice as wide. */
  r: number;
  ring: number;
  rx: number;
  ry: number;
  rz: number;
  ecc: number;
  thick: number;
  seed: number;
  group: 0 | 1;
  node: number;
  sun: boolean;
}

/**
 * Where each page planet sits: the sun in the middle, its children on a wide ring round it (a little in front and
 * behind, for depth), and their children fanned out further along the same direction.
 */
export function layoutMap(nodes: SkyNode[]): Rgb[] {
  const rand = rng(77);
  const kids = nodes.map((_, i) => nodes.map((n, j) => (n.parent === i ? j : -1)).filter((j) => j >= 0));
  const pos: Rgb[] = nodes.map(() => [0, 0, 0]);
  const angle: number[] = nodes.map(() => 0);
  const first = kids[0] ?? [];
  first.forEach((k, idx) => {
    const a = -Math.PI / 2 + (idx / Math.max(1, first.length)) * TAU + 0.35;
    angle[k] = a;
    pos[k] = [Math.cos(a) * 4.2, Math.sin(a) * 3.1, (rand() - 0.5) * 1.6];
  });
  const place = (i: number, depth: number) => {
    const list = kids[i];
    list.forEach((k, idx) => {
      const spread = Math.min(1.7, 0.75 * list.length);
      const a = angle[i] + (list.length === 1 ? 0.25 : -spread / 2 + (idx / (list.length - 1)) * spread);
      angle[k] = a;
      const d = 2.1 - depth * 0.2;
      pos[k] = [pos[i][0] + Math.cos(a) * d, pos[i][1] + Math.sin(a) * d * 0.85, pos[i][2] + (rand() - 0.5) * 1.2];
      place(k, depth + 1);
    });
  };
  first.forEach((k) => place(k, 1));
  return pos;
}

/** The scene's shapes: the page planets and the field's planets, their ring dust, the two trees' links, the motes. */
function build(stars: number, nodes: SkyNode[]) {
  const rand = rng(1217);
  const bodies: Body[] = [];
  const mapPos = layoutMap(nodes);
  const depth = (i: number): number => (nodes[i].parent == null ? 0 : 1 + depth(nodes[i].parent!));
  nodes.forEach((_, i) => {
    const d = depth(i);
    const r = d === 0 ? 0.42 : d === 1 ? 0.26 : 0.19;
    bodies.push({ o: mapPos[i], r, ring: r * 2.5, rx: 0.9 + rand() * 0.9, ry: rand() * Math.PI, rz: (rand() - 0.5) * 0.9, ecc: 0.5 + 0.35 * rand(), thick: 0.06 + 0.05 * rand(), seed: rand(), group: 0, node: i, sun: d === 0 });
  });
  const K = P.galaxyCount;
  const SP = P.spread;
  for (let k = 0; k < K; k++) {
    const size = 0.18 + 0.34 * rand();
    bodies.push({
      o: [(rand() - 0.5) * 2 * SP, (rand() - 0.5) * 2 * SP * P.flattenY, (rand() - 0.5) * 2 * SP * 0.6],
      r: size * P.R * 0.27,
      ring: size * P.R,
      rx: rand() * Math.PI,
      ry: rand() * Math.PI,
      rz: rand() * Math.PI,
      ecc: 0.45 + 0.42 * rand(),
      thick: 0.06 + 0.05 * rand(),
      seed: rand(),
      group: 1,
      node: -1,
      sun: false,
    });
  }

  // The ring dust: most points right on the ring's edge (a crisp ellipse, like the reference), a few inside, and a
  // haze round it that drifts with the full wobble. The page planets get a denser ring.
  const weights = bodies.map((b) => (b.group === 0 ? 3.2 : 1));
  const total = weights.reduce((s, w) => s + w, 0);
  const counts = weights.map((w) => Math.floor((w / total) * stars));
  const N = counts.reduce((s, c) => s + c, 0);
  const pos = new Float32Array(N * 3);
  const shell = new Float32Array(N);
  const size = new Float32Array(N);
  const id = new Float32Array(N);
  const wob = new Float32Array(N);
  const group = new Float32Array(N);
  const node = new Float32Array(N);
  let i = 0;
  bodies.forEach((f, bi) => {
    for (let c = 0; c < counts[bi]; c++, i++) {
      const th = rand() * TAU;
      const inner = rand() < 0.1;
      const rad = inner ? 0.45 + 0.5 * rand() : 1 - Math.pow(rand(), P.concentration) * 0.22;
      const haze = rand() < 0.22 ? 1 + rand() * 0.9 : 1;
      const ring = f.ring * rad * haze;
      const y = (rand() - 0.5) * 2 * f.thick * f.ring * rad * 0.6;
      const v = rotate([ring * Math.cos(th), y, ring * f.ecc * Math.sin(th)], f.rx, f.ry, f.rz);
      pos[i * 3] = v[0] + f.o[0];
      pos[i * 3 + 1] = v[1] + f.o[1];
      pos[i * 3 + 2] = v[2] + f.o[2];
      shell[i] = haze > 1 ? 0.45 + 0.55 * rand() : inner ? 0.6 + 0.4 * rand() : Math.min(1, (1 - rad) * 1.6 + 0.05 * rand());
      size[i] = 6 + 9 * rand();
      id[i] = rand();
      wob[i] = (haze > 1 ? 1 : 0.18) * (f.group === 0 ? 0.6 : 1);
      group[i] = f.group;
      node[i] = f.node;
    }
  });

  const B = bodies.length;
  const center = new Float32Array(B * 3);
  const radius = new Float32Array(B);
  const seed = new Float32Array(B);
  const sun = new Float32Array(B);
  const bGroup = new Float32Array(B);
  const bNode = new Float32Array(B);
  bodies.forEach((b, k) => {
    center.set(b.o, k * 3);
    radius[k] = b.r;
    seed[k] = b.seed;
    sun[k] = b.sun ? 1 : 0;
    bGroup[k] = b.group;
    bNode[k] = b.node;
  });

  // The links: the map's own tree, and a faint tree through the field (each field planet hangs from the nearest one
  // closer to the middle).
  const la: number[] = [], lb: number[] = [], lg: number[] = [], lna: number[] = [], lnb: number[] = [], ls: number[] = [];
  nodes.forEach((n, k) => {
    if (n.parent == null) return;
    la.push(...mapPos[n.parent]);
    lb.push(...mapPos[k]);
    lg.push(0);
    lna.push(n.parent);
    lnb.push(k);
    ls.push(rand());
  });
  const field = bodies.filter((b) => b.group === 1);
  const order = field.map((f) => ({ f, d: Math.hypot(...f.o) })).sort((a, b) => a.d - b.d);
  const placed: Body[] = [];
  for (const { f } of order) {
    if (placed.length) {
      let best = placed[0];
      let bestD = Infinity;
      for (const p of placed) {
        const d = Math.hypot(p.o[0] - f.o[0], p.o[1] - f.o[1], p.o[2] - f.o[2]);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      la.push(...best.o);
      lb.push(...f.o);
      lg.push(1);
      lna.push(-1);
      lnb.push(-1);
      ls.push(rand());
    }
    placed.push(f);
  }

  const motes = Math.round(P.atmoCount);
  const mPos = new Float32Array(motes * 3);
  const mSize = new Float32Array(motes);
  for (let m = 0; m < motes; m++) {
    mPos.set([2 * rand() - 1, 2 * rand() - 1, 2 * rand() - 1], m * 3);
    mSize[m] = P.atmoSize * (0.4 + rand());
  }

  return {
    mapPos,
    N, pos, shell, size, id, wob, group, node,
    B, center, radius, seed, sun, bGroup, bNode,
    links: ls.length,
    la: new Float32Array(la), lb: new Float32Array(lb), lg: new Float32Array(lg), lna: new Float32Array(lna), lnb: new Float32Array(lnb), ls: new Float32Array(ls),
    motes, mPos, mSize,
  };
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const grow = (x: number) => {
  const k = Math.max(0, Math.min(1, (x - 0.2) / 0.8));
  return k * k * (3 - 2 * k);
};

export function createSky(canvas: HTMLCanvasElement, opts: { stars: number; maxDpr: number; nodes: SkyNode[] }): Sky | null {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, premultipliedAlpha: false, powerPreference: "low-power" });
  if (!gl) return null;

  const data = build(opts.stars, opts.nodes);
  const bg = compile(gl, BG_VS, BG_FS);
  const star = compile(gl, STAR_VS, STAR_FS);
  const planet = compile(gl, PLANET_VS, PLANET_FS);
  const linkP = compile(gl, LINK_VS, LINK_FS);
  const mote = compile(gl, MOTE_VS, MOTE_FS);

  const quad = buffers(gl, bg.prog, [["aPos", 2, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])]]);
  const starV = buffers(gl, star.prog, [
    ["aPos", 3, data.pos],
    ["aShell", 1, data.shell],
    ["aSize", 1, data.size],
    ["aId", 1, data.id],
    ["aWob", 1, data.wob],
    ["aGroup", 1, data.group],
    ["aNode", 1, data.node],
  ]);
  // A link is two triangles (a band) drawn once per link.
  const linkV = buffers(gl, linkP.prog, [
    ["aCorner", 2, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1])],
    ["aA", 3, data.la, true],
    ["aB", 3, data.lb, true],
    ["aGroup", 1, data.lg, true],
    ["aNodeA", 1, data.lna, true],
    ["aNodeB", 1, data.lnb, true],
    ["aSeed", 1, data.ls, true],
  ]);
  const moteV = buffers(gl, mote.prog, [
    ["aPos", 3, data.mPos],
    ["aSize", 1, data.mSize],
  ]);
  let planetV: ReturnType<typeof buffers> | null = null;

  let colors: SkyColors | null = null;
  let rotX = 0;
  let rotY = 0;
  let lastT = 0;
  let start = -1;
  let dpr = 1;
  let cssW = 1;
  let cssH = 1;
  let aspect = 1;
  let projScale = 1;
  let hover = -1;
  const places = new Float32Array(opts.nodes.length * 4);

  // The camera: where it looks (a point), how far it stands, and where that point sits on the screen.
  type Cam = { f: Rgb; d: number; sx: number; sy: number; a: number; focus: number };
  let cam: Cam = { f: [0, 0, 0], d: 14, sx: 0, sy: 0, a: Math.PI / 2, focus: 0 };
  let flight: { from: Cam; to: Cam; t0: number; dur: number } | null = null;
  let pending: Cam | null = null;

  const camAt = (now: number): Cam => {
    if (!flight) return cam;
    const k = Math.min(1, (now - flight.t0) / flight.dur);
    if (k >= 1) {
      cam = flight.to;
      flight = null;
      return cam;
    }
    const e = ease(k);
    const { from, to } = flight;
    const lerp = (a: number, b: number) => a + (b - a) * e;
    // An arc: the camera pulls back a little on the way, so you see where you are going.
    const lift = Math.sin(Math.PI * k) * Math.min(4, 0.6 + Math.hypot(to.f[0] - from.f[0], to.f[1] - from.f[1]) * 0.45);
    return {
      f: [lerp(from.f[0], to.f[0]), lerp(from.f[1], to.f[1]), lerp(from.f[2], to.f[2])],
      d: lerp(from.d, to.d) + lift,
      sx: lerp(from.sx, to.sx),
      sy: lerp(from.sy, to.sy),
      // The turn takes the short way round.
      a: from.a + (((((to.a - from.a) % TAU) + 3 * Math.PI) % TAU) - Math.PI) * e,
      focus: k > 0.5 ? to.focus : from.focus,
    };
  };

  /** The camera that fits the planet in focus and its links (or the whole map) into the given part of the screen. */
  const fit = (v: SkyView): Cam => {
    const pos = data.mapPos;
    const F = pos[v.focus] ?? [0, 0, 0];
    const parent = opts.nodes[v.focus]?.parent;
    const show = v.whole
      ? pos.map((_, i) => i)
      : [v.focus, ...(parent != null ? [parent] : []), ...opts.nodes.flatMap((n, i) => (n.parent === v.focus ? [i] : []))];
    // Upright: the planet it hangs from straight above it.
    const a = v.whole || parent == null ? Math.PI / 2 : Math.atan2(pos[parent][1] - F[1], pos[parent][0] - F[0]);
    // Aimed between the planet and the middle of its links, closer to the planet.
    const mid = show.reduce<Rgb>((m, i) => [m[0] + pos[i][0], m[1] + pos[i][1], m[2] + pos[i][2]], [0, 0, 0]).map((x) => x / show.length) as Rgb;
    const target: Rgb = v.whole ? [0, 0, 0] : [F[0] * 0.55 + mid[0] * 0.45, F[1] * 0.55 + mid[1] * 0.45, F[2] * 0.55 + mid[2] * 0.45];
    const ux = Math.cos(a), uy = Math.sin(a), rx = uy, ry = -ux;
    let across = 0, along = 0;
    for (const i of show) {
      const dx = pos[i][0] - target[0], dy = pos[i][1] - target[1];
      across = Math.max(across, Math.abs(dx * rx + dy * ry) + 0.8);
      along = Math.max(along, Math.abs(dx * ux + dy * uy) + 0.8);
    }
    const tan = Math.tan((22.5 * Math.PI) / 180);
    const H = v.screen.h;
    const halfW = Math.max(60, v.area.w / 2 - 40);
    const halfH = Math.max(60, v.area.h / 2 - 50);
    const d = v.distance ?? Math.min(22, Math.max(4.5, (across * H) / (2 * tan * halfW), (along * H) / (2 * tan * halfH)));
    return {
      f: target,
      d,
      sx: ((v.area.x + v.area.w / 2) / v.screen.w) * 2 - 1,
      sy: 1 - ((v.area.y + v.area.h / 2) / v.screen.h) * 2,
      a,
      focus: v.focus,
    };
  };

  const sky: Sky = {
    setColors(c) {
      colors = c;
      if (planetV) {
        gl.deleteVertexArray(planetV.vao);
        planetV.bufs.forEach((b) => gl.deleteBuffer(b));
      }
      const colA = new Float32Array(data.B * 3);
      const colB = new Float32Array(data.B * 3);
      for (let k = 0; k < data.B; k++) {
        const s = data.seed[k];
        if (data.sun[k]) {
          colA.set(c.flameA, k * 3);
          colB.set(c.mote, k * 3);
        } else {
          colA.set(c.planets[Math.floor(s * c.planets.length) % c.planets.length], k * 3);
          colB.set(c.planets[Math.floor(s * 97) % c.planets.length], k * 3);
        }
      }
      planetV = buffers(gl, planet.prog, [
        ["aCenter", 3, data.center],
        ["aRadius", 1, data.radius],
        ["aColA", 3, colA],
        ["aColB", 3, colB],
        ["aSeed", 1, data.seed],
        ["aSun", 1, data.sun],
        ["aGroup", 1, data.bGroup],
        ["aNode", 1, data.bNode],
      ]);
    },
    setView(v, animate) {
      const to = fit(v);
      if (animate) {
        pending = to;
        return;
      }
      flight = null;
      pending = null;
      cam = to;
    },
    setHover(i) {
      hover = i;
    },
    resize() {
      dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr);
      cssW = Math.max(1, canvas.clientWidth);
      cssH = Math.max(1, canvas.clientHeight);
      const w = Math.round(cssW * dpr);
      const h = Math.round(cssH * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      aspect = w / h;
      projScale = h / (2 * Math.tan((22.5 * Math.PI) / 180));
    },
    frame(nowMs, still = false) {
      if (!colors || !planetV) return;
      const c = colors;
      if (start < 0) start = nowMs;
      if (pending) {
        flight = { from: camAt(nowMs), to: pending, t0: nowMs, dur: 1100 };
        pending = null;
      }
      const t = still ? 12 : nowMs / 1000;
      const dt = still ? 0 : Math.min(0.05, lastT ? t - lastT : 0);
      lastT = t;

      // The arrival: the points open out over 2 s and everything fades in.
      const since = still ? 1e9 : nowMs - start;
      const ta = Math.min(1, since / 2000);
      const animate = ta * ta * (3 - 2 * ta);
      const opacity = still ? 1 : Math.min(1, since / 900);

      const view = camAt(still ? Infinity : nowMs);
      const eye: Rgb = [view.f[0] + Math.sin(t * 0.05) * 0.25, view.f[1] + Math.sin(t * 0.04) * 0.15, view.f[2] + view.d];
      const V = lookAt(eye, view.f, view.a);
      const proj = perspective((45 * Math.PI) / 180, aspect, 0.1, 80, view.sx, view.sy);

      // The map only sways; the field tumbles slowly behind it.
      rotY += P.tumbleSpeed * dt;
      rotX += P.tumbleSpeed * 0.35 * dt;
      const sway = still ? 0 : 1;
      const mapM = mul(V, model(Math.sin(t * 0.09) * 0.05 * sway, Math.sin(t * 0.07) * 0.1 * sway));
      const fieldM = mul(V, model(rotX, rotY, 0, 0, -9));
      const light = c.light ? 1 : 0;
      const focus = view.focus;

      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // 1. The night (or the paper) and its corner glows.
      gl.disable(gl.BLEND);
      gl.useProgram(bg.prog);
      gl.uniform1f(bg.u("uTime"), t);
      gl.uniform3fv(bg.u("uFA"), c.flameA);
      gl.uniform3fv(bg.u("uFB"), c.flameB);
      gl.uniform3fv(bg.u("uBg"), c.bg);
      gl.uniform1f(bg.u("uLight"), light);
      gl.bindVertexArray(quad.vao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.enable(gl.BLEND);
      const add = () => (light ? gl.blendFunc(gl.DST_COLOR, gl.ZERO) : gl.blendFunc(gl.SRC_ALPHA, gl.ONE));
      const common = (u: (n: string) => WebGLUniformLocation | null) => {
        gl.uniformMatrix4fv(u("uMap"), false, mapM);
        gl.uniformMatrix4fv(u("uField"), false, fieldM);
        gl.uniformMatrix4fv(u("uP"), false, proj);
        gl.uniform1f(u("uTime"), t);
        gl.uniform1f(u("uLight"), light);
        gl.uniform1f(u("uFocus"), focus);
        gl.uniform1f(u("uHover"), hover);
      };

      // 2. The links, under the planets.
      add();
      gl.useProgram(linkP.prog);
      common(linkP.u);
      gl.uniform2f(linkP.u("uRes"), canvas.width, canvas.height);
      gl.uniform1f(linkP.u("uPx"), dpr);
      gl.uniform1f(linkP.u("uOpacity"), opacity * animate);
      gl.uniform3fv(linkP.u("uA"), c.twinkle);
      gl.uniform3fv(linkP.u("uB"), c.rim);
      gl.bindVertexArray(linkV.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.links);

      // 3. The planets: solid, and they hide the ring dust behind them.
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(planet.prog);
      common(planet.u);
      gl.uniform1f(planet.u("uAnimate"), animate);
      gl.uniform1f(planet.u("uProj"), projScale);
      gl.uniform1f(planet.u("uOpacity"), opacity);
      gl.uniform3fv(planet.u("uTw"), c.twinkle);
      gl.uniform3fv(planet.u("uBg"), c.bg);
      gl.uniform1f(planet.u("uGlow"), 1);
      gl.bindVertexArray(planetV.vao);
      gl.drawArrays(gl.POINTS, 0, data.B);

      // 4. Their glow (night only), and 5. the ring dust in front of and round them.
      gl.depthMask(false);
      if (!light) {
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.uniform1f(planet.u("uGlow"), 2.6);
        gl.drawArrays(gl.POINTS, 0, data.B);
      }
      add();
      gl.useProgram(star.prog);
      common(star.u);
      gl.uniform1f(star.u("uAnimate"), animate);
      gl.uniform1f(star.u("uWobA"), P.wobbleAmount);
      gl.uniform1f(star.u("uWobS"), P.wobbleSpeed);
      gl.uniform1f(star.u("uPx"), Math.max(1, dpr * 0.85));
      gl.uniform1f(star.u("uOpacity"), opacity);
      gl.uniform3fv(star.u("uCore"), c.core);
      gl.uniform3fv(star.u("uMid"), c.mid);
      gl.uniform3fv(star.u("uRim"), c.rim);
      gl.uniform3fv(star.u("uTw"), c.twinkle);
      gl.uniform1f(star.u("uGP"), P.gradientPow);
      gl.uniform1f(star.u("uTwA"), P.twinkleAmount);
      gl.uniform1f(star.u("uTwS"), P.twinkleSpeed);
      gl.bindVertexArray(starV.vao);
      gl.drawArrays(gl.POINTS, 0, data.N);

      // 6. The motes drifting past the camera.
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(mote.prog);
      gl.uniform1f(mote.u("uTime"), t * P.atmoSpeed * 8);
      gl.uniform2f(mote.u("uRes"), canvas.width, canvas.height);
      gl.uniformMatrix4fv(mote.u("uP"), false, proj);
      gl.uniform3fv(mote.u("uColor"), light ? c.mid : c.mote);
      gl.uniform1f(mote.u("uLight"), light);
      gl.bindVertexArray(moteV.vao);
      gl.drawArrays(gl.POINTS, 0, data.motes);
      gl.bindVertexArray(null);

      // Where each page planet is on the screen, for its button and its name.
      if (sky.onPlace) {
        const PM = mul(proj, mapM);
        data.mapPos.forEach((p, k) => {
          const x = PM[0] * p[0] + PM[4] * p[1] + PM[8] * p[2] + PM[12];
          const y = PM[1] * p[0] + PM[5] * p[1] + PM[9] * p[2] + PM[13];
          const w = PM[3] * p[0] + PM[7] * p[1] + PM[11] * p[2] + PM[15];
          const front = w > 0.1;
          places[k * 4] = ((x / w) * 0.5 + 0.5) * cssW;
          places[k * 4 + 1] = (1 - ((y / w) * 0.5 + 0.5)) * cssH;
          places[k * 4 + 2] = ((data.radius[k] * projScale) / Math.max(w, 0.1) / dpr) * grow(animate);
          places[k * 4 + 3] = front ? 1 : 0;
        });
        sky.onPlace(places);
      }
    },
    // Frees the GPU memory. The context itself is kept: the same canvas may draw again (React mounts twice in
    // development), and a lost context could not.
    destroy() {
      for (const v of [quad, starV, linkV, moteV, planetV]) {
        if (!v) continue;
        gl.deleteVertexArray(v.vao);
        v.bufs.forEach((b) => gl.deleteBuffer(b));
      }
      planetV = null;
      for (const p of [bg, star, planet, linkP, mote]) gl.deleteProgram(p.prog);
    },
  };
  return sky;
}
