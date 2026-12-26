// The sign-in page's black hole (Yasser, 17 December 2026: "make the black hole bigger and more fitting as a login
// page", the sun and the headline taken away). One full-screen shader: a dark heart with a thin photon ring, a tilted
// disk of hot gas turning round it (faster near the middle, brighter on the side coming towards us), the disk's far
// side bent up over the top and under the bottom by its pull, a soft violet glow, and the stars behind bent round it.
// No pictures: everything is drawn in the shader. With "reduce motion" one still frame is drawn.

import * as THREE from "three";
import { warmUp } from "./warm-up";

/**
 * The black hole's drawing, for a full-screen quad. On the sign-in page it draws the whole sky behind it too; in the
 * app (uOverlay 1) only the hole, its disk and glow, over the scene's own sky, with premultiplied alpha.
 * uSpin: how far the disk has turned (the app turns it faster during a flight); uTilt: how flat the disk looks;
 * uRoll: its slant; uGlow: how bright the glow is.
 */
export const HOLE_FS = /* glsl */ `
precision highp float;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uR;
uniform float uTime;
uniform float uSpin;
uniform float uTilt;
uniform float uRoll;
uniform float uGlow;
uniform float uOverlay;
uniform float uFade;
uniform float uPaper;
uniform vec3 uInk;
uniform vec3 uBg;
uniform vec3 uHot;
uniform vec3 uWarm;
uniform vec3 uCool;
varying vec2 vUv;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
float stars(vec2 p, float scale) {
  vec2 c = floor(p * scale), f = fract(p * scale) - 0.5;
  float h = hash(c);
  if (h < 0.93) return 0.0;
  vec2 o = vec2(hash(c + 3.1), hash(c + 7.7)) - 0.5;
  float d = length(f - o * 0.7);
  float tw = 0.6 + 0.4 * sin(uTime * (0.6 + h * 2.0) + h * 40.0);
  return smoothstep(0.045, 0.0, d) * (h - 0.93) * 14.0 * tw;
}
// The gas of the disk at a point of its plane (radius in hole radii): streaks turning, faster inside.
float gas(vec2 d) {
  float r = length(d);
  float a = atan(d.y, d.x);
  float aa = a + uSpin / pow(max(r, 0.6), 1.5);
  vec2 q = vec2(cos(aa), sin(aa)) * r;
  // Long streaks round the disk: the angle enters as a circle (no seam where it wraps), the radius stretched.
  float streak = fbm(vec2(r * 4.0, 0.0) + vec2(cos(aa), sin(aa)) * 1.3);
  float clumps = fbm(q * 1.7 + 4.0);
  return 0.25 + 0.95 * pow(streak * 0.75 + clumps * 0.45, 1.6);
}
vec3 diskColour(float r) {
  float t = clamp((r - 1.35) / 3.4, 0.0, 1.0);
  vec3 c = mix(uHot, uWarm, smoothstep(0.0, 0.3, t));
  return mix(c, uCool, smoothstep(0.3, 1.0, t)) * (1.0 - 0.55 * t);
}

void main() {
  vec2 frag = vUv * uRes;
  vec2 p = (frag - uCenter) / uR;
  float cr = cos(uRoll), sr = sin(uRoll);
  p = vec2(cr * p.x - sr * p.y, sr * p.x + cr * p.y);
  float r = length(p);
  vec3 col = vec3(0.0);

  if (uOverlay < 0.5) {
    // The sky behind, bent round the hole.
    vec2 bent = p * (1.0 + 1.6 / max(r * r, 0.2));
    col = uBg * (1.0 - 0.3 * smoothstep(0.0, 1.4, length(vUv - 0.5)));
    float neb = fbm(bent * 0.16 + vec2(uTime * 0.01, 0.0));
    col += mix(uCool, uWarm, neb) * pow(neb, 3.0) * 0.16;
    float s = stars(bent * 0.05 + 10.0, 30.0) + stars(bent * 0.05 + 3.0, 55.0) * 0.7;
    col += vec3(0.85, 0.9, 1.0) * s * smoothstep(1.2, 2.2, r);
  }

  // The soft glow round it.
  col += (uCool * 0.5 * exp(-r * 0.6) * smoothstep(0.95, 1.7, r) + uWarm * 0.2 * exp(-r * 1.2)) * uGlow;

  // The disk, tilted towards us.
  vec2 d = vec2(p.x, p.y / uTilt);
  float rd = length(d);
  float ring = smoothstep(1.3, 1.65, rd) * (1.0 - smoothstep(3.0, 5.0, rd));
  // The side turning towards us is brighter.
  float doppler = 1.0 + 0.6 * clamp(-p.x / 4.0, -1.0, 1.0);
  vec3 disk = diskColour(rd) * gas(d) * ring * doppler * 1.35;
  float far = step(0.0, p.y);
  float inHole = smoothstep(1.02, 0.98, r);
  col += disk * (1.0 - far * inHole);

  // The far side of the disk, bent over the top and under the bottom: a thin ring hugging the hole.
  float a = atan(p.y, p.x);
  float lr = (r - 1.0) / 0.75;
  float lens = smoothstep(0.0, 0.06, lr) * (1.0 - smoothstep(0.08, 0.75, lr));
  float top = 0.3 + 0.7 * smoothstep(-0.3, 0.9, p.y / max(r, 0.001));
  vec2 arcD = vec2(cos(a), sin(a)) * (1.4 + lr * 2.4);
  vec3 arc = diskColour(1.4 + lr * 2.4) * gas(arcD + 2.0) * lens * top * (1.0 + 0.5 * clamp(-p.x / 1.5, -1.0, 1.0));
  float nearDisk = (1.0 - far) * ring;
  col += arc * 1.25 * (1.0 - 0.85 * nearDisk);

  // The photon ring.
  col += uHot * 1.5 * exp(-pow((r - 1.035) / 0.018, 2.0)) * (0.75 + 0.25 * sin(a * 3.0 + uSpin * 1.5));

  // The hole: black, with the near disk in front of its lower half.
  col = mix(col, disk * nearDisk, inHole);
  col = col / (1.0 + col * 0.3);

  if (uOverlay < 0.5) {
    gl_FragColor = vec4(col, 1.0);
    return;
  }
  float lum = max(col.r, max(col.g, col.b));
  if (uPaper > 0.5) {
    // By day: the hole and its disk in ink on the paper.
    // Light enough that the page over it stays easy to read.
    float ia = clamp(max(inHole * 0.5, pow(lum, 1.4) * 0.45), 0.0, 0.5);
    ia *= uFade;
    gl_FragColor = vec4(uInk * ia, ia);
    return;
  }
  gl_FragColor = vec4(col, clamp(max(inHole, lum), 0.0, 1.0)) * uFade;
}`;

