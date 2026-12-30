// A picture made by the graphics card (WebGL 2) under a scene: one shader over the whole screen, for real light on the
// walls of Babylon and the rain of the cyberpunk city. A computer without a graphics card has none (`makePane` gives
// null), and the scene draws something simpler instead.

/** Numbers in a field, drawn smooth: `parts` numbers for each point (one or two). */
export interface Field {
  w: number;
  h: number;
  parts: 1 | 2;
  data: Float32Array;
}
export interface Pane {
  /** The shader's numbers, by name: one, or two to four together, or a list of threes (`name[0]`). */
  draw: (values: Record<string, number | number[]>) => void;
  /** A picture the shader reads. */
  picture: (name: string, from: HTMLCanvasElement | Field, wrap?: boolean) => void;
  /** The screen's size in CSS pixels, and how many points for each of them. */
  fit: (w: number, h: number, points: number) => void;
  free: () => void;
  /** Only of a pane that is made beside the page (`makePane`'s `beside`): is it there? "never": this card cannot. */
  ready?: () => boolean | "never";
}

const CORNERS = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4.0 - 1.0, 0.0, 1.0);
}`;
/** Every shader begins with this: `at` is the place on the screen in CSS pixels, from the top left. */
const START = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uTime;
uniform float uPoints;
out vec4 color;
#define at (vec2(gl_FragCoord.x, uSize.y * uPoints - gl_FragCoord.y) / uPoints)
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`;

/**
 * `beside`: a long shader takes a computer seconds to make ready, and the page would stand still for as long. This one is
 * made ready beside the page (where the browser can): until it is, nothing is drawn, and what it is given waits.
 */
export function makePane(canvas: HTMLCanvasElement, shader: string, beside = false): Pane | null {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, START + shader]] as const) {
    const part = gl.createShader(kind);
    if (!part) return null;
    gl.shaderSource(part, text);
    gl.compileShader(part);
    gl.attachShader(program, part);
    if (!beside && process.env.NODE_ENV !== "production" && !gl.getShaderParameter(part, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(part));
  }
  gl.linkProgram(program);
  const given = new Map<string, HTMLCanvasElement | Field>();
  const line = beside ? gl.getExtension("KHR_parallel_shader_compile") : null, waits: (() => void)[] = [];
  let there: boolean | "never" = false;
  const ready = () => {
    if (there) return there;
    if (line && !gl.isContextLost() && !gl.getProgramParameter(program, line.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (process.env.NODE_ENV !== "production" && !gl.isContextLost()) for (const part of gl.getAttachedShaders(program) ?? []) console.error(gl.getShaderInfoLog(part));
      return (there = "never");
    }
    gl.useProgram(program);
    gl.bindVertexArray(gl.createVertexArray());
    there = true;
    for (const one of waits.splice(0)) one();
    return true;
  };
  if (!line && ready() !== true) return null;
  const soon = (one: () => void) => (there === true ? one() : void waits.push(one));
  const places = new Map<string, WebGLUniformLocation | null>();
  const place = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name) ?? null;
  };
  const pictures = new Map<string, { unit: number; texture: WebGLTexture }>();
  let points = 1;
  return {
    ready,
    draw(values) {
      if (ready() !== true) return;
      for (const [name, v] of Object.entries(values)) {
        const to = place(name);
        if (!to) continue;
        if (typeof v === "number") gl.uniform1f(to, v);
        else if (name.endsWith("[0]")) gl.uniform3fv(to, v);
        else if (v.length === 2) gl.uniform2fv(to, v);
        else if (v.length === 3) gl.uniform3fv(to, v);
        else gl.uniform4fv(to, v);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    picture: (name, from, wrap) => soon(() => {
      // A pane that is kept for the next page has its pictures already.
      if (!("parts" in from) && given.get(name) === from) return;
      given.set(name, from);
      const known = pictures.get(name) ?? { unit: pictures.size, texture: gl.createTexture() };
      pictures.set(name, known);
      gl.activeTexture(gl.TEXTURE0 + known.unit);
      gl.bindTexture(gl.TEXTURE_2D, known.texture);
      if ("data" in from) {
        const two = from.parts === 2;
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, two ? gl.RG16F : gl.R16F, from.w, from.h, 0, two ? gl.RG : gl.RED, gl.FLOAT, from.data);
      } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
      const edge = wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      for (const [what, how] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, edge], [gl.TEXTURE_WRAP_T, edge]] as const) gl.texParameteri(gl.TEXTURE_2D, what, how);
      gl.uniform1i(place(name), known.unit);
    }),
    fit: (w, h, n) => soon(() => {
      points = n;
      canvas.width = Math.round(w * points);
      canvas.height = Math.round(h * points);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(place("uSize"), w, h);
      gl.uniform1f(place("uPoints"), points);
    }),
    free: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}

/** Noise that repeats without a seam, 256 points wide: fine, middle and coarse grain, and pure chance. */
export function grain(): HTMLCanvasElement {
  const n = 256;
  const canvas = Object.assign(document.createElement("canvas"), { width: n, height: n });
  const g = canvas.getContext("2d");
  if (!g) return canvas;
  const image = g.createImageData(n, n);
  const chance = (x: number, y: number, k: number) => {
    const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const smooth = (x: number, y: number, cells: number, k: number) => {
    const u = (x / n) * cells, v = (y / n) * cells;
    const i = Math.floor(u), j = Math.floor(v);
    const a = u - i, b = v - j;
    const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
    const c = (di: number, dj: number) => chance((i + di) % cells, (j + dj) % cells, k);
    return (c(0, 0) * (1 - s) + c(1, 0) * s) * (1 - t) + (c(0, 1) * (1 - s) + c(1, 1) * s) * t;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const at = (y * n + x) * 4;
      image.data[at] = 255 * (smooth(x, y, 64, 1) * 0.6 + smooth(x, y, 128, 2) * 0.4);
      image.data[at + 1] = 255 * (smooth(x, y, 16, 3) * 0.6 + smooth(x, y, 32, 4) * 0.4);
      image.data[at + 2] = 255 * (smooth(x, y, 4, 5) * 0.6 + smooth(x, y, 8, 6) * 0.4);
      image.data[at + 3] = 255;
    }
  g.putImageData(image, 0, 0);
  return canvas;
}

/** One soft pass over a field, in both directions: each number becomes the mean of its neighbours up to `r` away. */
export function soften(data: Float32Array, w: number, h: number, r: number, times = 2) {
  const line = new Float32Array(Math.max(w, h));
  const pass = (from: number, step: number, n: number) => {
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += data[from + Math.min(n - 1, Math.max(0, i)) * step];
    for (let i = 0; i < n; i++) {
      line[i] = sum / (r * 2 + 1);
      sum += data[from + Math.min(n - 1, i + r + 1) * step] - data[from + Math.max(0, i - r) * step];
    }
    for (let i = 0; i < n; i++) data[from + i * step] = line[i];
  };
  for (let k = 0; k < times; k++) {
    for (let y = 0; y < h; y++) pass(y * w, 1, w);
    for (let x = 0; x < w; x++) pass(x, w, h);
  }
  return data;
}
