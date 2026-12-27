// Down on a planet: its ground, its sky, and the clouds one falls through to get there. The ground is worked out once by
// the graphics card (how high it is, how the light falls on it) and then drawn as a net round the camera, so a picture of
// the screen costs little. lands.ts says what each planet is like, land-shaders.ts draws it.
import { drop, OVER_ALL, picture, program, type GL, type Picture, type Program, type Target } from "./card";
import { back, by, join, flip, long, part, plus, type M3, type V3 } from "./flight";
import { light, KINDS, type KindKey } from "./kinds";
import { CRAG, FALL, GRAIN, GROUND_AT, GROUND_IN, HEAVEN, LAY, reliefOf, RUSH, SHADE, WAVES } from "./land-shaders";
import { airAt, airOf, FORMS, frameOf, LANDS, type Down, type Land, type Spot } from "./lands";
import { WISPS } from "./globe-shaders";
import { rings } from "./planets";

/** The picture that is drawn: its size in points, half of what the camera sees as slopes, and the seconds that have gone by. */
export interface Glass {
  w: number;
  h: number;
  wide: readonly [number, number];
  time: number;
}
export interface Lands {
  /** Asks for the ground of a planet. */
  want: (kind: KindKey) => void;
  /** Makes a little more of what was asked for; true while something is left. */
  work: () => boolean;
  has: (kind: KindKey) => boolean;
  /** Its sky: the air and the rings behind the planets, and then the clouds and the haze `before` them. */
  sky: (at: Down, glass: Glass, before?: boolean) => void;
  /** Its ground. `turned`: how the camera was turned a moment ago, while it is quick. */
  ground: (at: Down, glass: Glass, turned: M3 | null) => void;
  /** The corners, and the side where the words are, a little darker. */
  shade: (at: Down, glass: Glass) => void;
  /** The clouds on the way down: how thick (0 to 1), and how far one has fallen through them. */
  rush: (kind: KindKey, thick: number, fallen: number, hot: number, glass: Glass) => void;
  /** The air before something in its sky, that is there as the camera sees it: its light, and how much it hides. */
  air: (at: Down, place: V3) => [number, number, number, number];
  /** How much of the sun is seen over its mountains. */
  sunny: (at: Down) => number;
  /** The computer is slow: with fewer points. */
  coarser: () => void;
  free: () => void;
}

/** So wide is the piece of ground that is worked out, in metres; it goes on for ever. */
export const SIZE = 9000;
/** The net: across, and outwards; to there, in metres. */
const NET = [300, 380] as const, FAR = 52000;
/** How small the planet is: the ground bends away from us. */
const ROUND = 420_000;
const STRIPS = 10, KEPT = 3, LOW = 128;

interface Made {
  high: Picture;
  fall: Picture;
  /** How high it is, coarsely, for the camera. */
  coarse?: Float32Array;
  used: number;
}
/** A place that was looked for, and how high the camera is there. */
interface Found {
  at: number[];
  high: number;
}

