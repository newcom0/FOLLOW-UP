// The website's graphics code asks a canvas for WebGL 2. The phone has a GL view instead, whose WebGL 2 is nearly the
// same: this file makes the canvas that code expects, and fills the holes.
//
// - The scenes draw into a picture of their own size (fewer points than the screen has); it is laid over the screen,
//   made larger with care, once after each time something was drawn.
// - What the phone does not have: fences, reading a buffer back later, smooth edges (multisampling), telling that a
//   shader is ready, pictures from a canvas. Each has a stand-in below.
// - Every call is only put in a row and done by another thread; nothing says when the card is behind. So each picture
//   begins by waiting until the one before is done, and now and then the card's own time is taken (`onPace`).
import { Directory, File as DiskFile, Paths } from "expo-file-system";
import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";

type GL = WebGL2RenderingContext;

/** How the last pictures went, in milliseconds. */
export interface Pace {
  /** How long we waited for the picture before to be done. */
  wait: number;
  /** All the card needed for one picture; only now and then, for asking costs a little. */
  cost?: number;
  /** What our own code needed for it. */
  own: number;
}
/** Pictures that are given as numbers: four bytes for each point, from the top left. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
}
export interface GlassCard {
  canvas: HTMLCanvasElement;
  /** The view's own size, in the points of the screen itself. */
  size: (w: number, h: number) => void;
  /** Take the card's own time once in so many pictures. */
  every: (n: number) => void;
  /** Make it larger the good way, or the cheap one. */
  fine: (on: boolean) => void;
  gone: () => boolean;
  end: () => void;
}

const DONE = 0x91b1; // COMPLETION_STATUS_KHR
/** The last of the places for pictures that every card has: the scenes never come so far. */
const MINE = 15;

