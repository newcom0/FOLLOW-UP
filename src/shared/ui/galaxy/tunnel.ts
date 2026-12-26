// The tunnel (Yasser, 17 December 2026: his "Tunnel" three.js scene and screen recording, "make this a splash after
// every sign in"). A wormhole of additive points whose walls ripple and swirl with noise, deep indigo to electric cyan,
// with violet flames bleeding in from the corners and faint cyan motes drifting past the lens. The camera sits inside
// the tube and flies down its throat as the splash plays (in the scene it followed the page's scroll); the pointer
// banks the flight and parts the walls where it points.
//
// His numbers are used as given. His three composers drew on camera layers the points are not on, so their bloom
// added nothing to the picture: what shows is the points with the background and corner flames, drawn here the same
// way in one pass.

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { warmUp } from "./warm-up";

const Lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
function hexToVec3(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

const SNOISE = /* glsl */ `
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
  vec4 j = p - 49.0 * floor(p * ns.z *ns.z);
  vec4 x_ = floor(j * ns.z); vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ *ns.x + ns.yyyy; vec4 y = y_ *ns.x + ns.yyyy; vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy); vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.0 + 1.0; vec4 s1 = floor(b1)*2.0 + 1.0; vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy; vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy,h.x); vec3 p1 = vec3(a0.zw,h.y); vec3 p2 = vec3(a1.xy,h.z); vec3 p3 = vec3(a1.zw,h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0); m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}`;

const TUNNEL_VS = /* glsl */ `
uniform float uTime; uniform float uSize; uniform float uSwirl; uniform float uScale;
uniform vec3 uColLow; uniform vec3 uColHigh;
uniform vec3 uCursor; uniform float uRepelRadius; uniform float uRepelStrength; uniform float uActivity;
varying float vFade; varying vec3 vColor;
${SNOISE}
void main() {
  vec3 wp = vec3(position.x * 7.0, 0.0, position.z * 25.0);
  wp.x += position.y * 6.0;
  float wn = snoise(vec3(wp.x * 0.08, wp.z * 0.08, uTime * 0.15)) * 2.0;
  wn += snoise(vec3(wp.x * 0.16, wp.z * 0.16, uTime * 0.3)) * 0.8;

  float tunnelR = 12.0;
  float currentSliceRadius = sqrt(max(0.0, 17.64 - position.z * position.z));
  float maxSliceWidth = 9.2195 * currentSliceRadius;
  float normalizedX = wp.x / (maxSliceWidth + 0.001);
  float tunnelAngle = normalizedX * 3.14159265;

  float jitterAngle = snoise(vec3(position.x * 15.0, position.y * 15.0, uTime * 0.1)) * 0.35;
  float jitterZ = snoise(vec3(position.y * 15.0, position.z * 15.0, uTime * 0.1)) * 4.0;
  float ambientSwirl = snoise(vec3(position.x * 5.0, position.y * 5.0, uTime * 0.2)) * 3.0;
  tunnelAngle += jitterAngle + ambientSwirl * uSwirl;

  float dynamicR = tunnelR - wn;
  vec3 tunnelPos = vec3(dynamicR * sin(tunnelAngle), -dynamicR * cos(tunnelAngle), wp.z + jitterZ);

  vec3 finalPos = tunnelPos * uScale;
  vec4 modelPosition = modelMatrix * vec4(finalPos, 1.0);
  vec3 toP = modelPosition.xyz - uCursor;
  float cd = length(toP);
  float fall = smoothstep(uRepelRadius, 0.0, cd);
  modelPosition.xyz += normalize(toP + vec3(0.0001)) * fall * uRepelStrength * uActivity;
  vec4 mvPosition = viewMatrix * modelPosition;

  float colMix = smoothstep(-3.0, 3.0, position.y + position.x * 0.5);
  vColor = mix(uColLow, uColHigh, clamp(colMix, 0.0, 1.0));
  vFade = 1.0;

  gl_PointSize = uSize * (10.0 / -mvPosition.z);
  gl_PointSize = max(gl_PointSize, 1.5);
  gl_Position = projectionMatrix * mvPosition;
}`;

const TUNNEL_FS = /* glsl */ `
uniform float uOpacity; uniform float uBrightness; uniform float uAppear;
varying float vFade; varying vec3 vColor;
void main() {
  vec2 xy = gl_PointCoord - 0.5;
  float ll = length(xy);
  if (ll > 0.5) discard;
  float a = smoothstep(0.5, 0.1, ll);
  gl_FragColor = vec4(vColor * uBrightness, vFade * a * uOpacity * uAppear);
}`;

const ATMO_VS = /* glsl */ `
attribute float size; attribute float seed; uniform float uTime; uniform vec2 uRes;
varying float vA;
vec3 warp(vec3 p, float t){ float c=0.9,a=1.9,b=0.02,s=0.05; p*=2.;
  p.x+=c*sin(s*t+a*p.y)+t*b; p.y+=c*cos(s*t+a*p.x); p.y+=c*sin(s*t+a*p.z)+t*b;
  p.z+=c*cos(s*t+a*p.y); p.z+=c*sin(s*t+a*p.x)+t*b; p.x+=c*cos(s*t+a*p.z);
  return cos(p+vec3(1,2,4)); }
void main(){
  vec3 v = position*4.0 + warp(position, uTime)*1.2;
  vec4 mv = modelViewMatrix * vec4(v, 1.0);
  float r = length(v); float farF = 1.0 - smoothstep(5.0, 6.5, r); float nearF = smoothstep(0.0, 0.5, -mv.z);
  vA = farF * nearF;
  gl_PointSize = size * uRes.y / 900.0 / -mv.z; gl_PointSize = max(gl_PointSize, 1.0);
  gl_Position = projectionMatrix * mv;
}`;

const ATMO_FS = /* glsl */ `
uniform vec3 uColor; varying float vA;
void main(){ vec2 p = gl_PointCoord - 0.5; float l = length(p); if (l > 0.5) discard;
  float tex = smoothstep(0.5, 0.0, l); gl_FragColor = vec4(uColor * tex, tex * vA * 0.6); }`;

// The background, the corner flames and the drawn scene, added together (his FinalPass without its empty textures).
const FinalPass = {
  uniforms: {
    iTime: { value: 0 },
    tDiffuse: { value: null },
    uBg: { value: hexToVec3("#0a0524") },
    uFlameA: { value: hexToVec3("#2bf0ff") },
    uFlameB: { value: hexToVec3("#7a3cff") },
    uFlameAmt: { value: 0.2 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform float iTime; uniform sampler2D tDiffuse;
uniform vec3 uBg; uniform vec3 uFlameA; uniform vec3 uFlameB; uniform float uFlameAmt;
varying vec2 vUv;
vec3 warp3d(vec3 pos, float t){ float curv=.8,a=1.9,b=0.7; pos*=2.;
  pos.x+=curv*sin(t+a*pos.y)+t*b; pos.y+=curv*cos(t+a*pos.x);
  pos.y+=curv*sin(t+a*pos.z)+t*b; pos.z+=curv*cos(t+a*pos.y);
  pos.z+=curv*sin(t+a*pos.x)+t*b; pos.x+=curv*cos(t+a*pos.z);
  return 0.5+0.5*cos(pos.xyz+vec3(1,2,4)); }
void main(){
  vec2 uv = 2.*vUv - 1.;
  vec3 w = pow(warp3d(vec3(uv.x, sin(uv.y), uv.y), iTime*1.5), vec3(1.5));
  vec3 flame = 1.5*uFlameA*w.x; flame*=w.y; flame += uFlameB*w.z;
  flame *= smoothstep(0.25, 1., abs(uv.y));
  float md = smoothstep(-0.7, 1., -uv.y*uv.x); flame *= md*md;
  vec3 bg = uBg * (1.0 - 0.4 * length(uv));
  gl_FragColor = vec4(bg + flame*uFlameAmt + texture2D(tDiffuse, vUv).xyz, 1.);
}`,
};

export interface Tunnel {
  /** Draws one frame; `fly` is how far down the throat the camera is (0 at the mouth, 1 deep inside). */
  frame(nowMs: number, fly: number): void;
  resize(): void;
  destroy(): void;
}

export function createTunnel(canvas: HTMLCanvasElement, opts: { light: boolean }): Tunnel | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  camera.position.set(0, 0, 20);
  scene.add(camera);

  // The tunnel: a sphere's grid of points, every one moved onto the tube in the shader.
  // A phone draws fewer points (19 200, not 43 200): the same walls of light, a slow phone keeps up (Lighthouse).
  const segs = opts.light ? [80, 240] : [200, 600];
  const tunnelGeo = new THREE.SphereGeometry(4.2, segs[0], segs[1]);
  const uniforms = {
    uTime: { value: 0 },
    uAppear: { value: 0 },
    uColLow: { value: hexToVec3("#180a3a") },
    uColHigh: { value: hexToVec3("#2bf0ff") },
    uOpacity: { value: 1.44 },
    uSize: { value: 5 },
    uBrightness: { value: 0.4 },
    uSwirl: { value: 0.39 },
    uScale: { value: 0.17 },
    uCursor: { value: new THREE.Vector3() },
    uRepelRadius: { value: 2.4 },
    uRepelStrength: { value: 0.8 },
    uActivity: { value: 0 },
  };
  const tunnelMat = new THREE.ShaderMaterial({ uniforms, vertexShader: TUNNEL_VS, fragmentShader: TUNNEL_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(tunnelGeo, tunnelMat);
  points.frustumCulled = false;
  const group = new THREE.Group();
  group.add(points);
  scene.add(group);

  // The motes drifting past the lens.
  const N = 300;
  const positions = new Float32Array(N * 3);
  const sizes = new Float32Array(N);
  const seeds = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    positions[i * 3] = 2 * Math.random() - 1;
    positions[i * 3 + 1] = 2 * Math.random() - 1;
    positions[i * 3 + 2] = 2 * Math.random() - 1;
    sizes[i] = 24 * (0.4 + Math.random());
    seeds[i] = Math.random();
  }
  const atmoGeo = new THREE.BufferGeometry();
  atmoGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  atmoGeo.setAttribute("size", new THREE.Float32BufferAttribute(sizes, 1));
  atmoGeo.setAttribute("seed", new THREE.Float32BufferAttribute(seeds, 1));
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: hexToVec3("#8fe6ff") }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: ATMO_VS,
    fragmentShader: ATMO_FS,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
  const motes = new THREE.Points(atmoGeo, atmoMat);
  motes.frustumCulled = false;
  scene.add(motes);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const finalPass = new ShaderPass(FinalPass);
  composer.addPass(finalPass);

  // The pointer: it banks the flight and parts the walls where it points (while it moves).
  const mouseTarget = { x: 0, y: 0 };
  const mouse = { x: 0, y: 0 };
  const POINTER = { active: false, lastMove: 0, world: new THREE.Vector3(), activity: 0 };
  const onMove = (e: PointerEvent) => {
    mouseTarget.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouseTarget.y = -((e.clientY / window.innerHeight) * 2 - 1);
    POINTER.active = true;
    POINTER.lastMove = performance.now();
  };
  const onOut = () => {
    POINTER.active = false;
  };
  window.addEventListener("pointermove", onMove);
  document.addEventListener("pointerleave", onOut);
  const _ndc = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _tgt = new THREE.Vector3();
  const updatePointerWorld = () => {
    _tgt.set(0, 0, 0);
    if (POINTER.active) {
      _ndc.set(mouse.x, mouse.y, 0.5).unproject(camera);
      _dir.copy(_ndc).sub(camera.position).normalize();
      const dn = _dir.z;
      if (Math.abs(dn) > 1e-4) {
        const tt = -camera.position.z / dn;
        if (tt > 0 && Number.isFinite(tt)) _tgt.copy(camera.position).addScaledVector(_dir, tt);
      }
    }
    POINTER.world.lerp(_tgt, 0.12);
    const idle = (performance.now() - POINTER.lastMove) / 1000;
    POINTER.activity += ((POINTER.active && idle < 3 ? 1 : 0) - POINTER.activity) * 0.06;
  };

  // It appears when the graphics card has its programs ready; until then the page is free (warm-up.ts).
  let appearStart = -1;
  const coolDown = warmUp(renderer, () => [[scene, camera]], () => {
    appearStart = performance.now();
  });
  let t0 = performance.now() / 1000;
  let rollPhase = 0;
  let scrollSmooth = 0;
  let scrollCurrent = 0;

  return {
    frame(nowMs, fly) {
      if (appearStart < 0) return;
      // His scroll, double-damped: here the splash's own progress down the tube.
      scrollSmooth = Lerp(scrollSmooth, clamp(fly, 0, 1), 0.1);
      scrollCurrent = Lerp(scrollCurrent, scrollSmooth, 0.06);
      mouse.x = Lerp(mouse.x, mouseTarget.x, 0.06);
      mouse.y = Lerp(mouse.y, mouseTarget.y, 0.06);
      const scroll = scrollCurrent;
      const m = mouse;

      const t = nowMs / 1000;
      const dt = Math.min(0.05, t - t0);
      t0 = t;
      uniforms.uTime.value = t;
      camera.position.set(m.x * 0.12, m.y * 0.12, 20 - scroll * 34);
      camera.lookAt(m.x * 0.6, m.y * 0.6, camera.position.z - 12);
      updatePointerWorld();
      uniforms.uSwirl.value = 0.39 * (1 + scroll * 1.5);
      rollPhase += dt * (0.065 + scroll * 0.05);
      group.rotation.z = rollPhase;
      uniforms.uCursor.value.copy(POINTER.world);
      uniforms.uActivity.value = POINTER.activity;
      // A quicker fade in than the scene's (it is a short splash).
      const elapsed = (nowMs - appearStart) / 1000;
      uniforms.uAppear.value = clamp((elapsed - 0.05) / 0.7, 0, 1);

      atmoMat.uniforms.uTime.value = t * 1.0 * 8.0;
      motes.position.copy(camera.position);
      finalPass.uniforms.iTime.value = t;
      composer.render();
    },
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, opts.light ? 1 : 2);
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      renderer.setPixelRatio(dpr);
      // His points are sized in screen pixels on a sharp (2x) screen: the same size to the eye on any screen.
      uniforms.uSize.value = 5 * Math.min(1, dpr / 2);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      atmoMat.uniforms.uRes.value.set(w * dpr, h * dpr);
    },
    destroy() {
      coolDown();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onOut);
      tunnelGeo.dispose();
      tunnelMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