export function makeLands(gl: GL, broken: (why: string) => void, fine = true): Lands {
  const reliefs = new Map<number, Program>();
  const fall = program(gl, OVER_ALL, FALL, broken), grain = program(gl, OVER_ALL, GRAIN, broken);
  const heaven = program(gl, OVER_ALL, HEAVEN, broken), net = program(gl, GROUND_AT, GROUND_IN, broken), veil = program(gl, OVER_ALL, RUSH, broken), lay = program(gl, OVER_ALL, LAY, broken), cut = program(gl, OVER_ALL, WISPS, broken), dim = program(gl, OVER_ALL, SHADE, broken), breaks = program(gl, OVER_ALL, CRAG, broken), blow = program(gl, OVER_ALL, WAVES, broken);
  // Heights need fine numbers, or the ground looks like stairs.
  const exact = !!gl.getExtension("EXT_color_buffer_float"), smooth = !!gl.getExtension("OES_texture_float_linear");
  const inside = exact && smooth ? gl.R32F : exact || gl.getExtension("EXT_color_buffer_half_float") ? gl.R16F : 0;
  const side = fine ? 2048 : 1024;
  const frame = gl.createFramebuffer();
  const lands = new Map<KindKey, Made>(), jobs: { kind: KindKey; step: number; made: Made; read?: { from: WebGLBuffer; done: WebGLSync } }[] = [];
  let stones: Picture | null = null, rock: Picture | null = null, waves: Picture | null = null, wisps: Picture | null = null, bow: Picture | null = null;
  let stage: (Target & { many: WebGLFramebuffer; parts: WebGLRenderbuffer[] }) | null = null;
  /** So much of the points of the screen the ground is drawn with. */
  let share = 1;

  const all = [fall, grain, heaven, net, veil, lay, cut, dim, breaks, blow];
  const sheet = (n: number, format: number): Picture => {
    const p = picture(gl, gl.TEXTURE_2D, { wrap: gl.REPEAT, mips: true });
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(n)) + 1, format, n, n);
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
    if (sharp && format !== inside) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return p;
  };
  /** One strip of a picture is drawn. */
  const paint = (p: Picture, n: number, ready: () => void, strip = 0, strips = 1) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, p.texture, 0);
    gl.viewport(0, 0, n, n);
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, strip * Math.ceil(n / strips), n, Math.ceil(n / strips));
    ready();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (strip < strips - 1) return;
    gl.bindTexture(gl.TEXTURE_2D, p.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
  };
  const sizeOf = (land: Land) => [SIZE, land.high, land.sea ?? 0, 0];
  const airs = new Map<KindKey, ReturnType<typeof airOf> & { frame: number[]; back: number[] }>();
  const airFor = (kind: KindKey) => {
    let own = airs.get(kind);
    if (!own) {
      const f = frameOf(LANDS[kind]);
      airs.set(kind, (own = { ...airOf(LANDS[kind], f), frame: f, back: flip(f) }));
    }
    return own;
  };
  const air = (kind: KindKey) => {
    const { sun, hole, zenith, low, shine } = airFor(kind), { thick, thin, haze } = LANDS[kind];
    return { uSun: sun, uHole: hole, uZenith: zenith, uLow: low, uShine: shine, uAir: [thick, thin, haze, 0] };
  };
  /** How the camera is turned over this ground, from how it is turned in space. */
  const over = (kind: KindKey, turn: M3) => join(airFor(kind).back, turn);

  /* ── Where one stands ── */

  /** The height of the ground here, as the highest of what is near, in metres. */
  const heightAt = (made: Made, land: Land, x: number, z: number) => {
    if (!made.coarse) return land.high * 0.4;
    let top = 0;
    const [i, k] = [x, z].map((v) => Math.floor((v / SIZE - Math.floor(v / SIZE)) * LOW));
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) top = Math.max(top, made.coarse[((k + b + LOW) % LOW) * LOW + ((i + a + LOW) % LOW)]);
    return Math.max(top, land.sea ?? 0) * land.high;
  };
  const found = new Map<string, Found>();
  /** A good place near this one: nothing stands close before us, and far away there are mountains to look at. */
  const find = (made: Made, land: Land, kind: KindKey, { x, z, yaw }: Spot): Found => {
    const key = [kind, x.toFixed(0), z.toFixed(0), yaw.toFixed(2)].join(" ");
    let best = found.get(key);
    if (best) return best;
    let most = -Infinity;
    for (let i = 0; i < 61; i++) {
      const r = 105 * Math.sqrt(i) * (i ? 1 : 0), a = i * 2.399963, at = [x + Math.cos(a) * r, z + Math.sin(a) * r], own = heightAt(made, land, at[0], at[1]), eye = own + land.eye;
      let near = -1, far = 0, wet = 0;
      for (let k = -2; k <= 2; k++) {
        const w = yaw + k * 0.27;
        let top = -1;
        for (let d = 130; d < 12000; d *= 1.32) {
          const h = heightAt(made, land, at[0] - Math.sin(w) * d, at[1] - Math.cos(w) * d), up = (h - eye) / d - d / (2 * ROUND);
          if (d < 1100) near = Math.max(near, up);
          else top = Math.max(top, up);
          if (d < 2600 && land.sea && h <= land.sea * land.high + 1) wet++;
        }
        far += Math.max(0, top) / 5;
      }
      const good = -30 * Math.max(0, near + 0.035) - 9 * Math.abs(far - 0.085) + Math.min(0.5, wet * 0.02) - r * 0.0002 - (own / land.high) * 0.25;
      if (good > most) [most, best] = [good, { at, high: eye }];
    }
    if (found.size > 200) found.clear();
    found.set(key, best!);
    return best!;
  };
  /** How much higher the way between two places has to go, so that it stays over the mountains. */
  const humps = new Map<string, number>();
  const between = (a: Found, b: Found, from: Spot, to: Spot, u: number) => {
    const far = long(plus(b.at, a.at, -1)) * 0.9, [p, q] = [from, to].map((s) => [-Math.sin(s.yaw) * far, -Math.cos(s.yaw) * far]), v = u * u, w = v * u;
    return [0, 1].map((i) => (2 * w - 3 * v + 1) * a.at[i] + (w - 2 * v + u) * p[i] + (3 * v - 2 * w) * b.at[i] + (w - v) * q[i]);
  };
  const eyeOf = (at: Down): V3 => {
    const land: Land = LANDS[at.kind], made = lands.get(at.kind)!, { kind, from, to } = at, a = find(made, land, kind, from), [sx, sy, sz] = at.sway;
    let [x, z] = a.at, high = a.high;
    if (at.part > 0) {
      const b = find(made, land, kind, to), u = at.part, key = [kind, ...a.at, ...b.at].join(" ");
      let hump = humps.get(key);
      if (hump === undefined) {
        hump = 25;
        for (let v = 0.06; v < 0.95; v += 0.04) {
          const p = between(a, b, from, to, v);
          hump = Math.max(hump, (heightAt(made, land, p[0], p[1]) + land.eye * 0.7 - a.high - (b.high - a.high) * part(v, 0, 1)) / (4 * v * (1 - v)));
        }
        if (humps.size > 200) humps.clear();
        humps.set(key, hump);
      }
      [x, z] = between(a, b, from, to, u);
      high = a.high + (b.high - a.high) * part(u, 0, 1) + hump * 4 * u * (1 - u);
    }
    const right = over(kind, at.turn);
    return [x + right[0] * sx + right[6] * sz, high + at.lift + sy, z + right[2] * sx + right[8] * sz];
  };

  /* ── Drawing ── */

  const whole = (w: number, h: number) => {
    if (stage?.w === w && stage.h === h) return stage;
    if (stage) {
      drop(gl, stage);
      gl.deleteFramebuffer(stage.many);
      for (const p of stage.parts) gl.deleteRenderbuffer(p);
    }
    const p = picture(gl, gl.TEXTURE_2D), one = gl.createFramebuffer(), many = gl.createFramebuffer(), points = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, one);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, p.texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, many);
    const parts = ([[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const).map(([format, place]) => {
      const part = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, part);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, points, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, part);
      return part;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return (stage = { ...p, frame: one, w, h, many, parts });
  };
  /** Over what is on the screen already. */
  const cover = ({ w, h }: Glass) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const has = (kind: KindKey) => lands.has(kind) && !!stones && !!rock && !!waves && !!wisps && all.every((p) => p.ready());

  return {
    has,
    want(kind) {
      if (!inside || lands.has(kind) || jobs.some((j) => j.kind === kind)) return;
      const form = FORMS[LANDS[kind].form];
      if (!reliefs.has(form)) reliefs.set(form, program(gl, OVER_ALL, reliefOf(form), broken));
      jobs.push({ kind, step: 0, made: { high: sheet(side, inside), fall: sheet(side, gl.RGBA8), used: performance.now() } });
    },
    work() {
      const job = jobs[0];
      if (!inside || !job) return false;
      const land: Land = LANDS[job.kind], { made, step } = job, relief = reliefs.get(FORMS[land.form])!;
      if (!all.every((p) => p.ready()) || !relief.ready()) return true;
      if (!wisps) {
        paint((wisps = sheet(512, gl.RGBA8)), 512, () => cut.use({ uSide: 512 }));
        bow = rings(gl);
      } else if (!stones) paint((stones = sheet(1024, gl.RGBA8)), 1024, () => grain.use({ uSide: 1024, uSeed: 1 }));
      else if (!rock) paint((rock = sheet(1024, gl.RGBA8)), 1024, () => breaks.use({ uSide: 1024, uSeed: 2 }));
      else if (!waves) paint((waves = sheet(512, gl.RGBA8)), 512, () => blow.use({ uSide: 512 }));
      else if (step < STRIPS) paint(made.high, side, () => relief.use({ uSide: side, uSeed: land.seed }), job.step++, STRIPS);
      else if (step < STRIPS * 2) paint(made.fall, side, () => fall.use({ uHigh: made.high, uSize: sizeOf(land), uSun: airFor(job.kind).sun, uSide: side, uSoft: land.form === "clouds" ? 0.6 : 0.075 }), job.step++ - STRIPS, STRIPS);
      else if (!job.read) {
        // The coarse heights for the camera: a small picture of it is read back, once the card has it.
        const from = gl.createBuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made.high.texture, Math.log2(side / LOW));
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, from);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, LOW * LOW * 16, gl.STREAM_READ);
        gl.readPixels(0, 0, LOW, LOW, gl.RGBA, gl.FLOAT, 0);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        job.read = { from, done: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)! };
        gl.flush();
      } else if (gl.getSyncParameter(job.read.done, gl.SYNC_STATUS) === gl.SIGNALED) {
        const { from, done } = job.read, data = new Float32Array(LOW * LOW * 4);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, from);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.deleteBuffer(from);
        gl.deleteSync(done);
        made.coarse = Float32Array.from({ length: LOW * LOW }, (_, i) => data[i * 4]);
        lands.set(job.kind, made);
        jobs.shift();
        const [[old, was]] = [...lands].sort((a, b) => a[1].used - b[1].used);
        if (lands.size > KEPT) {
          lands.delete(old);
          for (const p of [was.high, was.fall]) gl.deleteTexture(p.texture);
        }
        return jobs.length > 0;
      }
      return true;
    },
    sky(at, glass, before = false) {
      const land: Land = LANDS[at.kind], eye = eyeOf(at), lean = Math.hypot(0.34, 0.86, 0.38);
      heaven.use({ ...air(at.kind), uLook: over(at.kind, at.turn), uWide: glass.wide, uPart: [glass.w, glass.h], uOwn: [at.show, land.veil, glass.time, land.seed * 0.173], uEye: eye, uBow: land.rings ? [0.34 / lean, 0.38 / lean, 0.86 / lean, 1] : [0, 1, 0, 0], uWisps: wisps!, uBand: bow!, uBefore: before ? 1 : 0 });
      cover(glass);
    },
    ground(at, glass, turned) {
      const { kind, turn, show } = at, land: Land = LANDS[kind], made = lands.get(kind)!, { time, wide } = glass, [w, h] = [glass.w, glass.h].map((v) => Math.round(v * share));
      made.used = performance.now();
      const eye = eyeOf(at), over_ = eye[1] - heightAt(made, land, eye[0], eye[2]), look = over(kind, turn), to = whole(w, h);
      // Looking down or up one sees more of it round one.
      const steep = Math.min(1, Math.max(0, (Math.abs(look[7]) - 0.3) / 0.5)), half = Math.min(Math.PI, Math.atan(wide[0]) * 1.12 + 0.12 + steep * 2.4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.many);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.BLEND);
      net.use({
        ...air(kind), uHigh: made.high, uFall: made.fall, uGrain: stones!, uCrag: rock!, uWaves: waves!, uWisps: wisps!, uNet: [...NET, Math.max(2.5, over_ * 0.3), FAR], uFan: [Math.atan2(look[6], look[8]), half, SIZE / side, ROUND], uEye: eye, uLook: look, uSize: sizeOf(land), uWide: wide,
        uWave: land.form === "sea" ? [-0.5, 5600 + 260 * Math.sin(time * 0.05), time, 900] : [0, 0, time, 0], uSkin: [land.snow ?? 0, land.layers ?? 0, land.form === "lava" ? 1 : 0, 0], uMist: [land.mist, land.misty, ((land.sea ?? 0.12) * land.high) / land.misty, land.sees],
        "uGround[0]": KINDS[kind].ground.flatMap(light), uForm: FORMS[land.form],
      });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (NET[0] + 1) * 2, NET[1]);
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, to.many);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.frame);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      lay.use({ uPicture: to, uPart: [glass.w, glass.h], uWide: wide, uShow: show, uFast: turned ? 1 : 0, uTurned: turned ?? [1, 0, 0, 0, 1, 0, 0, 0, 1] });
      cover(glass);
    },
    shade(at, glass) {
      dim.use({ uPart: [glass.w, glass.h], uOwn: [at.show, at.words, at.words ? 0.34 : 0.52, 0] });
      cover(glass);
    },
    rush(kind, thick, fallen, hot, glass) {
      if (!wisps || !veil.ready()) return;
      const { low, zenith, shine } = airFor(kind), bare = LANDS[kind].thick ? 1 : 0.15;
      veil.use({ uWisps: wisps, uPart: [glass.w, glass.h], uOwn: [thick, fallen, 0, LANDS[kind].seed * 0.21], uLight: low.map((v, i) => (v * 0.75 + zenith[i] * 0.25 + shine[i] * 0.012) * bare), uHot: [hot * 0.9, hot * 0.36, hot * 0.1] });
      cover(glass);
    },
    air: ({ kind, turn }, place) => airAt(LANDS[kind], airFor(kind), back(airFor(kind).frame, by(turn, place))),
    sunny(at) {
      const land: Land = LANDS[at.kind], made = lands.get(at.kind)!, eye = eyeOf(at), { sun } = airFor(at.kind), out = Math.hypot(sun[0], sun[2]);
      let top = -1;
      for (let d = 200; d < 14000; d *= 1.25) top = Math.max(top, (heightAt(made, land, eye[0] + (sun[0] / out) * d, eye[2] + (sun[2] / out) * d) * 0.96 - eye[1]) / d);
      return part(sun[1] / out - top, -0.03, 0.02);
    },
    coarser: () => (share = Math.max(0.5, share * 0.8)),
    free() {
      for (const m of [...lands.values(), ...jobs.map((j) => j.made)]) for (const p of [m.high, m.fall]) gl.deleteTexture(p.texture);
      for (const p of [stones, rock, waves, wisps, bow]) gl.deleteTexture(p?.texture ?? null);
      if (!stage) return;
      drop(gl, stage);
      gl.deleteFramebuffer(stage.many);
      for (const p of stage.parts) gl.deleteRenderbuffer(p);
    },
  };
}
