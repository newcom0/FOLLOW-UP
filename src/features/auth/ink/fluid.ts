// The moving ink of the sign-in page: a small fluid simulation on the graphics card (WebGL 2). Two pictures are kept: how
// fast the water moves at every point, and how much ink is there. Each step turns the water (curl), keeps it from piling
// up (pressure), then carries both pictures along with it.
//
// The method and the simulation shaders are adapted from "WebGL Fluid Simulation"
// (https://github.com/PavelDoGreat/WebGL-Fluid-Simulation), used under the MIT License:
//
//   MIT License. Copyright (c) 2017 Pavel Dobryakov
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
//   documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
//   rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
//   permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright
//   notice and this permission notice shall be included in all copies or substantial portions of the Software.
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
//   WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
//   COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
//   OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
//
// Ours: one ink instead of colours, drops that can be lines, a real clock, and the drawing: flat tones with clean edges
// (paper, two greys, ink), which draw back from the words.
import type { Box, Point } from "./layout";

export type Rgb = [number, number, number];
export interface InkColors {
  paper: Rgb;
  soft: Rgb;
  ink: Rgb;
}
/** How fine the two pictures are (their short side) and how many rounds the pressure gets. */
export interface Quality {
  water: number;
  ink: number;
  rounds: number;
}

