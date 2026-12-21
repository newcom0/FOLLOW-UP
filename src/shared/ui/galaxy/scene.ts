// The galaxy (Yasser, 17 December 2026): "the planets will be our buttons… every planet will have a name, when I press
// on it an animation takes me to it and I see it connect to other planets: those are the pages". Then: "I don't like
// the background, put it further behind… like a black hole with a very simple animation", and "make the planets
// better, use a library if you want (three.js)".
//
// Drawn with three.js: a star in the middle (the company) lights real planets round it (gas giants with bands and a
// storm, rocky worlds with seas, clouds and ice caps, ice worlds), each with a thin atmosphere and some with rings;
// glowing links join them as a tree with pulses running from parent to child; far behind them a black hole turns
// slowly in a sky of faint stars. A soft bloom makes the light glow (dark theme). Light theme: the same scene on
// paper, the black hole and the links drawn as ink. No pictures: every surface is made in its shader.

import * as THREE from "three";
import { HOLE_FS, HOLE_VS, holeUniforms } from "./black-hole";
import type { MoonLook } from "./moons";
import { buildGear, LOOK, type Gear } from "./gear";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

const TAU = Math.PI * 2;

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
  /** Fit only the planet and its moons (a page that is its moons): its other links may run off the screen. */
  tight?: boolean;
}

export interface Sky {
  setColors(c: SkyColors): void;
  /** Moves the camera; `animate` flies there (a short arc out and back in), otherwise it jumps. */
  setView(v: SkyView, animate: boolean): void;
  /** The planet under the pointer or the keyboard: it lights up with its links. -1 for none. */
  setHover(i: number): void;
  /**
   * The page's own things as small planets round the planet `owner` (the page on screen), joined to it. Their places
   * follow the map planets' in onPlace, and a hover index past the map planets is a moon.
   */
  setMoons(owner: number, moons: { tone: number; key?: string; look?: MoonLook }[], instant?: boolean): void;
  /** The mouse turns the galaxy: dx, dy in CSS px of a drag (held: the button is still down). */
  turn(dx: number, dy: number, held: boolean): void;
  /** The wheel brings the galaxy nearer (below 0) or sends it further. */
  zoom(delta: number): void;
  /** Turns the galaxy back to straight (a double-click, or flying to a page). */
  straighten(): void;
  resize(): void;
  /** Draws one frame; `still` draws a finished picture with no movement (reduce motion). */
  frame(nowMs: number, still?: boolean): void;
  /**
   * After each frame: for every map planet, then every moon, its place on the screen in CSS px: x, y, the planet's
   * radius, and its distance from the camera when it is shown and in front of it (0 otherwise: nearer planets'
   * buttons go on top). Four numbers per planet.
   */
  onPlace?: (places: Float32Array) => void;
  /**
   * The flat map (Yasser, 19 December 2026: "2D: circles instead of planets, each with an icon of what it is for"): the
   * planets and moons are not drawn, only the stars, the links and the black hole; their buttons draw the circles.
   */
  setFlat(on: boolean): void;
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
  // Every page on the one circle round the sun: a wider circle when there are many, so they keep their room.
  const rx = Math.max(4.4, first.length * 0.44);
  first.forEach((k, idx) => {
    const a = -Math.PI / 2 + (idx / Math.max(1, first.length)) * TAU + 0.35;
    angle[k] = a;
    pos[k] = [Math.cos(a) * rx, Math.sin(a) * rx * 0.73, (rand() - 0.5) * 1.6];
  });
  const place = (i: number, depth: number) => {
    const list = kids[i];
    list.forEach((k, idx) => {
      const spread = Math.min(1.7, 0.75 * list.length);
      const a = angle[i] + (list.length === 1 ? 0.25 : -spread / 2 + (idx / (list.length - 1)) * spread);
      angle[k] = a;
      const d = 2.2 - depth * 0.2;
      pos[k] = [pos[i][0] + Math.cos(a) * d, pos[i][1] + Math.sin(a) * d * 0.85, pos[i][2] + (rand() - 0.5) * 1.2];
      place(k, depth + 1);
    });
  };
  first.forEach((k) => place(k, 1));
  return pos;
}

// ─── Shaders ───

