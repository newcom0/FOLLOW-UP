// A small hand on the graphics card (WebGL 2) for the galaxy: programs that are made ready without stopping the page,
// pictures to draw into, and numbers by name. shared/scenes/pane.ts is the simpler one: a single shader over the screen.

export type GL = WebGL2RenderingContext;
export type Value = number | readonly number[] | Picture;

/** Something a shader reads. */
export interface Picture {
  texture: WebGLTexture;
  /** gl.TEXTURE_2D, _CUBE_MAP or _3D. */
  kind: number;
}
/** A picture that is drawn into. */
export interface Target extends Picture {
  frame: WebGLFramebuffer;
  w: number;
  h: number;
  /** What is drawn beside the colour (the depth of the clouds). */
  second?: Picture;
}
export interface Program {
  /** The card has made it. Asking costs nothing. */
  ready: () => boolean;
  /** Chooses it and gives it its numbers. */
  use: (values?: Record<string, Value>) => void;
}

/** The card, or null where there is none (then a scene draws something simpler). `clear`: what is not drawn is seen through. */
export function openCard(canvas: HTMLCanvasElement, clear = false): GL | null {
  const gl = canvas.getContext("webgl2", { alpha: clear, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true, powerPreference: "low-power" });
  if (!gl) return null;
  gl.bindVertexArray(gl.createVertexArray());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.disable(gl.DEPTH_TEST);
  return gl;
}

/** Colours finer than 8 bits, so that a dark sky has no steps in it; null where the card cannot draw them. */
export const fineFormat = (gl: GL) => (gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float") ? ([gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] as const) : null);

const HEAD = "#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler3D;\n";
/** A triangle over all of the picture. */
export const OVER_ALL = `void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4.0 - 1.0, 0.0, 1.0); }`;

/** The programs that were asked for on each card. */
const asked = new WeakMap<GL, WebGLProgram[]>();
/**
 * Lets go of the card, but never while it is still making a program: the whole page would wait for that, for seconds
 * (signing in at once in the galaxy theme stood still for seven).
 */
export function letGo(gl: GL) {
  const side = gl.getExtension("KHR_parallel_shader_compile");
  if (side && !gl.isContextLost() && asked.get(gl)?.some((own) => !gl.getProgramParameter(own, side.COMPLETION_STATUS_KHR))) setTimeout(letGo, 500, gl);
  else gl.getExtension("WEBGL_lose_context")?.loseContext();
}

/** A program from two shaders. `broken` is told when the card does not take it. */
export function program(gl: GL, vertex: string, fragment: string, broken: (why: string) => void): Program {
  const own = gl.createProgram();
  const parts = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([kind, text]) => {
    const part = gl.createShader(kind as number)!;
    gl.shaderSource(part, HEAD + text);
    gl.compileShader(part);
    gl.attachShader(own, part);
    return part;
  });
  gl.linkProgram(own);
  asked.set(gl, [...(asked.get(gl) ?? []), own]);
  // The card makes it beside the page; without this a big shader stops the page for as long as it takes.
  const side = gl.getExtension("KHR_parallel_shader_compile");
  let state: "waits" | "ready" | "broken" = "waits";
  const places = new Map<string, WebGLUniformLocation | null>();
  /** Passed when the card has done all it was asked until then: any question before that would stop the page to wait for it. */
  let calm: WebGLSync | null = null;
  const ready = () => {
    if (state !== "waits") return state === "ready";
    if (gl.isContextLost() || (side && !gl.getProgramParameter(own, side.COMPLETION_STATUS_KHR))) return false;
    if (side && !calm) {
      calm = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      return false;
    }
    if (calm && gl.getSyncParameter(calm, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(calm);
    state = gl.getProgramParameter(own, gl.LINK_STATUS) ? "ready" : "broken";
    if (state === "broken" && !gl.isContextLost()) broken(parts.map((p) => gl.getShaderInfoLog(p)).join("\n") || (gl.getProgramInfoLog(own) ?? ""));
    return state === "ready";
  };
  return {
    ready,
    use(values = {}) {
      gl.useProgram(own);
      let unit = 0;
      for (const [name, v] of Object.entries(values)) {
        if (!places.has(name)) places.set(name, gl.getUniformLocation(own, name));
        const to = places.get(name);
        if (!to) continue;
        if (typeof v === "number") gl.uniform1f(to, v);
        else if ("texture" in v) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(v.kind, v.texture);
          gl.uniform1i(to, unit++);
        } else if (name.endsWith("[0]")) (name.startsWith("uFour") ? gl.uniform4fv : gl.uniform3fv).call(gl, to, v as number[]);
        else if (v.length === 2) gl.uniform2fv(to, v as number[]);
        else if (v.length === 3) gl.uniform3fv(to, v as number[]);
        else if (v.length === 4) gl.uniform4fv(to, v as number[]);
        else gl.uniformMatrix3fv(to, false, v as number[]);
      }
    },
  };
}

/** Makes a picture and says how it is read. */
export function picture(gl: GL, kind: number, { wrap = gl.CLAMP_TO_EDGE as number, mips = false } = {}): Picture {
  const texture = gl.createTexture();
  gl.bindTexture(kind, texture);
  gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(kind, side, wrap);
  return { texture, kind };
}

/** An empty picture to draw into, fine if the card can; `two`: with a second one of the same size beside it. */
export function target(gl: GL, w: number, h: number, { two = false, mips = false } = {}): Target {
  const [inside, format, type] = fineFormat(gl) ?? [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
  const frame = gl.createFramebuffer();
  const make = (place: number, m: boolean) => {
    const p = picture(gl, gl.TEXTURE_2D, { mips: m });
    gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, type, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, place, gl.TEXTURE_2D, p.texture, 0);
    return p;
  };
  const first = make(gl.COLOR_ATTACHMENT0, mips), second = two ? make(gl.COLOR_ATTACHMENT1, false) : undefined;
  if (two) gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  if (mips) {
    gl.bindTexture(gl.TEXTURE_2D, first.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { ...first, frame, w, h, second };
}
export function drop(gl: GL, t: Target | null | undefined) {
  if (!t) return;
  gl.deleteFramebuffer(t.frame);
  gl.deleteTexture(t.texture);
  if (t.second) gl.deleteTexture(t.second.texture);
}

/** Chance for whole numbers, the same on every card. */
export const CHANCE = `
uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 chance(ivec3 c) { return vec3(pcg(uvec3(c + 32768)) >> 8u) / 16777215.0; }
`;
/** From light as it is to light as a screen shows it: bright parts bend over softly, as on film. */
export const FILM = `
vec3 film(vec3 x) {
  x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  return pow(clamp(x, 0.0, 1.0), vec3(1.0 / 2.2));
}
`;