/** What is left of the ink and of the movement after one sixtieth of a second. */
const INK_STAYS = 0.97;
const WATER_STAYS = 0.96;
const PRESSURE_STAYS = 0.8;
const CURL = 38;
/** The most places with words that the ink draws back from (the header's two ends, the lines, the footer). */
const MAX_BOXES = 8;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 corner;
uniform vec2 texel;
out vec2 uv; out vec2 l; out vec2 r; out vec2 t; out vec2 b;
void main () {
  uv = corner * 0.5 + 0.5;
  l = uv - vec2(texel.x, 0.0); r = uv + vec2(texel.x, 0.0);
  t = uv + vec2(0.0, texel.y); b = uv - vec2(0.0, texel.y);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv; in vec2 l; in vec2 r; in vec2 t; in vec2 b;
out vec4 o;
`;

const SHADERS = {
  /** Fades a picture evenly (the pressure of the last step is a good start for this one). */
  fade: `uniform sampler2D source; uniform float value;
void main () { o = value * texture(source, uv); }`,
  /** Adds a drop: round when a and b are one point, a line between them when not. */
  drop: `uniform sampler2D source; uniform vec2 view; uniform vec2 a; uniform vec2 c; uniform float size; uniform float hard; uniform vec2 value;
void main () {
  vec2 p = uv * view - a; vec2 d = c - a;
  float along = clamp(dot(p, d) / max(dot(d, d), 1e-4), 0.0, 1.0);
  vec2 off = (p - d * along) / size;
  // Soft for the water; for the ink a rounder top with a steep side, so a circle is a circle.
  float far = dot(off, off);
  o = vec4(texture(source, uv).xy + exp(-mix(far, far * far, hard)) * value, 0.0, 1.0);
}`,
  curl: `uniform sampler2D water;
void main () {
  o = vec4(0.5 * (texture(water, r).y - texture(water, l).y - texture(water, t).x + texture(water, b).x), 0.0, 0.0, 1.0);
}`,
  turn: `uniform sampler2D water; uniform sampler2D curls; uniform float curl; uniform float dt;
void main () {
  float L = texture(curls, l).x; float R = texture(curls, r).x; float T = texture(curls, t).x; float B = texture(curls, b).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force = force / (length(force) + 0.0001) * curl * texture(curls, uv).x * vec2(1.0, -1.0);
  o = vec4(texture(water, uv).xy + force * dt, 0.0, 1.0);
}`,
  spread: `uniform sampler2D water;
void main () {
  float L = texture(water, l).x; float R = texture(water, r).x; float T = texture(water, t).y; float B = texture(water, b).y;
  vec2 C = texture(water, uv).xy;
  if (l.x < 0.0) L = -C.x; if (r.x > 1.0) R = -C.x; if (t.y > 1.0) T = -C.y; if (b.y < 0.0) B = -C.y;
  o = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`,
  pressure: `uniform sampler2D before; uniform sampler2D spread;
void main () {
  o = vec4((texture(before, l).x + texture(before, r).x + texture(before, b).x + texture(before, t).x - texture(spread, uv).x) * 0.25, 0.0, 0.0, 1.0);
}`,
  settle: `uniform sampler2D before; uniform sampler2D water;
void main () {
  o = vec4(texture(water, uv).xy - vec2(texture(before, r).x - texture(before, l).x, texture(before, t).x - texture(before, b).x), 0.0, 1.0);
}`,
  /** Carries a picture along with the water: what is here now came from a little way back. */
  carry: `uniform sampler2D water; uniform sampler2D source; uniform vec2 cell; uniform float dt; uniform float stays;
void main () { o = vec4(stays * texture(source, uv - dt * texture(water, uv).xy * cell).xy, 0.0, 1.0); }`,
  /** The picture people see. */
  show: `uniform sampler2D ink; uniform vec2 inkSize; uniform vec2 view;
uniform vec3 paper; uniform vec3 soft; uniform vec3 dark; uniform vec3 node; uniform vec4 boxes[${MAX_BOXES}]; uniform int boxCount;
uniform float edge; uniform float under;
// Read between the picture's points along a curve (four reads), so a tone's edge is round and shows no small squares.
float smoothInk (vec2 at) {
  vec2 p = at * inkSize - 0.5; vec2 f = fract(p); p -= f;
  vec2 f2 = f * f; vec2 f3 = f2 * f;
  vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0; vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0; vec2 w3 = f3 / 6.0;
  vec2 g0 = w0 + w1; vec2 g1 = 1.0 - g0;
  vec2 h0 = (p - 0.5 + w1 / g0) / inkSize; vec2 h1 = (p + 1.5 + w3 / g1) / inkSize;
  return g0.y * (g0.x * texture(ink, h0).x + g1.x * texture(ink, vec2(h1.x, h0.y)).x)
       + g1.y * (g0.x * texture(ink, vec2(h0.x, h1.y)).x + g1.x * texture(ink, h1).x);
}
float over (float edge, float v) { float w = max(fwidth(v), 1e-5) * 0.75; return smoothstep(edge - w, edge + w, v); }
void main () {
  vec2 p = vec2(uv.x, 1.0 - uv.y) * view;
  // How far the nearest words are: near them the ink thins out.
  float near = 1e4;
  for (int i = 0; i < boxCount; i++) {
    vec2 q = abs(p - boxes[i].xy) - boxes[i].zw;
    near = min(near, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0));
  }
  float clear = smoothstep(0.0, edge, near);
  // Under words there is at most the light grey, and only the share "under" lets through.
  // (Where little is let through, thinning is enough, and its edge is round; the limit alone would cut it straight.)
  float most = under < 0.1 ? 20.0 : mix(0.5, 20.0, smoothstep(0.45, 1.0, clear));
  float v = min(smoothInk(uv) * mix(under, 1.0, clear * clear), most);
  vec3 c = mix(paper, soft, over(0.16, v));
  c = mix(c, mix(soft, dark, 0.45), over(0.55, v));
  c = mix(c, dark, over(1.1, v));
  // The one node that draws the ink: a circle with a ring of paper round it.
  float d = length(p - node.xy) - node.z * mix(0.0, 1.0, clear);
  float px = max(fwidth(d), 1e-4);
  if (node.z > 0.0 && clear > 0.02) {
    c = mix(paper, c, smoothstep(4.5 - px, 4.5 + px, d));
    c = mix(dark, c, smoothstep(-px, px, d));
  }
  o = vec4(c, 1.0);
}`,
};
type Name = keyof typeof SHADERS;

interface Picture {
  texture: WebGLTexture;
  frame: WebGLFramebuffer;
  w: number;
  h: number;
}
interface Pair {
  now: Picture;
  next: Picture;
}

export interface Fluid {
  resize(w: number, h: number, dpr: number): void;
  setQuality(q: Quality): void;
  setColors(c: InkColors): void;
  /** A drop of ink, round or (with `to`) a line. Places and sizes in CSS pixels. */
  drop(at: Point, size: number, amount: number, to?: Point): void;
  /** Pushes the water at a point, in CSS pixels a second. */
  push(at: Point, vx: number, vy: number, size: number): void;
  /** Moves everything on by `dt` seconds; `hold`: the ink stays as it is. */
  step(dt: number, hold?: boolean): void;
  /** `clear`: where words are. The ink thins out from `edge` pixels before them; `under` of it (0 to 1) is left there. */
  draw(node: (Point & { r: number }) | null, clear: Box[], edge: number, under: number): void;
  destroy(): void;
}

interface Begun {
  gl: WebGL2RenderingContext;
  made: Map<Name, { program: WebGLProgram; fragment: WebGLShader }>;
}
/** The card is asked for all the programs, and nothing about them: a question would stop the page until they are made. */
function begin(canvas: HTMLCanvasElement): Begun | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    // Drawn by the processor instead of a graphics card: too slow, a still picture is better.
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl || !(gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float"))) return null;

  const compile = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  const made: Begun["made"] = new Map();
  for (const name of Object.keys(SHADERS) as Name[]) {
    const program = gl.createProgram();
    const fragment = compile(gl.FRAGMENT_SHADER, HEAD + SHADERS[name]);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    made.set(name, { program, fragment });
  }
  return { gl, made };
}

/** The ink on this canvas; null when the browser or the computer cannot draw it well. The page waits for it (the app's way). */
export function createFluid(canvas: HTMLCanvasElement, quality: Quality): Fluid | null {
  const begun = begin(canvas);
  return begun && finish(canvas, begun, quality);
}

/**
 * The same, made beside the page: a slow or busy card kept the whole sign-in page standing still until its programs were
 * made (31 December 2026). `gone`: nobody waits for it any more.
 */
export async function fluidBeside(canvas: HTMLCanvasElement, quality: Quality, gone: () => boolean): Promise<Fluid | null> {
  const begun = begin(canvas);
  if (!begun) return null;
  const { gl, made } = begun, side = gl.getExtension("KHR_parallel_shader_compile");
  // This question alone is answered at once.
  const waits = () => !!side && !gl.isContextLost() && [...made.values()].some(({ program }) => !gl.getProgramParameter(program, side.COMPLETION_STATUS_KHR));
  const later = () => new Promise((r) => setTimeout(r, 30));
  while (waits()) await later();
  // Every other question waits for all the card was asked before it, so the last of that has to be done too.
  const calm = side && gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  while (calm && !gl.isContextLost() && gl.getSyncParameter(calm, gl.SYNC_STATUS) !== gl.SIGNALED) await later();
  gl.deleteSync(calm);
  if (!gone() && !gl.isContextLost()) return finish(canvas, begun, quality);
  letGo(gl);
  return null;
}
const letGo = (gl: WebGL2RenderingContext) => gl.getExtension("WEBGL_lose_context")?.loseContext();

function finish(canvas: HTMLCanvasElement, { gl, made }: Begun, quality: Quality): Fluid | null {
  const programs = {} as Record<Name, { program: WebGLProgram; at: Record<string, WebGLUniformLocation | null> }>;
  for (const [name, { program, fragment }] of made) {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (process.env.NODE_ENV !== "production") console.warn(name, gl.getShaderInfoLog(fragment), gl.getProgramInfoLog(program));
      return null;
    }
    gl.deleteShader(fragment);
    const at: Record<string, WebGLUniformLocation | null> = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const u = gl.getActiveUniform(program, i)!.name.replace("[0]", "");
      at[u] = gl.getUniformLocation(program, u);
    }
    programs[name] = { program, at };
  }

  // One triangle strip that covers whatever is drawn on.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  const picture = (w: number, h: number, inner: number, format: number, filter: number): Picture => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, gl.HALF_FLOAT, null);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { texture, frame, w, h };
  };
  const drop = (p: Picture | undefined) => {
    if (!p) return;
    gl.deleteTexture(p.texture);
    gl.deleteFramebuffer(p.frame);
  };

  let view = { w: 1, h: 1 };
  let water: Pair | undefined;
  let ink: Pair | undefined;
  let pressure: Pair | undefined;
  let curls: Picture | undefined;
  let spread: Picture | undefined;
  let current: { program: WebGLProgram; at: Record<string, WebGLUniformLocation | null> };
  let unit = 0;

  const pick = (name: Name) => {
    current = programs[name];
    unit = 0;
    gl.useProgram(current.program);
  };
  const read = (name: string, p: Picture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, p.texture);
    gl.uniform1i(current.at[name], unit);
    unit += 1;
  };
  const one = (name: string, v: number) => gl.uniform1f(current.at[name], v);
  const two = (name: string, x: number, y: number) => gl.uniform2f(current.at[name], x, y);
  const paint = (to: Picture | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.frame ?? null);
    gl.viewport(0, 0, to?.w ?? canvas.width, to?.h ?? canvas.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const swap = (p: Pair) => {
    const was = p.now;
    p.now = p.next;
    p.next = was;
  };

  const free = () => {
    for (const p of [water, ink, pressure]) {
      drop(p?.now);
      drop(p?.next);
    }
    drop(curls);
    drop(spread);
  };
  /** The pictures for this screen's shape; what was on them flows on in the new ones. */
  const build = () => {
    const sides = (short: number) => {
      const wide = view.w >= view.h;
      const long = Math.round(short * (wide ? view.w / view.h : view.h / view.w));
      return wide ? ([long, short] as const) : ([short, long] as const);
    };
    const old = { water, ink, pressure, curls, spread };
    const [ww, wh] = sides(quality.water);
    const [iw, ih] = sides(quality.ink);
    const pair = (w: number, h: number, inner: number, format: number, filter: number): Pair => ({ now: picture(w, h, inner, format, filter), next: picture(w, h, inner, format, filter) });
    water = pair(ww, wh, gl.RG16F, gl.RG, gl.LINEAR);
    ink = pair(iw, ih, gl.R16F, gl.RED, gl.LINEAR);
    pressure = pair(ww, wh, gl.R16F, gl.RED, gl.NEAREST);
    curls = picture(ww, wh, gl.R16F, gl.RED, gl.NEAREST);
    spread = picture(ww, wh, gl.R16F, gl.RED, gl.NEAREST);
    pick("fade");
    one("value", 1);
    for (const [from, to] of [[old.water, water], [old.ink, ink]] as const) {
      if (!from) continue;
      unit = 0;
      read("source", from.now);
      paint(to.now);
    }
    for (const p of [old.water, old.ink, old.pressure]) {
      drop(p?.now);
      drop(p?.next);
    }
    drop(old.curls);
    drop(old.spread);
  };

  const addTo = (pair: Pair, at: Point, to: Point, size: number, hard: number, x: number, y: number) => {
    pick("drop");
    read("source", pair.now);
    two("view", view.w, view.h);
    two("a", at.x, view.h - at.y);
    two("c", to.x, view.h - to.y);
    one("size", size);
    one("hard", hard);
    two("value", x, y);
    paint(pair.next);
    swap(pair);
  };

  return {
    resize(w, h, dpr) {
      const cw = Math.round(w * dpr);
      const ch = Math.round(h * dpr);
      if (canvas.width === cw && canvas.height === ch && water) return;
      canvas.width = cw;
      canvas.height = ch;
      view = { w, h };
      build();
    },
    setQuality(q) {
      quality = q;
      build();
    },
    setColors(c) {
      pick("show");
      gl.uniform3f(current.at.paper, ...c.paper);
      gl.uniform3f(current.at.soft, ...c.soft);
      gl.uniform3f(current.at.dark, ...c.ink);
    },
    drop(at, size, amount, to = at) {
      if (ink) addTo(ink, at, to, size, 1, amount, 0);
    },
    push(at, vx, vy, size) {
      // The water's speed is kept in its own squares a second.
      const cells = water ? water.now.h / view.h : 0;
      if (water) addTo(water, at, at, size, 0, vx * cells, -vy * cells);
    },
    step(dt, hold) {
      if (!water || !ink || !pressure || !curls || !spread) return;
      const frames = dt * 60;
      const { w, h } = water.now;
      const cell = () => two("texel", 1 / w, 1 / h);

      pick("curl");
      cell();
      read("water", water.now);
      paint(curls);

      pick("turn");
      cell();
      read("water", water.now);
      read("curls", curls);
      one("curl", CURL);
      one("dt", dt);
      paint(water.next);
      swap(water);

      pick("spread");
      cell();
      read("water", water.now);
      paint(spread);

      pick("fade");
      read("source", pressure.now);
      one("value", PRESSURE_STAYS);
      paint(pressure.next);
      swap(pressure);

      pick("pressure");
      cell();
      read("spread", spread);
      for (let i = 0; i < quality.rounds; i++) {
        unit = 1;
        read("before", pressure.now);
        paint(pressure.next);
        swap(pressure);
      }

      pick("settle");
      cell();
      read("before", pressure.now);
      read("water", water.now);
      paint(water.next);
      swap(water);

      pick("carry");
      two("cell", 1 / w, 1 / h);
      one("dt", dt);
      one("stays", WATER_STAYS ** frames);
      read("water", water.now);
      gl.uniform1i(current.at.source, 0);
      paint(water.next);
      swap(water);

      unit = 0;
      read("water", water.now);
      read("source", ink.now);
      one("stays", hold ? 1 : INK_STAYS ** frames);
      paint(ink.next);
      swap(ink);
    },
    draw(node, clear, edge, under) {
      if (!ink) return;
      pick("show");
      read("ink", ink.now);
      two("inkSize", ink.now.w, ink.now.h);
      two("view", view.w, view.h);
      one("edge", edge);
      one("under", under);
      gl.uniform3f(current.at.node, node?.x ?? 0, node?.y ?? 0, node?.r ?? 0);
      const list = clear.slice(0, MAX_BOXES);
      gl.uniform1i(current.at.boxCount, list.length);
      if (list.length) gl.uniform4fv(current.at.boxes, list.flatMap((b) => [b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2]));
      paint(null);
    },
    destroy() {
      free();
      // Frees the graphics card at once, instead of when the browser gets to it.
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