// 3D simplex noise (Ashima Arts / Stefan Gustavson, MIT) and a few octaves of it.
const NOISE = /* glsl */ `
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0); const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy)); vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz); vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy); vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + 1.0 * C.xxx; vec3 x2 = x0 - i2 + 2.0 * C.xxx; vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 1.0/7.0; vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z); vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy; vec4 y = y_ * ns.x + ns.yyyy; vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy); vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.0 + 1.0; vec4 s1 = floor(b1)*2.0 + 1.0; vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy; vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy,h.x); vec3 p1 = vec3(a0.zw,h.y); vec3 p2 = vec3(a1.xy,h.z); vec3 p3 = vec3(a1.zw,h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0); m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * snoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

const SPHERE_VS = /* glsl */ `
varying vec3 vN; varying vec3 vObj; varying vec3 vW;
void main(){
  vObj = normalize(position);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// A planet's surface. uKind 0: a gas giant (bands bent by turbulence, one storm); 1: a rocky world (seas, land, ice
// caps, drifting clouds); 2: an ice world (smooth, cracked). Lit by the star, with a soft line between day and night
// and its air glowing at the edge.
const PLANET_FS = /* glsl */ `
uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform vec3 uAtmo;
uniform float uKind; uniform float uSeed; uniform vec3 uSun; uniform float uTime; uniform float uPaper; uniform float uAmb;
uniform float uHi;
varying vec3 vN; varying vec3 vObj; varying vec3 vW;
${NOISE}
void main(){
  vec3 p = vObj;
  vec3 col;
  if (uKind < 0.5) {
    float warp = fbm(p * 2.2 + uSeed * 10.0 + vec3(0.0, 0.0, uTime * 0.01));
    float lat = p.y + warp * 0.16;
    float band = sin(lat * 17.0 + uSeed * 6.0) * 0.5 + 0.5;
    float fine = sin(lat * 46.0 + warp * 4.0) * 0.5 + 0.5;
    col = mix(uA, uB, smoothstep(0.15, 0.85, band));
    col = mix(col, uC, fine * 0.22);
    vec3 sc = normalize(vec3(0.62, -0.28, 0.74));
    float st = smoothstep(0.2, 0.0, distance(p, sc) + fbm(p * 9.0) * 0.05);
    col = mix(col, mix(uC, vec3(1.0), 0.25), st * 0.85);
  } else if (uKind < 1.5) {
    float n = fbm(p * 2.3 + uSeed * 7.0);
    float land = smoothstep(0.02, 0.1, n);
    col = mix(uA * 0.75, uA * 1.1, smoothstep(-0.4, 0.02, n));
    col = mix(col, uB, land);
    col = mix(col, uC, smoothstep(0.3, 0.6, fbm(p * 6.0 + 3.0)) * land * 0.45);
    float cap = smoothstep(0.8, 0.92, abs(p.y) + n * 0.08);
    col = mix(col, vec3(0.94, 0.96, 1.0), cap);
    float cl = smoothstep(0.18, 0.6, fbm(p * 3.4 + vec3(uTime * 0.012, 0.0, 0.0) + 20.0));
    col = mix(col, vec3(0.96), cl * 0.5);
  } else {
    float n = fbm(p * 2.8 + uSeed * 5.0);
    col = mix(uB, uC, n * 0.6 + 0.5);
    float cracks = smoothstep(0.05, 0.0, abs(snoise(p * 7.0 + uSeed * 3.0)));
    col = mix(col, uA, cracks * 0.55);
  }
  // Lit evenly from the front (Yasser: "a normal planet, without the sun's shadow"): no night side, only a soft
  // darkening at the very edge so it still reads round, a glow of its air at the rim and a small soft shine.
  vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  float mu = max(dot(N, V), 0.0);
  vec3 lit = col * (0.62 + 0.46 * pow(mu, 0.55) + uAmb * 0.1 + uHi * 0.12);
  float fres = pow(1.0 - mu, 2.4);
  lit += uAtmo * fres * (0.45 + 0.4 * uHi);
  vec3 L = normalize(V + vec3(-0.25, 0.4, 0.1));
  lit += (uKind > 0.5 && uKind < 1.5 ? 0.16 : 0.07) * pow(max(dot(N, normalize(L + V)), 0.0), 36.0);
  gl_FragColor = vec4(lit, 1.0);
}`;

// The thin air round a planet: a shell just bigger than it, seen from inside, brightest at the planet's edge.
const ATMO_FS = /* glsl */ `
uniform vec3 uAtmo; uniform vec3 uSun; uniform float uHi; uniform float uPaper;
varying vec3 vN; varying vec3 vObj; varying vec3 vW;
void main(){
  vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  float i = smoothstep(0.0, 0.48, -dot(N, V));
  i = i * i * 0.8;
  i *= 0.45 + 0.45 * uHi;
  gl_FragColor = vec4(uAtmo, i * mix(1.0, 0.45, uPaper));
}`;

// The star in the middle (the company): its own light, a slowly boiling surface, darker and bluer at the rim.
const SUN_FS = /* glsl */ `
uniform vec3 uCore; uniform vec3 uRim; uniform float uTime; uniform float uHi; uniform float uPaper;
varying vec3 vN; varying vec3 vObj; varying vec3 vW;
${NOISE}
void main(){
  vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
  float mu = max(dot(N, V), 0.0);
  float g = fbm(vObj * 4.0 + vec3(0.0, uTime * 0.04, 0.0));
  float g2 = fbm(vObj * 13.0 - vec3(uTime * 0.05));
  vec3 col = mix(uRim, uCore, pow(mu, 0.5));
  col *= 0.88 + 0.22 * g + 0.12 * g2;
  gl_FragColor = vec4(col * mix(1.08 + 0.12 * uHi, 1.0, uPaper), 1.0);
}`;

const BILLBOARD_VS = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// The star's corona: a soft glow with slow rays.
const CORONA_FS = /* glsl */ `
uniform vec3 uCol; uniform vec3 uCol2; uniform float uTime; uniform float uPaper;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float a = atan(p.y, p.x);
  float rays = 0.55 + 0.45 * snoise(vec3(cos(a) * 2.0, sin(a) * 2.0, r * 1.5 - uTime * 0.08));
  float glow = exp(-r * 7.0) * 0.9 + exp(-r * 3.2) * 0.28 * rays;
  glow *= smoothstep(1.0, 0.55, r);
  vec3 col = mix(uCol2, uCol, exp(-r * 3.0));
  gl_FragColor = vec4(col, glow * mix(1.0, 0.5, uPaper));
}`;

// The ring round the planet in focus: a thin line of dashes and two short arcs going round it.
const HALO_FS = /* glsl */ `
uniform vec3 uCol; uniform float uTime; uniform float uOn;
varying vec2 vUv;
void main(){
  vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float a = atan(p.y, p.x);
  float ring = smoothstep(0.016, 0.0, abs(r - 0.78));
  float dash = step(0.4, fract(a / 6.2831853 * 56.0 - uTime * 0.12));
  float arc = smoothstep(0.014, 0.0, abs(r - 0.9)) * smoothstep(0.55, 0.75, sin(a + uTime * 0.5));
  float v = (ring * mix(1.0, dash, 0.65) + arc) * uOn;
  gl_FragColor = vec4(uCol, v);
}`;

// A planet's rings: fine bands with a gap, in the planet's shadow behind it.
const RING_VS = /* glsl */ `
varying float vR; varying vec3 vW;
void main(){
  vR = length(position.xy);
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const RING_FS = /* glsl */ `
uniform float uIn; uniform float uOut; uniform vec3 uA; uniform vec3 uB; uniform float uSeed;
uniform vec3 uSun; uniform vec3 uCenter; uniform float uPr; uniform float uPaper;
varying float vR; varying vec3 vW;
${NOISE}
void main(){
  float t = (vR - uIn) / (uOut - uIn);
  float bands = 0.55 + 0.45 * sin(t * 70.0 + snoise(vec3(t * 14.0, uSeed * 9.0, 0.0)) * 3.0);
  float gap = smoothstep(0.0, 0.025, abs(t - 0.64) - 0.025);
  float edge = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.82, t);
  float a = edge * gap * (0.3 + 0.6 * bands);
  vec3 col = mix(uA, uB, t);
  vec3 toSun = normalize(uSun - uCenter); vec3 d = vW - uCenter;
  float along = dot(d, toSun); float perp = length(d - along * toSun);
  float shade = (along < 0.0 && perp < uPr) ? 0.22 : 1.0;
  gl_FragColor = vec4(col * (0.3 + 0.8 * shade), a * mix(0.85, 0.75, uPaper));
}`;

// The links: a thin tube from parent to child, with a pulse running down it.
const LINK_VS = /* glsl */ `
varying float vT;
void main(){ vT = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const LINK_FS = /* glsl */ `
uniform vec3 uCol; uniform vec3 uCol2; uniform float uHi; uniform float uTime; uniform float uSeed; uniform float uShow;
varying float vT;
void main(){
  float p = fract(vT * 1.2 - uTime * 0.3 + uSeed);
  float pulse = smoothstep(0.1, 0.0, abs(p - 0.5));
  float ends = smoothstep(0.0, 0.1, vT) * smoothstep(1.0, 0.9, vT);
  float a = (0.16 + 0.5 * uHi + pulse * (0.3 + 0.7 * uHi)) * ends * uShow;
  gl_FragColor = vec4(mix(uCol2, uCol, pulse), a);
}`;



// Faint far stars, each breathing slowly.
const STARS_VS = /* glsl */ `
attribute float aSize; attribute float aSeed;
uniform float uTime; uniform float uPx;
varying float vA;
void main(){
  vA = (0.35 + 0.65 * aSeed) * (0.7 + 0.3 * sin(uTime * (0.4 + aSeed) + aSeed * 40.0));
  gl_PointSize = aSize * uPx;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const STARS_FS = /* glsl */ `
uniform vec3 uCol; uniform float uPaper;
varying float vA;
void main(){
  float l = length(gl_PointCoord - 0.5); if (l > 0.5) discard;
  float a = smoothstep(0.5, 0.0, l) * vA * mix(1.0, 0.35, uPaper);
  gl_FragColor = vec4(uCol, a);
}`;

// ─── The scene ───

const v3 = (c: Rgb) => new THREE.Vector3(c[0], c[1], c[2]);
const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const WHITE: Rgb = [1, 1, 1];
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const grow = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return 1 - Math.pow(1 - k, 3);
};

/**
 * Where a page's moons sit round its planet: in rows spread over the widest open side (away from the planet it hangs
 * from and its own child planets), a little towards the camera so they float in front of the map's lines. `avoid`:
 * the directions (radians) of the planet's links.
 */
export function moonPlaces(center: Rgb, avoid: number[], n: number): Rgb[] {
  // The middle of the widest gap between the links, and how wide it is.
  let away = -Math.PI / 2;
  let gap = Math.PI * 2;
  if (avoid.length) {
    const d = avoid.map((x) => ((x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).sort((p, q) => p - q);
    gap = 0;
    d.forEach((x, i) => {
      const next = i + 1 < d.length ? d[i + 1] : d[0] + Math.PI * 2;
      if (next - x > gap) {
        gap = next - x;
        away = x + gap / 2;
      }
    });
  }
  // Rows of moons, each an arc inside the open side and never across a link (a line of the map): every moon has room
  // for its name, so nothing overlaps (Yasser: "this is really bad", names on top of each other). The next row goes
  // further out; only a planet with no links at all gets whole circles.
  const out: Rgb[] = [];
  const size = moonSize(n);
  const spacing = size * 2 + 1.35;
  let R = 1.5 + size * 2.4;
  let left = n;
  for (let row = 0; left > 0 && row < 12; row++) {
    const full = !avoid.length;
    const room = full ? Math.PI * 2 * R : Math.max(0, gap - (2 * 1.05) / R) * R;
    const fit = full ? Math.max(1, Math.floor(room / spacing)) : Math.max(1, Math.floor(room / spacing) + 1);
    const m = Math.min(left, fit);
    const step = spacing / R;
    // A short last row sits in the middle of the open side.
    for (let j = 0; j < m; j++) {
      const a = full ? away + (j / m) * Math.PI * 2 + row * 0.35 : away + (j - (m - 1) / 2) * step;
      out.push([center[0] + Math.cos(a) * R, center[1] + Math.sin(a) * R, center[2] + 0.25]);
    }
    left -= m;
    R += spacing * 0.9;
  }
  return out;
}

/** A moon's size: big while there are few, smaller when there are many (so they still fit round their planet). */
export function moonSize(n: number) {
  return n <= 8 ? 0.34 : n <= 16 ? 0.26 : 0.2;
}

interface Planet {
  node: number;
  depth: number;
  r: number;
  tilt: THREE.Group;
  body: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  atmo: THREE.ShaderMaterial | null;
  ring: THREE.ShaderMaterial | null;
  halo: THREE.Mesh;
  spin: number;
  kind: number;
  /** Its colour (one of the six), and what it carries so it looks like its page (gear.ts). */
  tone: number;
  gear: Gear | null;
  /** 1 shown, 0 put away (while a page is open only the planet, its parent and its children stay). */
  vis: number;
}

export function createSky(canvas: HTMLCanvasElement, opts: { stars: number; maxDpr: number; nodes: SkyNode[] }): Sky | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const coarse = opts.stars < 100000;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.45, 0.93);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const mapPos = layoutMap(opts.nodes);
  const depthOf = (i: number): number => (opts.nodes[i].parent == null ? 0 : 1 + depthOf(opts.nodes[i].parent!));
  const rand = rng(1217);
  const time = { value: 0 };
  const paper = { value: 0 };
  const sunPos = { value: new THREE.Vector3() };
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => {
    disposables.push(x);
    return x;
  };

  // The black hole (Yasser: "bigger, in the top left, more dynamic with the site"): drawn over the far stars on the
  // whole screen, big in the top-left corner. It answers the site: its disk spins faster while the camera flies, it
  // glows when a planet is pointed at, and it slides, tilts and slants as the galaxy is turned with the mouse.
  const holeU = holeUniforms();
  holeU.uOverlay.value = 1;
  const holeMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: HOLE_VS,
      fragmentShader: HOLE_FS,
      uniforms: holeU,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  const hole = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), holeMat);
  hole.frustumCulled = false;
  hole.renderOrder = -1;
  scene.add(hole);
  const holeState = { spin: 0, glow: 1, last: 0, near: 1 };

  // The faint far stars.
  const starCount = coarse ? 700 : 1400;
  const sPos = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  const sSeed = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const u = rand() * 2 - 1;
    const th = rand() * TAU;
    const rr = 110 + rand() * 60;
    const s = Math.sqrt(1 - u * u);
    sPos.set([Math.cos(th) * s * rr, u * rr, Math.sin(th) * s * rr - 30], i * 3);
    sSize[i] = 1 + Math.pow(rand(), 3) * 2.2;
    sSeed[i] = rand();
  }
  const starGeo = keep(new THREE.BufferGeometry());
  starGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  starGeo.setAttribute("aSize", new THREE.BufferAttribute(sSize, 1));
  starGeo.setAttribute("aSeed", new THREE.BufferAttribute(sSeed, 1));
  const starMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: STARS_VS,
      fragmentShader: STARS_FS,
      uniforms: { uTime: time, uPx: { value: 1 }, uCol: { value: new THREE.Vector3(1, 1, 1) }, uPaper: paper },
      transparent: true,
      depthWrite: false,
    }),
  );
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -2;
  stars.frustumCulled = false;
  scene.add(stars);

  // The map: the star in the middle, the planets, the links. It sways a little but never tumbles.
  const map = new THREE.Group();
  scene.add(map);
  const sphere = keep(new THREE.SphereGeometry(1, coarse ? 48 : 72, coarse ? 32 : 48));
  const plane = keep(new THREE.PlaneGeometry(1, 1));
  const planets: Planet[] = [];
  let sunCorona: THREE.ShaderMaterial | null = null;
  let corona: THREE.Mesh | null = null;
  let kindTurn = 0;

  opts.nodes.forEach((_, i) => {
    const depth = depthOf(i);
    const sun = depth === 0;
    const r = sun ? 0.6 : depth === 1 ? 0.4 : 0.28;
    const tilt = new THREE.Group();
    tilt.position.set(...mapPos[i]);
    tilt.rotation.set((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.7);
    map.add(tilt);
    // A page planet wears its page's look (gear.ts); one with no look takes the next surface in turn.
    const look = sun ? undefined : LOOK[opts.nodes[i].key];
    const turn = [0, 1, 0, 2, 1, 0, 2, 1][kindTurn++ % 8];
    const kind = sun ? -1 : (look?.kind ?? turn);
    const tone = look?.tone ?? i;
    const mat = keep(
      new THREE.ShaderMaterial({
        vertexShader: SPHERE_VS,
        fragmentShader: sun ? SUN_FS : PLANET_FS,
        uniforms: sun
          ? { uCore: { value: new THREE.Vector3() }, uRim: { value: new THREE.Vector3() }, uTime: time, uHi: { value: 0 }, uPaper: paper }
          : {
              uA: { value: new THREE.Vector3() },
              uB: { value: new THREE.Vector3() },
              uC: { value: new THREE.Vector3() },
              uAtmo: { value: new THREE.Vector3() },
              uKind: { value: kind },
              uSeed: { value: rand() },
              uSun: sunPos,
              uTime: time,
              uPaper: paper,
              uHi: { value: 0 },
              uAmb: { value: 0 },
            },
      }),
    );
    const body = new THREE.Mesh(sphere, mat);
    body.scale.setScalar(r);
    tilt.add(body);

    let atmo: THREE.ShaderMaterial | null = null;
    let ring: THREE.ShaderMaterial | null = null;
    if (sun) {
      sunCorona = keep(
        new THREE.ShaderMaterial({
          vertexShader: BILLBOARD_VS,
          fragmentShader: CORONA_FS,
          uniforms: { uCol: { value: new THREE.Vector3() }, uCol2: { value: new THREE.Vector3() }, uTime: time, uPaper: paper },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      corona = new THREE.Mesh(plane, sunCorona);
      corona.scale.setScalar(r * 6.5);
      tilt.add(corona);
    } else {
      atmo = keep(
        new THREE.ShaderMaterial({
          vertexShader: SPHERE_VS,
          fragmentShader: ATMO_FS,
          uniforms: { uAtmo: mat.uniforms.uAtmo, uSun: sunPos, uHi: mat.uniforms.uHi, uPaper: paper },
          transparent: true,
          depthWrite: false,
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
        }),
      );
      const shell = new THREE.Mesh(sphere, atmo);
      shell.scale.setScalar(r * 1.14);
      tilt.add(shell);
      // Rings on the gas giants nearest the star and on every other one further out.
      if (!look && kind === 0 && (depth === 1 || i % 2 === 0)) {
        const inner = r * 1.45, outer = r * 2.35;
        ring = keep(
          new THREE.ShaderMaterial({
            vertexShader: RING_VS,
            fragmentShader: RING_FS,
            uniforms: {
              uIn: { value: inner },
              uOut: { value: outer },
              uA: { value: new THREE.Vector3() },
              uB: { value: new THREE.Vector3() },
              uSeed: { value: rand() },
              uSun: sunPos,
              uCenter: { value: new THREE.Vector3() },
              uPr: { value: r },
              uPaper: paper,
            },
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        const ringMesh = new THREE.Mesh(keep(new THREE.RingGeometry(inner, outer, 160, 1)), ring);
        ringMesh.rotation.x = Math.PI / 2 - 0.35;
        tilt.add(ringMesh);
      }
    }
    const haloMat = keep(
      new THREE.ShaderMaterial({
        vertexShader: BILLBOARD_VS,
        fragmentShader: HALO_FS,
        uniforms: { uCol: { value: new THREE.Vector3() }, uTime: time, uOn: { value: 0 } },
        transparent: true,
        depthWrite: false,
      }),
    );
    const halo = new THREE.Mesh(plane, haloMat);
    halo.scale.setScalar(r * (sun ? 3.2 : 3.6));
    tilt.add(halo);
    const gear = look ? buildGear(look.gear, r, keep) : null;
    if (gear) tilt.add(gear.group);
    planets.push({ node: i, depth, r, tilt, body, mat, atmo, ring, halo, spin: 0.04 + rand() * 0.1, kind, tone, gear, vis: 1 });
  });

  // The links.
  const tube = keep(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true));
  const links: { a: number; b: number; mat: THREE.ShaderMaterial; mesh: THREE.Mesh }[] = [];
  opts.nodes.forEach((n, k) => {
    if (n.parent == null) return;
    const A = new THREE.Vector3(...mapPos[n.parent]);
    const B = new THREE.Vector3(...mapPos[k]);
    const mat = keep(
      new THREE.ShaderMaterial({
        vertexShader: LINK_VS,
        fragmentShader: LINK_FS,
        uniforms: { uCol: { value: new THREE.Vector3() }, uCol2: { value: new THREE.Vector3() }, uHi: { value: 0 }, uTime: time, uSeed: { value: rand() }, uShow: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const mesh = new THREE.Mesh(tube, mat);
    const len = A.distanceTo(B);
    mesh.position.copy(A).add(B).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    mesh.scale.set(0.012, len, 0.012);
    mesh.renderOrder = 1;
    map.add(mesh);
    links.push({ a: n.parent, b: k, mat, mesh });
  });

  let colors: SkyColors | null = null;
  let flat = false;
  let start = -1;
  let dpr = 1;
  let cssW = 1;
  let cssH = 1;
  let hover = -1;
  let places = new Float32Array(opts.nodes.length * 4);

  // The page's moons (setMoons): small planets round the page's planet, each joined to it.
  type Moon = { tilt: THREE.Group; body: THREE.Mesh; mat: THREE.ShaderMaterial; atmo: THREE.ShaderMaterial; shell: THREE.Mesh; link: THREE.Mesh; linkMat: THREE.ShaderMaterial; kind: number; tone: number; r: number; at: number; vis: number; look: MoonLook; flare?: THREE.Sprite; flareMat?: THREE.SpriteMaterial };
  // A star's light (Yasser: "members show as stars"): a soft glow with four thin rays, drawn once on a small canvas
  // and tinted per star.
  let flareTex: THREE.Texture | null = null;
  const flareTexture = () => {
    if (flareTex) return flareTex;
    const N = 128;
    const cv = document.createElement("canvas");
    cv.width = cv.height = N;
    const g = cv.getContext("2d")!;
    const c = N / 2;
    const glow = g.createRadialGradient(c, c, 0, c, c, c);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.08, "rgba(255,255,255,0.9)");
    glow.addColorStop(0.25, "rgba(255,255,255,0.25)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, N, N);
    g.globalCompositeOperation = "lighter";
    for (const [w, h] of [[N, 3], [3, N], [N * 0.5, 1.5], [1.5, N * 0.5]]) {
      const ray = g.createRadialGradient(c, c, 0, c, c, Math.max(w, h) / 2);
      ray.addColorStop(0, "rgba(255,255,255,0.8)");
      ray.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = ray;
      g.fillRect(c - w / 2, c - h / 2, w, h);
    }
    flareTex = keep(new THREE.CanvasTexture(cv));
    return flareTex;
  };
  let moons: Moon[] = [];
  let moonOwner = -1;
  // The moons' keys last time: a new one (a chat or a team just made) grows in where it appears, the others stay.
  let moonKeys = new Set<string>();
  let moonPos: Rgb[] = [];
  // Rocky worlds, coloured by their tone, each with its own seas and land: at a moon's size the gas giants' bands look
  // like sweets and the ice worlds turn white.
  const MOON_KIND = [1, 1, 1, 1, 1, 1];
  const dropMoons = () => {
    moons.forEach((m) => {
      map.remove(m.tilt);
      map.remove(m.link);
      m.mat.dispose();
      m.atmo.dispose();
      m.linkMat.dispose();
      m.flareMat?.dispose();
    });
    moons = [];
  };
  /** Colours a planet's surface by its kind from the palette (the map planets and the moons alike). */
  const paint = (u: Record<string, THREE.IUniform>, kind: number, k: number) => {
    if (!colors) return;
    const P = colors.planets;
    const base = P[k % P.length];
    // Every surface is of its own colour: bands of it, its seas and land, or its ice.
    if (kind === 0) {
      u.uA.value.copy(v3(base));
      // Bands of the same colour, a little lighter (not half white: that read as sweets once the colours were clear).
      u.uB.value.copy(v3(mixRgb(base, WHITE, 0.26)));
      u.uC.value.copy(v3(mixRgb(base, P[(k + 3) % P.length], 0.3)));
    } else if (kind === 1) {
      u.uA.value.copy(v3(mixRgb(base, [0.02, 0.04, 0.16], 0.45)));
      u.uB.value.copy(v3(mixRgb(base, P[(k + 1) % P.length], 0.3)));
      u.uC.value.copy(v3(mixRgb(base, WHITE, 0.25)));
    } else {
      u.uA.value.copy(v3(mixRgb(base, [0.02, 0.03, 0.12], 0.25)));
      u.uB.value.copy(v3(mixRgb(base, WHITE, 0.5)));
      u.uC.value.copy(v3(mixRgb(base, WHITE, 0.15)));
    }
    u.uAtmo.value.copy(v3(mixRgb(mixRgb(base, colors.flameA, 0.5), WHITE, colors.light ? 0 : 0.2)));
  };
  const paintMoon = (m: Moon) => {
    if (!colors) return;
    // A moon wears its tone's colour (its state, its kind of chat): deep seas, lighter land and pale clouds of it.
    const P = colors.planets;
    const base = P[m.tone % P.length];
    const u = m.mat.uniforms;
    u.uA.value.copy(v3(mixRgb(base, [0.02, 0.02, 0.08], 0.45)));
    u.uB.value.copy(v3(mixRgb(base, WHITE, 0.18)));
    u.uC.value.copy(v3(mixRgb(base, WHITE, 0.55)));
    u.uAtmo.value.copy(v3(mixRgb(base, WHITE, colors.light ? 0.1 : 0.35)));
    const add = colors.light ? THREE.NormalBlending : THREE.AdditiveBlending;
    m.atmo.blending = add;
    m.atmo.needsUpdate = true;
    m.linkMat.uniforms.uCol.value.copy(v3(colors.light ? colors.rim : mixRgb(colors.flameA, WHITE, 0.4)));
    m.linkMat.uniforms.uCol2.value.copy(v3(colors.light ? colors.mid : colors.rim));
    m.linkMat.blending = add;
    m.linkMat.needsUpdate = true;
    if (m.flareMat) {
      // By night a light of its colour, nearly white at its heart; by day the same star in ink.
      m.flareMat.color.copy(new THREE.Color(...(colors.light ? mixRgb(base, [0.05, 0.03, 0.12], 0.5) : mixRgb(base, WHITE, 0.55))));
      m.flareMat.blending = colors.light ? THREE.NormalBlending : THREE.AdditiveBlending;
      m.flareMat.needsUpdate = true;
    }
  };

  // The camera: where it looks (a point), how far it stands, and where that point sits on the screen.
  type Cam = { f: Rgb; d: number; sx: number; sy: number; a: number; focus: number; whole: boolean };
  let cam: Cam = { f: [0, 0, 0], d: 14, sx: 0, sy: 0, a: Math.PI / 2, focus: 0, whole: true };
  let flight: { from: Cam; to: Cam; t0: number; dur: number } | null = null;
  // The turn the mouse gave the galaxy (radians), its swing after letting go, and the wheel's zoom.
  const turnS = { yaw: 0, pitch: 0, vy: 0, vp: 0, held: false, back: false, zoom: 1, zoomTo: 1 };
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
      // On the way the whole map shows, so you see where you are flying.
      whole: to.whole || k < 0.85,
    };
  };

  /** The camera that fits the planet in focus and its links (or the whole map) into the given part of the screen. */
  const fit = (v: SkyView): Cam => {
    const pos = mapPos;
    const F = pos[v.focus] ?? [0, 0, 0];
    const parent = opts.nodes[v.focus]?.parent;
    const show = v.whole
      ? pos.map((_, i) => i)
      : [...new Set([0, v.focus, ...(parent != null ? [parent] : []), ...opts.nodes.flatMap((n, i) => (n.parent === v.focus ? [i] : []))])];
    // Upright: the planet it hangs from straight above it.
    const a = v.whole || parent == null ? Math.PI / 2 : Math.atan2(pos[parent][1] - F[1], pos[parent][0] - F[0]);
    // Aimed between the planet and the middle of its links, closer to the planet.
    const withMoons = !v.whole && moonOwner === v.focus && moonPos.length > 0;
    // A page shown as its small planets keeps the big sun (the platform) in the picture above it, not a small mark at the
    // edge (Yasser, 21 December 2026: "here should be the main follow-up planet up there, not this small one").
    const sunToo: Rgb[] = v.focus !== 0 && pos[0] ? [pos[0]] : [];
    const pts: Rgb[] = v.tight && withMoons ? [...sunToo, F, ...moonPos] : [...show.map((i) => pos[i]), ...(withMoons ? moonPos : [])];
    const mid = pts.reduce<Rgb>((m, p) => [m[0] + p[0], m[1] + p[1], m[2] + p[2]], [0, 0, 0]).map((x) => x / pts.length) as Rgb;
    const target: Rgb = v.whole ? [0, 0, 0] : v.tight && withMoons ? mid : [F[0] * 0.55 + mid[0] * 0.45, F[1] * 0.55 + mid[1] * 0.45, F[2] * 0.55 + mid[2] * 0.45];
    const ux = Math.cos(a), uy = Math.sin(a), rx = uy, ry = -ux;
    let across = 0, along = 0;
    for (const p of pts) {
      const dx = p[0] - target[0], dy = p[1] - target[1];
      across = Math.max(across, Math.abs(dx * rx + dy * ry) + 0.9);
      along = Math.max(along, Math.abs(dx * ux + dy * uy) + 0.9);
    }
    // A page with one or two moons still shows them as small planets round their planet, not a close-up.
    if (v.tight && withMoons) {
      across = Math.max(across, 4.2);
      along = Math.max(along, 3.2);
    }
    const tan = Math.tan((22.5 * Math.PI) / 180);
    const H = v.screen.h;
    const halfW = Math.max(60, v.area.w / 2 - 40);
    const halfH = Math.max(60, v.area.h / 2 - 50);
    const d = v.distance ?? Math.min(24, Math.max(4.5, (across * H) / (2 * tan * halfW), (along * H) / (2 * tan * halfH)));
    return {
      f: target,
      d,
      sx: ((v.area.x + v.area.w / 2) / v.screen.w) * 2 - 1,
      sy: 1 - ((v.area.y + v.area.h / 2) / v.screen.h) * 2,
      a,
      focus: v.focus,
      whole: v.whole,
    };
  };

  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const q = new THREE.Quaternion();
  // Turns a flat shape inside a planet to face the camera (bubbles, stars, dials).
  const faceQ = new THREE.Quaternion();
  const face = (o: THREE.Object3D) => {
    if (o.parent) o.quaternion.copy(camera.quaternion).premultiply(o.parent.getWorldQuaternion(faceQ).invert());
  };

  const sky: Sky = {
    setColors(c) {
      colors = c;
      const P = c.planets;
      const light = c.light;
      paper.value = light ? 1 : 0;
      renderer.setClearColor(new THREE.Color(c.bg[0], c.bg[1], c.bg[2]), 1);
      // The black hole: an ice-blue heart and a violet disk (ink on paper).
      holeU.uHot.value.copy(v3(mixRgb(WHITE, c.flameA, 0.3)));
      holeU.uWarm.value.copy(v3(c.twinkle));
      holeU.uCool.value.copy(v3(mixRgb(c.mid, c.core, 0.35)));
      holeU.uInk.value.copy(v3(mixRgb(c.mid, [0.04, 0.03, 0.08], 0.85)));
      holeU.uPaper.value = light ? 1 : 0;
      starMat.uniforms.uCol.value.copy(v3(light ? c.mid : mixRgb(c.mote, c.flameA, 0.3)));
      const add = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      planets.forEach((p) => {
        if (p.kind < 0) {
          p.mat.uniforms.uCore.value.copy(v3(mixRgb(WHITE, c.flameA, 0.3)));
          p.mat.uniforms.uRim.value.copy(v3(mixRgb(c.flameA, c.twinkle, 0.55)));
          if (sunCorona) {
            sunCorona.uniforms.uCol.value.copy(v3(mixRgb(WHITE, c.flameA, 0.4)));
            sunCorona.uniforms.uCol2.value.copy(v3(light ? c.flameA : c.rim));
            sunCorona.blending = add;
            sunCorona.needsUpdate = true;
          }
        } else {
          const base = P[p.tone % P.length];
          paint(p.mat.uniforms, p.kind, p.tone);
          // Its gear in its colour: bright in the night sky, deeper on the light paper.
          p.gear?.mats.forEach(({ mat: gm, dim }) => {
            gm.color.copy(new THREE.Color(...(light ? mixRgb(base, [0.05, 0.03, 0.12], 0.35) : mixRgb(base, WHITE, 0.45))));
            gm.opacity = dim ? (light ? 0.4 : 0.35) : light ? 0.9 : 0.85;
            gm.blending = add;
            gm.needsUpdate = true;
          });
          if (p.atmo) {
            p.atmo.blending = add;
            p.atmo.needsUpdate = true;
          }
          if (p.ring) {
            p.ring.uniforms.uA.value.copy(v3(mixRgb(base, WHITE, 0.55)));
            p.ring.uniforms.uB.value.copy(v3(mixRgb(P[(p.tone + 2) % P.length], WHITE, 0.3)));
          }
        }
        (p.halo.material as THREE.ShaderMaterial).uniforms.uCol.value.copy(v3(light ? c.mid : mixRgb(c.flameA, WHITE, 0.3)));
      });
      links.forEach((l) => {
        l.mat.uniforms.uCol.value.copy(v3(light ? c.rim : mixRgb(c.flameA, WHITE, 0.4)));
        l.mat.uniforms.uCol2.value.copy(v3(light ? c.mid : c.rim));
        l.mat.blending = add;
        l.mat.needsUpdate = true;
      });
      moons.forEach(paintMoon);
    },
    setMoons(owner, list, instant) {
      if (owner < 0 || owner >= planets.length || list.length === 0) {
        dropMoons();
        moonOwner = -1;
        moonKeys = new Set();
        moonPos = [];
        places = new Float32Array(planets.length * 4);
        return;
      }
      // The same moons as before (the list refreshed): only their colours change.
      if (owner === moonOwner && list.length === moons.length && list.every((x, j) => moons[j].look === (x.look ?? "planet") && [...moonKeys][j] === (x.key ?? String(j)))) {
        list.forEach((x, j) => {
          if (moons[j].tone !== x.tone) {
            moons[j].tone = x.tone;
            paintMoon(moons[j]);
          }
        });
        return;
      }
      const again = owner === moonOwner;
      const before = again ? moonKeys : new Set<string>();
      moonKeys = new Set(list.map((x, j) => x.key ?? String(j)));
      dropMoons();
      moonOwner = owner;
      const F = mapPos[owner];
      const par = opts.nodes[owner].parent;
      const linked = [...(par != null ? [par] : []), ...opts.nodes.flatMap((nd, i) => (nd.parent === owner ? [i] : []))];
      moonPos = moonPlaces(
        F,
        linked.map((i) => Math.atan2(mapPos[i][1] - F[1], mapPos[i][0] - F[0])),
        list.length,
      );
      const now = performance.now();
      list.forEach((x, j) => {
        const kind = MOON_KIND[x.tone % MOON_KIND.length];
        const look: MoonLook = x.look ?? "planet";
        const r = moonSize(list.length) * (look === "star" ? 0.55 : 1);
        const tilt = new THREE.Group();
        tilt.position.set(...moonPos[j]);
        tilt.rotation.set((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.7);
        map.add(tilt);
        const mat = new THREE.ShaderMaterial({
          vertexShader: SPHERE_VS,
          fragmentShader: PLANET_FS,
          uniforms: {
            uA: { value: new THREE.Vector3() },
            uB: { value: new THREE.Vector3() },
            uC: { value: new THREE.Vector3() },
            uAtmo: { value: new THREE.Vector3() },
            uKind: { value: kind },
            uSeed: { value: ((j * 0.618 + owner * 0.31) % 1) },
            uSun: sunPos,
            uTime: time,
            uPaper: paper,
            uHi: { value: 0 },
            uAmb: { value: 0.32 },
          },
        });
        const body = new THREE.Mesh(sphere, mat);
        body.scale.setScalar(r);
        // A star and a person's picture have no rocky world: the star is its light, the picture is drawn by the page.
        body.visible = look === "planet";
        tilt.add(body);
        const atmo = new THREE.ShaderMaterial({
          vertexShader: SPHERE_VS,
          fragmentShader: ATMO_FS,
          uniforms: { uAtmo: mat.uniforms.uAtmo, uSun: sunPos, uHi: mat.uniforms.uHi, uPaper: paper },
          transparent: true,
          depthWrite: false,
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
        });
        const shell = new THREE.Mesh(sphere, atmo);
        shell.scale.setScalar(r * 1.18);
        shell.visible = look === "planet";
        tilt.add(shell);
        let flare: THREE.Sprite | undefined;
        let flareMat: THREE.SpriteMaterial | undefined;
        if (look === "star") {
          flareMat = new THREE.SpriteMaterial({ map: flareTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
          flare = new THREE.Sprite(flareMat);
          flare.scale.setScalar(r * 5);
          tilt.add(flare);
        }
        const linkMat = new THREE.ShaderMaterial({
          vertexShader: LINK_VS,
          fragmentShader: LINK_FS,
          uniforms: { uCol: { value: new THREE.Vector3() }, uCol2: { value: new THREE.Vector3() }, uHi: { value: 0 }, uTime: time, uSeed: { value: (j * 0.37) % 1 }, uShow: { value: 0 } },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const A = new THREE.Vector3(...F);
        const B = new THREE.Vector3(...moonPos[j]);
        const link = new THREE.Mesh(tube, linkMat);
        link.position.copy(A).add(B).multiplyScalar(0.5);
        link.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
        link.scale.set(0.01, A.distanceTo(B), 0.01);
        link.renderOrder = 1;
        map.add(link);
        // They come in one after another (at once when only the list changed).
        const fresh = again && !before.has(x.key ?? String(j));
        const m: Moon = { tilt, body, mat, atmo, shell, link, linkMat, kind, tone: x.tone, r, look, flare, flareMat, at: instant ? now - 5000 : fresh ? now + 150 : again ? now - 5000 : now + 500 + j * 70, vis: instant || (again && !fresh) ? 1 : 0 };
        paintMoon(m);
        moons.push(m);
      });
      places = new Float32Array((planets.length + moons.length) * 4);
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
    turn(dx, dy, held) {
      turnS.back = false;
      turnS.held = held;
      if (!held) return;
      turnS.vy = dx * 0.0042;
      turnS.vp = dy * 0.0035;
      turnS.yaw += turnS.vy;
      turnS.pitch = Math.max(-1.1, Math.min(1.1, turnS.pitch + turnS.vp));
    },
    zoom(delta) {
      turnS.zoomTo = Math.max(0.5, Math.min(1.9, turnS.zoomTo * Math.exp(delta * 0.0012)));
    },
    straighten() {
      turnS.back = true;
      turnS.vy = turnS.vp = 0;
      turnS.zoomTo = 1;
    },
    resize() {
      dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr);
      cssW = Math.max(1, canvas.clientWidth);
      cssH = Math.max(1, canvas.clientHeight);
      renderer.setPixelRatio(dpr);
      renderer.setSize(cssW, cssH, false);
      composer.setPixelRatio(dpr);
      composer.setSize(cssW, cssH);
      bloom.resolution.set(cssW * (coarse ? 0.5 : 1), cssH * (coarse ? 0.5 : 1));
      camera.aspect = cssW / cssH;
      starMat.uniforms.uPx.value = dpr;
    },
    frame(nowMs, still = false) {
      if (!colors) return;
      if (start < 0) start = nowMs;
      if (pending) {
        flight = { from: camAt(nowMs), to: pending, t0: nowMs, dur: 1100 };
        // Flying to a page: the galaxy turns back to straight on the way.
        if (!pending.whole) {
          turnS.back = true;
          turnS.zoomTo = 1;
        }
        pending = null;
      }
      // The mouse's turn: it swings on a little after letting go, and eases back when asked.
      if (!turnS.held) {
        turnS.yaw += turnS.vy;
        turnS.pitch = Math.max(-1.1, Math.min(1.1, turnS.pitch + turnS.vp));
        turnS.vy *= 0.9;
        turnS.vp *= 0.9;
      }
      if (turnS.back) {
        turnS.yaw *= still ? 0 : 0.9;
        turnS.pitch *= still ? 0 : 0.9;
        if (Math.abs(turnS.yaw) + Math.abs(turnS.pitch) < 0.001) turnS.back = false;
      }
      turnS.zoom += (turnS.zoomTo - turnS.zoom) * (still ? 1 : 0.12);
      const t = still ? 12 : nowMs / 1000;
      time.value = t;
      const since = still ? 1e9 : nowMs - start;

      // The camera.
      const view = camAt(still ? Infinity : nowMs);
      // 2D: the map holds still (no sway), while the light still runs along its links.
      const sway = still || flat ? 0 : 1;
      camera.position.set(view.f[0] + Math.sin(t * 0.05) * 0.25 * sway, view.f[1] + Math.sin(t * 0.04) * 0.15 * sway, view.f[2] + view.d * turnS.zoom);
      camera.up.set(Math.cos(view.a), Math.sin(view.a), 0);
      camera.lookAt(view.f[0], view.f[1], view.f[2]);
      camera.updateProjectionMatrix();
      const e = camera.projectionMatrix.elements;
      e[8] = -view.sx;
      e[9] = -view.sy;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

      // The galaxy turns round the point the camera looks at (the mouse's turn, and a slow sway).
      map.rotation.set(turnS.pitch + Math.sin(t * 0.09) * 0.05 * sway, turnS.yaw + Math.sin(t * 0.07) * 0.1 * sway, 0);
      tmp.set(view.f[0], view.f[1], view.f[2]).applyEuler(map.rotation);
      map.position.set(view.f[0] - tmp.x, view.f[1] - tmp.y, view.f[2] - tmp.z);

      // The black hole: big in the top-left corner, sliding and tilting with the turn, spinning faster in flight.
      const flying = flight ? 1 : 0;
      const dt = holeState.last ? Math.min(0.05, (nowMs - holeState.last) / 1000) : 0;
      holeState.last = nowMs;
      holeState.spin += dt * (0.45 + 2.6 * flying + Math.abs(turnS.vy) * 30);
      const wantGlow = 1 + (hover >= 0 ? 0.45 : 0) + 0.7 * flying;
      holeState.glow += (wantGlow - holeState.glow) * (still ? 1 : 0.05);
      const phone = cssW < 768;
      // Behind an open page the hole steps far back (smaller and faint), so it never sits over the page's buttons and
      // words; on the map it comes forward again, big and bright.
      holeState.near += ((view.whole ? 1 : 0) - holeState.near) * (still ? 1 : 0.06);
      // In 2D it goes away behind a page altogether: there its faint ring read as a stray circle under the top bar.
      holeU.uFade.value = flat ? holeState.near : 0.14 + 0.86 * holeState.near;
      hole.visible = holeU.uFade.value > 0.01;
      const R = (phone ? Math.min(cssW, cssH) * 0.055 : Math.min(cssW, cssH) * 0.085) * (0.55 + 0.45 * holeState.near);
      // On the side away from the planets: the top left in Arabic, the top right in English.
      const rtl = document.documentElement.dir === "rtl";
      // How far the hole sits from its side edge, as a share of the width (nearer the edge behind a page).
      const edge = (phone ? 0.18 : 0.16) * (0.3 + 0.7 * holeState.near);
      const cx = (rtl ? edge : 1 - edge) * cssW + Math.sin(turnS.yaw) * 0.05 * cssW - view.f[0] * 5;
      const cy = (phone ? 0.21 : 0.2) * (0.25 + 0.75 * holeState.near) * cssH - Math.sin(turnS.pitch) * 0.05 * cssH + view.f[1] * 5;
      holeU.uRes.value.set(cssW * dpr, cssH * dpr);
      holeU.uCenter.value.set(cx * dpr, (cssH - cy) * dpr);
      holeU.uR.value = R * dpr;
      holeU.uTime.value = t;
      holeU.uSpin.value = still ? 6 : holeState.spin;
      holeU.uGlow.value = holeState.glow;
      holeU.uTilt.value = Math.max(0.08, Math.min(0.42, 0.17 + Math.sin(turnS.pitch) * 0.22));
      holeU.uRoll.value = 0.14 + Math.sin(turnS.yaw) * 0.22 + Math.sin(view.a - Math.PI / 2) * 0.1;
      map.updateMatrixWorld(true);
      planets[0]?.tilt.getWorldPosition(sunPos.value);

      // Near the planet in focus: its parent and children.
      const focus = view.focus;
      // The sun is always near: it can be pressed from every page.
      const near = (i: number) => i === 0 || i === focus || opts.nodes[focus]?.parent === i || opts.nodes[i]?.parent === focus;
      const whole = view.whole;

      planets.forEach((p) => {
        const arrive = still ? 1 : grow((since - 150 - p.depth * 220) / 900);
        const want = whole || near(p.node) ? 1 : 0;
        p.vis += (want - p.vis) * (still ? 1 : 0.08);
        p.tilt.scale.setScalar(Math.max(0.001, arrive * grow(p.vis)));
        p.tilt.visible = p.vis > 0.01;
        p.body.rotation.y = t * p.spin;
        const hi = p.node === focus ? 1 : p.node === hover ? 0.7 : near(p.node) ? 0.3 : 0;
        p.mat.uniforms.uHi.value = hi;
        const on = p.node === focus ? 1 : p.node === hover ? 0.6 : 0;
        const hm = (p.halo.material as THREE.ShaderMaterial).uniforms.uOn;
        hm.value += (on - hm.value) * (still ? 1 : 0.12);
        p.halo.visible = hm.value > 0.01;
        // Faces the camera (the halo sits inside the tilted planet).
        p.halo.quaternion.copy(camera.quaternion).premultiply(p.tilt.getWorldQuaternion(q).invert());
        if (p.gear && p.tilt.visible) p.gear.tick(t, Math.min(1, hi + (p.node === hover ? 0.3 : 0)), face);
        if (p.ring) p.tilt.getWorldPosition(p.ring.uniforms.uCenter.value);
        // Flat: the planet stays where it is (its button follows it) but is not drawn.
        if (flat) p.tilt.children.forEach((c) => (c.visible = false));
      });
      if (corona) corona.quaternion.copy(camera.quaternion).premultiply(planets[0].tilt.getWorldQuaternion(q).invert());

      links.forEach((l) => {
        const hi = l.a === focus || l.b === focus ? 1 : l.a === hover || l.b === hover ? 0.7 : 0;
        l.mat.uniforms.uHi.value = hi;
        l.mat.uniforms.uShow.value = (still ? 1 : grow((since - 700 - depthOf(l.b) * 220) / 700)) * Math.min(planets[l.a].vis, planets[l.b].vis);
        l.mesh.visible = l.mat.uniforms.uShow.value > 0.01;
        l.mesh.scale.x = l.mesh.scale.z = 0.012 + 0.012 * hi;
      });

      // The moons: shown round their planet while its page is open (not on the whole map).
      const moonsOn = !whole && focus === moonOwner && planets[moonOwner]?.vis > 0.5;
      moons.forEach((m, j) => {
        m.vis += ((moonsOn ? 1 : 0) - m.vis) * (still ? 1 : 0.1);
        const come = still ? 1 : grow((nowMs - m.at) / 700);
        const hi = hover === planets.length + j ? 1 : 0;
        m.mat.uniforms.uHi.value += (hi - m.mat.uniforms.uHi.value) * (still ? 1 : 0.15);
        // The one under the mouse grows and turns faster (it answers before you press it).
        const sc = Math.max(0.001, come * grow(m.vis)) * (1 + 0.32 * m.mat.uniforms.uHi.value);
        m.tilt.scale.setScalar(sc);
        m.tilt.visible = sc > 0.01 && !flat;
        m.body.rotation.y = t * (0.08 + (j % 5) * 0.02 + m.mat.uniforms.uHi.value * 0.25);
        // A star twinkles at its own pace (still with "reduce motion").
        if (m.flare) m.flare.scale.setScalar(m.r * 5 * (still ? 1 : 1 + 0.12 * Math.sin(t * (1.3 + (j % 4) * 0.35) + j * 1.7)) * (1 + 0.3 * m.mat.uniforms.uHi.value));
        m.linkMat.uniforms.uShow.value = (still ? 1 : grow((nowMs - m.at - 150) / 600)) * m.vis;
        m.linkMat.uniforms.uHi.value = hi;
        m.link.visible = m.linkMat.uniforms.uShow.value > 0.01;
      });

      if (colors.light) renderer.render(scene, camera);
      else composer.render();

      // Where each page planet is on the screen, for its button and its name.
      if (sky.onPlace) {
        planets.forEach((p, k) => {
          p.tilt.getWorldPosition(tmp);
          tmp2.copy(tmp).applyMatrix4(camera.matrixWorldInverse);
          const w = -tmp2.z;
          tmp.project(camera);
          places[k * 4] = (tmp.x * 0.5 + 0.5) * cssW;
          places[k * 4 + 1] = (1 - (tmp.y * 0.5 + 0.5)) * cssH;
          places[k * 4 + 2] = ((p.r * p.tilt.scale.x * e[5]) / Math.max(w, 0.1)) * (cssH / 2);
          places[k * 4 + 3] = w > 0.1 && p.vis > 0.5 ? w : 0;
        });
        moons.forEach((m, j) => {
          const k = planets.length + j;
          m.tilt.getWorldPosition(tmp);
          tmp2.copy(tmp).applyMatrix4(camera.matrixWorldInverse);
          const w = -tmp2.z;
          tmp.project(camera);
          places[k * 4] = (tmp.x * 0.5 + 0.5) * cssW;
          places[k * 4 + 1] = (1 - (tmp.y * 0.5 + 0.5)) * cssH;
          places[k * 4 + 2] = ((m.r * m.tilt.scale.x * e[5]) / Math.max(w, 0.1)) * (cssH / 2);
          places[k * 4 + 3] = w > 0.1 && m.vis > 0.5 ? w : 0;
        });
        sky.onPlace(places);
      }
    },
    setFlat(on) {
      if (flat === on) return;
      flat = on;
      // Back to 3D: every part shows again (the halo is set again in the next frame).
      if (!on) planets.forEach((p) => p.tilt.children.forEach((c) => (c.visible = true)));
    },
    destroy() {
      dropMoons();
      disposables.forEach((d) => d.dispose());
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  return sky;
}