const CORNERS = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4.0 - 1.0, 0.0, 1.0); }`;
/** The scene's picture over the screen. Read as plainly as the card does it, larger points would be soft: this keeps edges (Catmull-Rom in nine reads, no more than one step past the neighbours). */
const SHOW = `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform vec2 uSize;
uniform vec2 uTo;
uniform vec2 uHow;
out vec4 color;
void main() {
  vec2 at = gl_FragCoord.xy / uTo * uSize;
  if (uHow.x < 0.5) color = textureLod(uFrom, at / uSize, 0.0);
  else {
    vec2 mid = floor(at - 0.5) + 0.5, f = at - mid;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2, a = (mid - 1.0) / uSize, b = (mid + w2 / w12) / uSize, c = (mid + 2.0) / uSize;
    vec4 up = textureLod(uFrom, vec2(b.x, a.y), 0.0), left = textureLod(uFrom, vec2(a.x, b.y), 0.0), own = textureLod(uFrom, b, 0.0), right = textureLod(uFrom, vec2(c.x, b.y), 0.0), down = textureLod(uFrom, vec2(b.x, c.y), 0.0);
    vec4 sum = up * w12.x * w0.y + left * w0.x * w12.y + own * w12.x * w12.y + right * w3.x * w12.y + down * w12.x * w3.y;
    float whole = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
    color = sum / whole;
    vec4 low = min(own, min(min(up, down), min(left, right))), high = max(own, max(max(up, down), max(left, right)));
    color = clamp(color, low, high);
  }
  if (uHow.y > 0.5) color.a = 1.0;
}`;
/** Steps along an edge are smoothed (the card's own way, several points in one, is not there): the edge's direction is looked for, and the picture read along it. */
const SMOOTH = `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform vec2 uSize;
out vec4 color;
float bright(vec4 c) { return dot(c.rgb, vec3(0.3, 0.55, 0.15)) + c.a * 0.6; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), most = ivec2(uSize) - 1;
  vec4 own = texelFetch(uFrom, p, 0);
  float m = bright(own);
  float a = bright(texelFetch(uFrom, clamp(p + ivec2(-1, -1), ivec2(0), most), 0)), b = bright(texelFetch(uFrom, clamp(p + ivec2(1, -1), ivec2(0), most), 0));
  float c = bright(texelFetch(uFrom, clamp(p + ivec2(-1, 1), ivec2(0), most), 0)), d = bright(texelFetch(uFrom, clamp(p + ivec2(1, 1), ivec2(0), most), 0));
  float low = min(m, min(min(a, b), min(c, d))), high = max(m, max(max(a, b), max(c, d)));
  if (high - low < max(0.09, high * 0.22)) { color = own; return; }
  vec2 way = vec2((c + d) - (a + b), (a + c) - (b + d));
  float less = max((a + b + c + d) * 0.03125, 0.0078125);
  way = clamp(way / (min(abs(way.x), abs(way.y)) + less), -6.0, 6.0) / uSize;
  vec2 at = gl_FragCoord.xy / uSize;
  vec4 near = 0.5 * (textureLod(uFrom, at + way * -0.16667, 0.0) + textureLod(uFrom, at + way * 0.16667, 0.0));
  vec4 far = near * 0.5 + 0.25 * (textureLod(uFrom, at - way * 0.5, 0.0) + textureLod(uFrom, at + way * 0.5, 0.0));
  float l = bright(far);
  color = l < low || l > high ? near : far;
}`;
/** Is a picture of fine numbers read smoothly? Every card says so here, also those that cannot: seen once by trying. */
const BETWEEN = `#version 300 es
precision highp float;
uniform sampler2D uFrom;
out vec4 color;
void main() { color = vec4(textureLod(uFrom, vec2(0.5), 0.0).r, 0.0, 0.0, 1.0); }`;
let readsBetween: boolean | null = null;

const NUMBERS = ["1f", "2f", "3f", "4f", "1i", "2i", "3i", "4i", "1ui", "2ui", "3ui", "4ui", "1fv", "2fv", "3fv", "4fv", "1iv", "2iv", "3iv", "4iv", "1uiv", "2uiv", "3uiv", "4uiv", "Matrix2fv", "Matrix3fv", "Matrix4fv"];

/** What a scene gives as a picture, as numbers: a list of points, a canvas, or a picture of the phone's own drawing kit. */
function pixelsOf(from: unknown): Pixels | null {
  const it = from as Partial<Pixels> & {
    getContext?: (kind: "2d") => { getImageData?: (x: number, y: number, w: number, h: number) => Pixels } | null;
    readPixels?: (x: number, y: number, how: { width: number; height: number; colorType: number; alphaType: number }) => Uint8Array | Float32Array | null;
  };
  if (it.data && it.width && it.height) return it as Pixels;
  if (typeof it.readPixels === "function") {
    const [w, h] = [it.width, it.height].map((v) => Number(typeof v === "function" ? (v as () => number).call(it) : v));
    // Eight bits for each colour, and colours that are not made darker where they are seen through: as from a canvas.
    const data = it.readPixels(0, 0, { width: w, height: h, colorType: 4, alphaType: 3 });
    return data instanceof Uint8Array ? { width: w, height: h, data } : null;
  }
  const g = it.getContext?.("2d");
  return g?.getImageData && it.width && it.height ? g.getImageData(0, 0, it.width, it.height) : null;
}

export function glassOf(raw: ExpoWebGLRenderingContext, onPace: (p: Pace) => void, onGone: () => void): GlassCard | null {
  if (!(raw as unknown as { supportsWebGL2?: boolean }).supportsWebGL2) return null;
  const base = raw as unknown as GL;
  const gl = Object.create(raw) as GL;
  let gone = false, solid = false, good = true;
  /** The view, and the picture the scenes draw into. */
  let wide = raw.drawingBufferWidth, tall = raw.drawingBufferHeight, w = 300, h = 150, stale = true;
  const heard = new Map<string, Set<(e: { type: string; preventDefault: () => void }) => void>>();

  /* ── What the scenes have chosen, to put it back after our own drawing ── */
  let to: WebGLFramebuffer | null = null, from: WebGLFramebuffer | null = null;
  let program: WebGLProgram | null = null, corners: WebGLVertexArrayObject | null = null, unit: number = base.TEXTURE0;
  let view = [0, 0, 300, 150], mask = [true, true, true, true];
  const on = new Set<number>();

  /* ── Our own programs ── */
  const nothing = base.createVertexArray();
  const own = (text: string) => {
    const p = base.createProgram(), places = new Map<string, WebGLUniformLocation | null>();
    for (const [kind, code] of [[base.VERTEX_SHADER, CORNERS], [base.FRAGMENT_SHADER, text]] as const) {
      const part = base.createShader(kind)!;
      base.shaderSource(part, code);
      base.compileShader(part);
      base.attachShader(p, part);
    }
    base.linkProgram(p);
    const place = (name: string) => {
      if (!places.has(name)) places.set(name, base.getUniformLocation(p, name));
      return places.get(name)!;
    };
    return { p, place };
  };
  const show = own(SHOW);
  let smooth: ReturnType<typeof own> | null = null;
  /** Draws one of them over all of what is bound, reading this picture. */
  const lay = (how: ReturnType<typeof own>, texture: WebGLTexture, size: [number, number], then?: () => void) => {
    for (const what of on) base.disable(what);
    if (mask.includes(false)) base.colorMask(true, true, true, true);
    base.useProgram(how.p);
    base.bindVertexArray(nothing);
    base.activeTexture(base.TEXTURE0 + MINE);
    base.bindTexture(base.TEXTURE_2D, texture);
    base.uniform1i(how.place("uFrom"), MINE);
    base.uniform2f(how.place("uSize"), size[0], size[1]);
    then?.();
    base.drawArrays(base.TRIANGLES, 0, 3);
    for (const what of on) base.enable(what);
    if (mask.includes(false)) base.colorMask(mask[0], mask[1], mask[2], mask[3]);
    base.useProgram(program);
    base.bindVertexArray(corners);
    base.activeTexture(unit);
  };

  /* ── The picture the scenes draw into ── */
  const screen = { frame: base.createFramebuffer(), texture: base.createTexture(), depth: null as WebGLRenderbuffer | null };
  const fresh = (texture: WebGLTexture, width: number, height: number) => {
    base.activeTexture(base.TEXTURE0 + MINE);
    base.bindTexture(base.TEXTURE_2D, texture);
    base.texImage2D(base.TEXTURE_2D, 0, base.RGBA8, width, height, 0, base.RGBA, base.UNSIGNED_BYTE, null);
    for (const [what, how] of [[base.TEXTURE_MIN_FILTER, base.LINEAR], [base.TEXTURE_MAG_FILTER, base.LINEAR], [base.TEXTURE_WRAP_S, base.CLAMP_TO_EDGE], [base.TEXTURE_WRAP_T, base.CLAMP_TO_EDGE]] as const) base.texParameteri(base.TEXTURE_2D, what, how);
    base.activeTexture(unit);
  };
  const ready = () => {
    if (!stale) return;
    stale = false;
    fresh(screen.texture, w, h);
    base.bindFramebuffer(base.FRAMEBUFFER, screen.frame);
    base.framebufferTexture2D(base.FRAMEBUFFER, base.COLOR_ATTACHMENT0, base.TEXTURE_2D, screen.texture, 0);
    if (screen.depth) {
      base.bindRenderbuffer(base.RENDERBUFFER, screen.depth);
      base.renderbufferStorage(base.RENDERBUFFER, base.DEPTH_COMPONENT24, w, h);
      base.framebufferRenderbuffer(base.FRAMEBUFFER, base.DEPTH_ATTACHMENT, base.RENDERBUFFER, screen.depth);
    }
    base.bindFramebuffer(base.DRAW_FRAMEBUFFER, to ?? screen.frame);
    base.bindFramebuffer(base.READ_FRAMEBUFFER, from ?? screen.frame);
  };

  /* ── One picture after another ── */
  let begun = 0, asked = false, touched = false, waited = 0, count = 0, every = 24, taking = false;
  const lost = () => {
    if (gone) return;
    gone = true;
    for (const l of heard.get("webglcontextlost") ?? []) l({ type: "webglcontextlost", preventDefault: () => {} });
    onGone();
  };
  /** The first call of a picture: the card is done with the one before. It answers nothing at all once its view is gone. */
  const begin = () => {
    if (begun || gone) return;
    const at = performance.now();
    taking = ++count % every === 0;
    if (taking) base.finish();
    if ((raw as unknown as { flushEXP: () => unknown }).flushEXP() === undefined) return lost();
    begun = performance.now();
    waited = begun - at;
  };
  /** After the code that drew has run, all of it goes on the screen at once. */
  const over = () => {
    asked = false;
    if (gone) return;
    const own = begun ? performance.now() - begun : 0;
    if (touched) {
      base.bindFramebuffer(base.FRAMEBUFFER, null);
      base.viewport(0, 0, wide, tall);
      lay(show, screen.texture, [w, h], () => {
        base.uniform2f(show.place("uTo"), wide, tall);
        base.uniform2f(show.place("uHow"), good && w < wide * 0.96 ? 1 : 0, solid ? 1 : 0);
      });
      base.bindFramebuffer(base.DRAW_FRAMEBUFFER, to ?? screen.frame);
      base.bindFramebuffer(base.READ_FRAMEBUFFER, from ?? screen.frame);
      base.viewport(view[0], view[1], view[2], view[3]);
    }
    let cost: number | undefined;
    if (taking && touched) {
      base.finish();
      const at = performance.now();
      raw.flushEXP();
      cost = performance.now() - at;
    }
    raw.endFrameEXP();
    if (touched) onPace({ wait: waited, cost, own });
    touched = false;
    begun = 0;
  };
  /** Something was asked of the card: it is told at the end of this piece of code, also when nothing of it is to be seen. */
  const soon = () => {
    begin();
    if (asked) return;
    asked = true;
    queueMicrotask(over);
  };
  const drawn = () => {
    soon();
    if (to) return;
    ready();
    touched = true;
  };

  /* ── What is not there: reading back later, and smooth edges ── */
  const attached = new WeakMap<WebGLFramebuffer, [number, WebGLTexture | null, number]>();
  const soft = new WeakMap<WebGLRenderbuffer, WebGLTexture>(), softened = new WeakMap<WebGLFramebuffer, WebGLTexture>();
  const softSize = new WeakMap<WebGLTexture, [number, number]>();
  const packs = new WeakMap<WebGLBuffer, { what: [number, WebGLTexture | null, number]; at: [number, number, number, number]; format: number; type: number }>();
  let pack: WebGLBuffer | null = null, part: WebGLRenderbuffer | null = null, reader: WebGLFramebuffer | null = null;

  /* ── Is a shader ready? ── */
  let aside: boolean | null = null;
  const side = () => (aside ??= base.getExtension("KHR_parallel_shader_compile") !== null);
  const made = new WeakMap<WebGLProgram, boolean>();
  /** Where the card cannot say it, a tiny picture is asked for behind the shaders in the same row; when it comes they are made. */
  const unmade: WebGLProgram[] = [];
  let looking = false;
  const look = () => {
    if (looking || !unmade.length) return;
    const those = unmade.splice(0);
    looking = true;
    const done = (shot?: { localUri?: unknown; uri?: unknown }) => {
      looking = false;
      for (const p of those) made.set(p, true);
      const file = shot?.localUri ?? shot?.uri;
      try {
        if (typeof file === "string") new DiskFile(file).delete();
      } catch {}
      look();
    };
    // Never two at once, and the folder is there before: the package ends the whole app when it cannot make it itself.
    try {
      new Directory(Paths.cache, "GLView").create({ idempotent: true, intermediates: true });
    } catch {
      return done();
    }
    GLView.takeSnapshotAsync(raw, { rect: { x: 0, y: 0, width: 1, height: 1 }, format: "jpeg" }).then(done, () => done());
  };
  const after = (p: WebGLProgram) => {
    if (made.has(p)) return made.get(p)!;
    made.set(p, false);
    base.validateProgram(p);
    unmade.push(p);
    // All that are asked for in this piece of code go together.
    queueMicrotask(look);
    return false;
  };

  const between = () => {
    if (readsBetween !== null) return readsBetween;
    const texture = base.createTexture(), out = base.createTexture(), frame = base.createFramebuffer(), seen = new Uint8Array(4), it = own(BETWEEN);
    fresh(out, 1, 1);
    base.activeTexture(base.TEXTURE0 + MINE);
    base.bindTexture(base.TEXTURE_2D, texture);
    base.texImage2D(base.TEXTURE_2D, 0, base.R32F, 2, 1, 0, base.RED, base.FLOAT, new Float32Array([0, 1]));
    for (const what of [base.TEXTURE_MIN_FILTER, base.TEXTURE_MAG_FILTER]) base.texParameteri(base.TEXTURE_2D, what, base.LINEAR);
    base.bindFramebuffer(base.FRAMEBUFFER, frame);
    base.framebufferTexture2D(base.FRAMEBUFFER, base.COLOR_ATTACHMENT0, base.TEXTURE_2D, out, 0);
    base.viewport(0, 0, 1, 1);
    lay(it, texture, [2, 1]);
    base.readPixels(0, 0, 1, 1, base.RGBA, base.UNSIGNED_BYTE, seen);
    base.bindFramebuffer(base.DRAW_FRAMEBUFFER, to ?? screen.frame);
    base.bindFramebuffer(base.READ_FRAMEBUFFER, from ?? screen.frame);
    base.viewport(view[0], view[1], view[2], view[3]);
    base.deleteTexture(texture);
    base.deleteTexture(out);
    base.deleteFramebuffer(frame);
    base.deleteProgram(it.p);
    return (readsBetween = seen[0] > 90 && seen[0] < 165);
  };

  /* ── The same calls as in the browser ── */
  const calls: Partial<GL> = {
    getContextAttributes: () => ({ alpha: !solid, antialias: false, depth: !!screen.depth, stencil: false, premultipliedAlpha: true }),
    isContextLost: () => gone,
    getExtension: ((name: string) => {
      if (name === "WEBGL_lose_context") return { loseContext: () => void (gone = true), restoreContext: () => {} };
      if (gone) return null;
      if (name === "KHR_parallel_shader_compile") return { COMPLETION_STATUS_KHR: DONE };
      if (name === "OES_texture_float_linear") return between() ? {} : null;
      return base.getExtension(name);
    }) as GL["getExtension"],
    getProgramParameter: (p, what) => {
      if (what === DONE && !side()) return after(p);
      // A closed card answers nothing; the scenes ask again until it is ready.
      return gone ? false : base.getProgramParameter(p, what);
    },
    linkProgram(p) {
      base.linkProgram(p);
      soon();
    },
    // The shader is told it is done a moment later, as a fence would be: long enough for what was asked before it.
    fenceSync: () => ({ at: performance.now() }) as unknown as WebGLSync,
    getSyncParameter: ((s: { at: number }, what: number) => (what === base.SYNC_STATUS ? (performance.now() - s.at > 70 ? base.SIGNALED : base.UNSIGNALED) : 0)) as unknown as GL["getSyncParameter"],
    clientWaitSync: () => base.ALREADY_SIGNALED,
    waitSync: () => {},
    deleteSync: () => {},
    isSync: () => true,
    flush: () => soon(),
    getError: () => (gone ? base.CONTEXT_LOST_WEBGL : base.getError()),

    bindFramebuffer(target, f) {
      soon();
      if (target !== base.READ_FRAMEBUFFER) to = f;
      if (target !== base.DRAW_FRAMEBUFFER) from = f;
      if (!f) ready();
      base.bindFramebuffer(target, f ?? screen.frame);
    },
    deleteFramebuffer(f) {
      if (!f) return;
      if (to === f) to = null;
      if (from === f) from = null;
      base.deleteFramebuffer(f);
    },
    framebufferTexture2D(target, place, kind, texture, level) {
      const f = target === base.READ_FRAMEBUFFER ? from : to;
      if (f && place === base.COLOR_ATTACHMENT0) attached.set(f, [kind, texture, level]);
      base.framebufferTexture2D(target, place, kind, texture, level);
    },
    useProgram(p) {
      begin();
      base.useProgram((program = p));
    },
    bindVertexArray: (v) => base.bindVertexArray((corners = v)),
    activeTexture: (u) => base.activeTexture((unit = u)),
    viewport: (x, y, a, b) => base.viewport(...(view = [x, y, a, b] as [number, number, number, number]) as [number, number, number, number]),
    colorMask: (r, g, b, a) => base.colorMask(...(mask = [r, g, b, a]) as [boolean, boolean, boolean, boolean]),
    enable(what) {
      on.add(what);
      base.enable(what);
    },
    disable(what) {
      on.delete(what);
      base.disable(what);
    },
    drawArrays(kind, first, n) {
      drawn();
      base.drawArrays(kind, first, n);
    },
    drawArraysInstanced(kind, first, n, times) {
      drawn();
      base.drawArraysInstanced(kind, first, n, times);
    },
    drawElements(kind, n, type, at) {
      drawn();
      base.drawElements(kind, n, type, at);
    },
    drawElementsInstanced(kind, n, type, at, times) {
      drawn();
      base.drawElementsInstanced(kind, n, type, at, times);
    },
    clear(what) {
      drawn();
      base.clear(what);
    },

    renderbufferStorageMultisample(target, _, format, a, b) {
      if (!part || (format !== base.RGBA8 && format !== base.RGB8)) return base.renderbufferStorage(target, format, a, b);
      const texture = soft.get(part) ?? base.createTexture();
      soft.set(part, texture);
      softSize.set(texture, [a, b]);
      fresh(texture, a, b);
    },
    bindRenderbuffer: (target, r) => base.bindRenderbuffer(target, (part = r)),
    framebufferRenderbuffer(target, place, kind, r) {
      const texture = r && soft.get(r), f = target === base.READ_FRAMEBUFFER ? from : to;
      if (!texture) return base.framebufferRenderbuffer(target, place, kind, r);
      if (f) softened.set(f, texture);
      base.framebufferTexture2D(target, place, base.TEXTURE_2D, texture, 0);
    },
    deleteRenderbuffer(r) {
      const texture = r && soft.get(r);
      if (texture) base.deleteTexture(texture);
      base.deleteRenderbuffer(r);
    },
    blitFramebuffer(...how) {
      const texture = from && softened.get(from);
      drawn();
      if (!texture || how[8] !== base.COLOR_BUFFER_BIT) return base.blitFramebuffer(...how);
      base.viewport(how[4], how[5], how[6] - how[4], how[7] - how[5]);
      lay((smooth ??= own(SMOOTH)), texture, softSize.get(texture)!);
      base.viewport(view[0], view[1], view[2], view[3]);
    },

    bindBuffer(target, b) {
      if (target === base.PIXEL_PACK_BUFFER) return void (pack = b);
      base.bindBuffer(target, b);
    },
    bufferData: ((target: number, ...more: [never, never]) => {
      if (target !== base.PIXEL_PACK_BUFFER) base.bufferData(target, ...more);
    }) as GL["bufferData"],
    // Reading into a buffer: only remembered, and read from the same picture when the buffer is asked for.
    readPixels: ((x: number, y: number, a: number, b: number, format: number, type: number, into: ArrayBufferView | number) => {
      if (typeof into !== "number") return base.readPixels(x, y, a, b, format, type, into);
      const what = from && attached.get(from);
      if (pack && what) packs.set(pack, { what: [...what], at: [x, y, a, b], format, type });
    }) as GL["readPixels"],
    getBufferSubData(_, __, into) {
      const job = pack && packs.get(pack);
      if (!job) return;
      reader ??= base.createFramebuffer();
      base.bindFramebuffer(base.FRAMEBUFFER, reader);
      base.framebufferTexture2D(base.FRAMEBUFFER, base.COLOR_ATTACHMENT0, ...job.what);
      base.readPixels(...job.at, job.format, job.type, into as ArrayBufferView<ArrayBuffer>);
      base.framebufferTexture2D(base.FRAMEBUFFER, base.COLOR_ATTACHMENT0, base.TEXTURE_2D, null, 0);
      base.bindFramebuffer(base.DRAW_FRAMEBUFFER, to ?? screen.frame);
      base.bindFramebuffer(base.READ_FRAMEBUFFER, from ?? screen.frame);
    },

    // The phone knows two of these; the others are how it does it anyway.
    pixelStorei(what, v) {
      if (what === base.UNPACK_ALIGNMENT || what === base.UNPACK_FLIP_Y_WEBGL) base.pixelStorei(what, v);
    },
    texImage2D: ((...how: unknown[]) => {
      const put = base.texImage2D.bind(base) as unknown as (...all: unknown[]) => void;
      if (how.length !== 6) return put(...how);
      const [target, level, inside, format, type, it] = how, p = pixelsOf(it);
      if (p) put(target, level, inside, p.width, p.height, 0, format, type, p.data);
      else put(...how);
    }) as GL["texImage2D"],
  };
  Object.assign(gl, calls);
  // A number the shader does not have has no place; the phone would write it to place 0, over another one.
  for (const name of NUMBERS) {
    const all = base as unknown as Record<string, (...how: unknown[]) => void>, key = `uniform${name}`, wide_ = name.startsWith("Matrix");
    if (typeof all[key] !== "function") continue;
    (gl as unknown as Record<string, unknown>)[key] = wide_
      ? (at: unknown, flip: boolean, v: unknown) => void (at && all[key](at, flip, v))
      : (at: unknown, a: unknown, b: unknown, c: unknown, d: unknown) => void (at && all[key](at, a, b, c, d));
  }
  Object.defineProperties(gl, { drawingBufferWidth: { get: () => w }, drawingBufferHeight: { get: () => h }, canvas: { get: () => canvas } });

  let given: GL | null = null;
  const canvas = {
    get width() {
      return w;
    },
    set width(v: number) {
      v = Math.max(1, Math.round(v));
      stale ||= v !== w;
      w = v;
    },
    get height() {
      return h;
    },
    set height(v: number) {
      v = Math.max(1, Math.round(v));
      stale ||= v !== h;
      h = v;
    },
    style: {},
    getContext(kind: string, how: WebGLContextAttributes = {}) {
      if (kind !== "webgl2" || gone) return null;
      if (given) return given;
      solid = how.alpha === false;
      if (how.depth !== false) screen.depth = base.createRenderbuffer();
      stale = true;
      ready();
      return (given = gl);
    },
    addEventListener(type: string, l: never) {
      if (!heard.has(type)) heard.set(type, new Set());
      heard.get(type)!.add(l);
    },
    removeEventListener: (type: string, l: never) => void heard.get(type)?.delete(l),
  } as unknown as HTMLCanvasElement;

  return {
    canvas,
    size: (a, b) => void ([wide, tall] = [a, b]),
    every: (n) => void (every = Math.max(2, n)),
    fine: (v) => void (good = v),
    gone: () => gone,
    end: () => void (gone = true),
  };
}
