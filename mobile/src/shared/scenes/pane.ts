// The website's shader panes (src/shared/scenes/pane.ts) on the phone. The same shaders and the same calls; only two
// things differ: the page does not stand still while the card makes the shader (until then `draw` does nothing), and a
// picture is given as its points, for there is no canvas to draw it on.
import type { Field, Pane } from "@web/shared/scenes/pane";
import type { Pixels } from "./glass-gl";
export { soften, type Field, type Pane } from "@web/shared/scenes/pane";

const CORNERS = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4.0 - 1.0, 0.0, 1.0);
}`;
/** Every shader begins with this: `at` is the place on the screen in points of the layout, from the top left. */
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

export interface PhonePane extends Pane {
  /** The card has made the shader: from now on `draw` draws. */
  ready: () => boolean;
}

export function makePane(canvas: HTMLCanvasElement, shader: string): PhonePane | null {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const program = gl.createProgram(), done = gl.getExtension("KHR_parallel_shader_compile")!.COMPLETION_STATUS_KHR;
  const parts = [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, START + shader]].map(([kind, text]) => {
    const part = gl.createShader(kind as number)!;
    gl.shaderSource(part, text as string);
    gl.compileShader(part);
    gl.attachShader(program, part);
    return part;
  });
  gl.linkProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  let state: "waits" | "ready" | "broken" = "waits", points = 1, size = [1, 1];
  const places = new Map<string, WebGLUniformLocation | null>();
  const place = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name) ?? null;
  };
  const pictures = new Map<string, { unit: number; texture: WebGLTexture }>();
  const fitted = () => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(place("uSize"), size[0], size[1]);
    gl.uniform1f(place("uPoints"), points);
  };
  const ready = () => {
    if (state !== "waits" || !gl.getProgramParameter(program, done)) return state === "ready";
    state = gl.getProgramParameter(program, gl.LINK_STATUS) ? "ready" : "broken";
    if (state === "broken") {
      if (!gl.isContextLost()) console.error(parts.map((p) => gl.getShaderInfoLog(p)).join("\n"));
      return false;
    }
    gl.useProgram(program);
    fitted();
    for (const [name, p] of pictures) gl.uniform1i(place(name), p.unit);
    return true;
  };
  return {
    ready,
    draw(values) {
      if (!ready()) return;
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
    picture(name, from: HTMLCanvasElement | Field, wrap) {
      const known = pictures.get(name) ?? { unit: pictures.size, texture: gl.createTexture() };
      pictures.set(name, known);
      gl.activeTexture(gl.TEXTURE0 + known.unit);
      gl.bindTexture(gl.TEXTURE_2D, known.texture);
      if ("parts" in from) {
        const two = from.parts === 2;
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, two ? gl.RG16F : gl.R16F, from.w, from.h, 0, two ? gl.RG : gl.RED, gl.FLOAT, from.data);
      } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from);
      const edge = wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      for (const [what, how] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, edge], [gl.TEXTURE_WRAP_T, edge]] as const) gl.texParameteri(gl.TEXTURE_2D, what, how);
      if (state === "ready") gl.uniform1i(place(name), known.unit);
    },
    fit(w, h, n) {
      points = n;
      size = [w, h];
      canvas.width = Math.round(w * points);
      canvas.height = Math.round(h * points);
      if (state === "ready") fitted();
    },
    free: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}

/** Noise that repeats without a seam, 256 points wide, as the website makes it: fine, middle and coarse grain. */
export function grain(): HTMLCanvasElement {
  const n = 256, data = new Uint8Array(n * n * 4).fill(255);
  const chance = (x: number, y: number, k: number) => {
    const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  /** Adds one size of grain to one colour. The lines between the points are worked out once: it is 65,000 points. */
  const add = (colour: number, cells: number, k: number, share: number) => {
    const chances = Float32Array.from({ length: cells * cells }, (_, i) => chance(i % cells, Math.floor(i / cells), k));
    const wide = n / cells, soft = Float32Array.from({ length: wide }, (_, i) => (i / wide) ** 2 * (3 - (2 * i) / wide));
    for (let y = 0; y < n; y++) {
      const j = Math.floor(y / wide), up = j * cells, down = ((j + 1) % cells) * cells, t = soft[y % wide];
      for (let x = 0; x < n; x++) {
        const i = Math.floor(x / wide), next = (i + 1) % cells, s = soft[x % wide];
        sums[(y * n + x) * 3 + colour] += share * ((chances[up + i] * (1 - s) + chances[up + next] * s) * (1 - t) + (chances[down + i] * (1 - s) + chances[down + next] * s) * t);
      }
    }
  };
  const sums = new Float32Array(n * n * 3);
  for (const [colour, cells, k, share] of [[0, 64, 1, 0.6], [0, 128, 2, 0.4], [1, 16, 3, 0.6], [1, 32, 4, 0.4], [2, 4, 5, 0.6], [2, 8, 6, 0.4]]) add(colour, cells, k, share);
  for (let i = 0; i < n * n; i++) for (let k = 0; k < 3; k++) data[i * 4 + k] = 255 * sums[i * 3 + k];
  return { width: n, height: n, data } satisfies Pixels as unknown as HTMLCanvasElement;
}