export const HOLE_VS = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.999, 1.0); }`;

/** The drawing's settings, with their starting values. */
export function holeUniforms() {
  return {
    uRes: { value: new THREE.Vector2(1, 1) },
    uCenter: { value: new THREE.Vector2(0, 0) },
    uR: { value: 100 },
    uTime: { value: 0 },
    uSpin: { value: 0 },
    uTilt: { value: 0.18 },
    uRoll: { value: 0.12 },
    uGlow: { value: 1 },
    uOverlay: { value: 0 },
    /** How much of the hole shows over the sky (1 on the map; faint behind an open page). */
    uFade: { value: 1 },
    uPaper: { value: 0 },
    uInk: { value: new THREE.Vector3(0.2, 0.1, 0.3) },
    uBg: { value: new THREE.Vector3(0.02, 0.03, 0.1) },
    uHot: { value: new THREE.Vector3(0.9, 0.97, 1) },
    uWarm: { value: new THREE.Vector3(0.85, 0.55, 0.9) },
    uCool: { value: new THREE.Vector3(0.45, 0.3, 0.7) },
  };
}

export type Rgb3 = [number, number, number];
export interface HoleColors {
  bg: Rgb3;
  hot: Rgb3;
  warm: Rgb3;
  cool: Rgb3;
}
export interface HolePlace {
  /** The hole's centre and radius in CSS pixels from the top left of the canvas. */
  x: number;
  y: number;
  r: number;
}
export interface BlackHole {
  frame(nowMs: number): void;
  resize(place: HolePlace): void;
  setColors(c: HoleColors): void;
  destroy(): void;
}

export function createBlackHole(canvas: HTMLCanvasElement, opts: { maxDpr: number }): BlackHole | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = holeUniforms();
  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: HOLE_VS, fragmentShader: HOLE_FS, depthTest: false, depthWrite: false });
  scene.add(new THREE.Mesh(geo, mat));
  const start = performance.now();
  // Its long program is prepared while the page is free (warm-up.ts); a frame asked for before that is drawn then.
  let ready = false;
  let owed = false;
  const coolDown = warmUp(renderer, () => [[scene, camera]], () => {
    ready = true;
    if (owed) hole.frame(performance.now());
  });
  const hole: BlackHole = {
    frame(now) {
      if (!ready) {
        owed = true;
        return;
      }
      uniforms.uTime.value = (now - start) / 1000 + 20;
      uniforms.uSpin.value = uniforms.uTime.value * 0.5;
      renderer.render(scene, camera);
    },
    resize(place) {
      const dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr);
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      uniforms.uRes.value.set(w * dpr, h * dpr);
      uniforms.uCenter.value.set(place.x * dpr, (h - place.y) * dpr);
      uniforms.uR.value = place.r * dpr;
    },
    setColors(c) {
      uniforms.uBg.value.set(...c.bg);
      uniforms.uHot.value.set(...c.hot);
      uniforms.uWarm.value.set(...c.warm);
      uniforms.uCool.value.set(...c.cool);
    },
    destroy() {
      coolDown();
      geo.dispose();
      mat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  return hole;
}
