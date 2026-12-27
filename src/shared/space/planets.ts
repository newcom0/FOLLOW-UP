// The planets of the galaxy: real globes with a relief of their own, one sun, shadows, clouds, air and rings; and the mist
// between them. The surface of each is worked out once by the graphics card (cubes of pictures round it); after that a
// planet costs next to nothing.
import { drop, OVER_ALL, picture, program, target, type GL, type Picture, type Program, type Target } from "./card";
import type { M3, V3 } from "./flight";
import { join } from "./flight";
import { KINDS, light, type Kind, type KindKey } from "./kinds";
import { DETAIL, GLARE, GLOBE, GLOBE_AT, MIST, SMEAR, WISPS } from "./globe-shaders";
import { COVER, FACING, GROUND, HEIGHT } from "./planet-shaders";

/** A planet on the screen. Lengths in CSS pixels, angles in turns of the circle's own measure (radians). */
export interface Globe {
  kind: KindKey;
  x: number;
  y: number;
  r: number;
  /** How far it has turned round itself, and how its axis leans: towards us, and to the side. */
  spin: number;
  pitch: number;
  roll: number;
  /** Rings from here to there, in its own radius. */
  rings?: readonly [number, number];
  /** 0 to 1: how much of it is seen; how bright; how grey (finished). */
  alpha?: number;
  bright?: number;
  grey?: number;
  /** How far away it is, in its own radius: from near by one sees less of it. */
  far?: number;
  /** Where the sun is, seen from its middle (right, up, towards us); and a second light behind it, warm, and how strong. */
  sun?: V3;
  fire?: V3;
  /** How it is turned to us, before its own spin and lean. */
  from?: M3;
  /** What stands between it and the sun: its place and its size, both in this planet's radius. */
  shades?: readonly V3[];
  /** How far its clouds have drifted. */
  drift?: number;
  /** The mist before it: its colour, and how much. */
  mist?: V3;
}
/** A piece of mist: where it is on the screen, half of its width in pixels, its colour as light, and how thick. */
export interface Puff {
  x: number;
  y: number;
  r: number;
  light: V3;
  thick: number;
  seed: number;
}
export interface Lens {
  w: number;
  h: number;
  /** Points for each pixel. */
  dots: number;
  /** The sun on the screen, and how much of it is seen. */
  sun?: { x: number; y: number; power: number } | null;
  /** How the camera moved: where a place is now it was before by this turn and step; for things so far away. What is straight ahead, and its reach. */
  smear?: { back: M3; step: V3; deep: number; x: number; y: number; f: number } | null;
}
export interface Planets {
  /** Asks for the surface of a world, `side` points for each side of its cube. */
  want: (kind: KindKey, side: number) => void;
  /** Makes a little more of what was asked for; true while something is left. */
  work: () => boolean;
  has: (kind: KindKey) => boolean;
  /** Draws them in this order, over what is there. */
  draw: (all: readonly (Globe | Puff)[], lens: Lens, time?: number) => void;
  free: () => void;
}

/** Where the light of the galaxy comes from, for every planet: over our left shoulder. */
export const SUN = ((v) => v.map((x) => x / Math.hypot(...v)))([-0.52, 0.62, 0.58]);
/** What the violet clouds give back to the dark side of a planet. */
const GLOW = [...light("#6f62b8"), 0.075];
const NO_SHADE = [0, 0, 0, 0, 0, 0, 0, 0];
/** A small one that is there at once, and one between it and the finest, a moment later. */
const QUICK = 64, MIDDLE = 512;

interface World {
  ground: Picture;
  facing: Picture;
  /** Its clouds, when it has any. */
  sky?: Picture;
  side: number;
  /** When it was last seen. */
  used: number;
}
/** From this size on a side is made in strips, so that no picture of the screen waits for it; and so many worlds may stay that fine. */
const LARGE = 768, KEPT = 4, stripsOf = (side: number) => (side < LARGE ? 1 : Math.ceil((side / 1024) ** 2 * 5));
const partsOf = (w: World) => [w.ground, w.facing, ...(w.sky ? [w.sky] : [])];

/** How far from the middle a ring is still seen, in the radius of the planet on the screen: its near side is nearer to us. */
const ringed = (far: number, out: number) => (far > out * 1.03 ? Math.min(40, ((out * Math.sqrt(far * far - 1)) / Math.sqrt(far * far - out * out)) * 1.12) : 40);
/** The rings: broad bands of ice and dust, hundreds of fine lines in them, and dark gaps. From the inner edge to the outer. */
export function rings(gl: GL): Picture {
  const n = 2048, data = new Uint8Array(n * 4);
  const put = (from: number, to: number, hex: string, alpha: number, soft = 0.004) => {
    const [r, g, b] = light(hex);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const edge = Math.min(1, Math.max(0, (u - from) / soft)) * Math.min(1, Math.max(0, (to - u) / soft));
      if (edge <= 0) continue;
      const grain = 0.72 + 0.17 * Math.sin(i * 0.61 + Math.sin(i * 0.037) * 9) * Math.sin(i * 0.173) + 0.14 * Math.sin(i * 0.083 + Math.sin(i * 0.019) * 4);
      const a = alpha * edge * grain, was = data[i * 4 + 3] / 255;
      const mix = (k: number, v: number) => (data[i * 4 + k] = 255 * ((data[i * 4 + k] / 255) * (1 - a) + v * a));
      mix(0, r);
      mix(1, g);
      mix(2, b);
      data[i * 4 + 3] = 255 * (was + a * (1 - was));
    }
  };
  put(0, 0.16, "#5b5360", 0.24, 0.06);
  put(0.16, 0.3, "#8f7f78", 0.6, 0.03);
  put(0.29, 0.56, "#d8c6ac", 0.94, 0.016);
  put(0.35, 0.41, "#b9a690", 0.55, 0.012);
  put(0.47, 0.5, "#f1e6d2", 0.6, 0.01);
  put(0.6, 0.605, "#8f8a92", 0.35, 0.002);
  put(0.63, 0.86, "#b3a597", 0.72, 0.012);
  put(0.7, 0.735, "#d6cabb", 0.55, 0.01);
  put(0.9, 0.915, "#cfd6e2", 0.5, 0.003);
  put(0.975, 0.982, "#cfd6e2", 0.4, 0.002);
  // The fine gaps.
  for (const at of [0.335, 0.428, 0.522, 0.668, 0.752, 0.808, 0.822]) for (let i = Math.floor(at * n); i < (at + 0.0035) * n; i++) data[i * 4 + 3] *= 0.22;
  // The colour was laid on black: given back its own strength.
  for (let i = 0; i < n; i++) if (data[i * 4 + 3]) for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.min(255, (data[i * 4 + k] / data[i * 4 + 3]) * 255);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  return { texture, kind: gl.TEXTURE_2D };
}

/** How the screen's directions lie on the planet: it leans, and turns round its own axis. */
function turned(spin: number, pitch: number, roll: number) {
  const [cs, ss, cp, sp, cr, sr] = [Math.cos(spin), Math.sin(spin), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  // First back to the side, then back from us, then round: its rows; the card takes it column by column.
  const lean = [[cr, sr, 0], [-sr * cp, cr * cp, sp], [sr * sp, -cr * sp, cp]];
  const rows = [lean[0].map((v, i) => cs * v + ss * lean[2][i]), lean[1], lean[2].map((v, i) => cs * v - ss * lean[0][i])];
  return [0, 1, 2].flatMap((c) => rows.map((r) => r[c]));
}

export function makePlanets(gl: GL, broken: (why: string) => void): Planets {
  /** The steps in which a world is made, six sides each. */
  const made = [HEIGHT, GROUND, FACING, COVER].map((step) => program(gl, OVER_ALL, step, broken));
  const show = program(gl, GLOBE_AT, GLOBE, broken), haze = program(gl, GLOBE_AT, MIST, broken), glare = program(gl, GLOBE_AT, GLARE, broken);
  const near = program(gl, OVER_ALL, DETAIL, broken), cut = program(gl, OVER_ALL, WISPS, broken), smear = program(gl, OVER_ALL, SMEAR, broken);
  const band = rings(gl);
  let wisps: Picture | null = null, slopes: Picture | null = null, spots: Picture | null = null, film: Target | null = null;
  const worlds = new Map<KindKey, World>();
  const jobs: { kind: KindKey; side: number; step: number; strip?: number; high?: Picture; world?: World }[] = [];
  const frame = gl.createFramebuffer();
  // Heights need fine numbers: from steps in them the ground would look like stairs.
  const fine = !!gl.getExtension("EXT_color_buffer_float"), smooth = !!gl.getExtension("OES_texture_float_linear") || !fine;

  /** What is seen at a flat angle, near the edge of a globe, stays sharp. */
  const flat = gl.getExtension("EXT_texture_filter_anisotropic");
  const sharp = (kind: number) => flat && gl.texParameterf(kind, flat.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  /** A picture that repeats without a seam, made once by this program. */
  const cloth = (by: Program, side: number, more: Record<string, number> = {}) => {
    const p = picture(gl, gl.TEXTURE_2D, { wrap: gl.REPEAT, mips: true });
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(side)) + 1, gl.RGBA8, side, side);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, p.texture, 0);
    gl.viewport(0, 0, side, side);
    gl.disable(gl.BLEND);
    by.use({ uSide: side, ...more });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, p.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    sharp(gl.TEXTURE_2D);
    return p;
  };
  /** The mist's own picture, made when the first piece is drawn. */
  const misty = () => (wisps ??= cut.ready() ? cloth(cut, 512) : null);

  const cube = (side: number, inside: number = gl.RGBA8, mips = true): Picture => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, mips ? Math.floor(Math.log2(side)) + 1 : 1, inside, side, side);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : smooth ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, mips || smooth ? gl.LINEAR : gl.NEAREST);
    return { texture, kind: gl.TEXTURE_CUBE_MAP };
  };
  /** One side of the cube, of one step. True once the world is whole. */
  const side = (job: (typeof jobs)[number]) => {
    const kind: Kind = KINDS[job.kind], face = job.step % 6, step = Math.floor(job.step / 6);
    const world = (job.world ??= { ground: cube(job.side), facing: cube(job.side), sky: kind.clouds ? cube(job.side, gl.R8) : undefined, side: job.side, used: performance.now() });
    const high = (job.high ??= cube(job.side, fine ? gl.RGBA32F : gl.RGBA16F, false));
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, [high, world.ground, world.facing, world.sky][step]!.texture, 0);
    gl.viewport(0, 0, job.side, job.side);
    gl.disable(gl.BLEND);
    // Which way it faces is quickly worked out; the others in strips, a few on each picture.
    const strips = step !== 2 ? stripsOf(job.side) : 1, strip = job.strip ?? 0, high_ = Math.ceil(job.side / strips);
    if (strips > 1) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, strip * high_, job.side, high_);
    }
    made[step].use({
      uFace: face, uSide: job.side, "uGround[0]": kind.ground.flatMap(light),
      uLand: [kind.land, kind.twist, kind.peaks, kind.grain], uHoles: [kind.holes ?? 0, kind.holeSize ?? 3, kind.belts ?? 0, kind.storm ?? 0],
      uSea: [kind.sea ?? 0, kind.clouds ?? 0, kind.ice ?? 0, kind.cracks ?? 0], uRelief: [kind.relief, kind.seed], uRock: [kind.plains ?? 0, kind.canyons ?? 0, kind.rays ?? 0, 0], uTowns: kind.towns ?? 0, ...(step === 1 || step === 2 ? { uHigh: high } : {}),
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    job.strip = (strip + 1) % strips;
    if (job.strip || ++job.step < (world.sky ? 24 : 18)) return false;
    gl.deleteTexture(high.texture);
    for (const p of partsOf(world)) {
      gl.bindTexture(p.kind, p.texture);
      gl.generateMipmap(p.kind);
      sharp(p.kind);
    }
    const was = worlds.get(job.kind);
    if (was) for (const p of partsOf(was)) gl.deleteTexture(p.texture);
    worlds.set(job.kind, world);
    // The finest take much of the card's memory: one that has not been seen for a while is let go, and made again when it is.
    const large = [...worlds].filter(([, v]) => v.side >= LARGE).sort((a, b) => a[1].used - b[1].used);
    if (large.length > KEPT && performance.now() - large[0][1].used > 4000) {
      worlds.delete(large[0][0]);
      for (const p of partsOf(large[0][1])) gl.deleteTexture(p.texture);
    }
    return true;
  };

  return {
    has: (kind) => worlds.has(kind),
    want(kind, side) {
      const have = Math.max(worlds.get(kind)?.side ?? 0, ...jobs.filter((j) => j.kind === kind).map((j) => j.side));
      if (have >= side) return;
      // A quick small one first, so that it is there at once.
      if (!have) jobs.splice(jobs.findIndex((j) => j.side !== QUICK) >>> 0, 0, { kind, side: QUICK, step: 0 });
      // The finest takes a second or more: until then no planet stays blurred.
      if (!have && side > MIDDLE) jobs.splice(jobs.findIndex((j) => j.side > MIDDLE) >>> 0, 0, { kind, side: MIDDLE, step: 0 });
      jobs.push({ kind, side, step: 0 });
    },
    work() {
      if (!jobs.length || [...made, near].filter((p) => !p.ready()).length) return jobs.length > 0;
      // The ground from near comes first, for no planet is drawn without it.
      if (!slopes) {
        slopes = cloth(near, 1024, { uStep: 0 });
        return true;
      }
      if (!spots) {
        spots = cloth(near, 1024, { uStep: 1 });
        return true;
      }
      const quick = jobs[0].side === QUICK, most = quick ? 36 : jobs[0].side > 600 ? 1 : 2;
      for (let i = 0; i < most && jobs.length && (jobs[0].side === QUICK) === quick; i++) if (side(jobs[0])) jobs.shift();
      return jobs.length > 0;
    },
    draw(all, { w, h, dots, sun, smear: move }, time = 0) {
      if (!show.ready() || !slopes || !spots) return;
      const [wide, tall] = [Math.round(w * dots), Math.round(h * dots)], blurs = !!move && smear.ready();
      if (blurs) {
        if (film?.w !== wide || film.h !== tall) {
          drop(gl, film);
          film = target(gl, wide, tall);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, film.frame);
        gl.viewport(0, 0, wide, tall);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const screen = [w, h, dots], mist = all.some((g) => "light" in g) && haze.ready() ? misty() : null;
      if (mist) {
        // Making it changed where the card draws to.
        gl.bindFramebuffer(gl.FRAMEBUFFER, blurs ? film!.frame : null);
        gl.viewport(0, 0, wide, tall);
        gl.enable(gl.BLEND);
      }
      for (const g of all) {
        const reach = "light" in g ? 1 : g.rings ? ringed(g.far ?? 5.5, g.rings[1]) : 1.35;
        if (g.r <= 0 || g.x + g.r * reach < 0 || g.x - g.r * reach > w || g.y + g.r * reach < 0 || g.y - g.r * reach > h) continue;
        if ("light" in g) {
          if (!mist) continue;
          haze.use({ uAt: [g.x, g.y, g.r, 1], uScreen: screen, uWisps: mist, uLight: [...g.light, g.thick], uOwn: [g.seed, time, 0, 0] });
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          continue;
        }
        const world = worlds.get(g.kind), kind: Kind = KINDS[g.kind], own = turned(g.spin, g.pitch, g.roll);
        if (!world || (g.alpha ?? 1) <= 0) continue;
        world.used = performance.now();
        const shades = g.shades?.length ? [...g.shades.flat(), ...NO_SHADE].slice(0, 8) : NO_SHADE;
        show.use({
          uAt: [g.x, g.y, g.r, reach], uScreen: screen, uFar: Math.max(g.far ?? 5.5, 1.45), uGround: world.ground, uFacing: world.facing, uSky: world.sky ?? world.ground, uRing: band, uSlopes: slopes, uSpots: spots, uTurn: g.from ? join(own, g.from) : own,
          uAir: [...light(kind.air), kind.airy], uGlow: GLOW, uSun: g.sun ?? SUN, uFire: g.fire ?? [0, 0, -1, 0], uSkin: [kind.belts ? 1 : 0, Math.min(1, (kind.holes ?? 0) * 1.4), kind.relief, kind.seed], uRings: g.rings ? [g.rings[0], g.rings[1], 0, 0] : [0, 0, 0, 0],
          uVeil: [world.sky ? (kind.clouds ?? 0) : 0, g.drift ?? 0, 0, 0], "uFourShade[0]": shades, uHow: [g.bright ?? 1, g.grey ?? 0, g.alpha ?? 1, 0], uMist: g.mist ?? [0, 0, 0, 0], uTime: time,
        });
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (blurs) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, wide, tall);
        smear.use({ uPicture: film!, uScreen: screen, uLens: [move.x, h - move.y, move.f, move.deep], uBack: move.back, uStep: move.step });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (!sun || sun.power <= 0.01 || !glare.ready()) return;
      gl.blendFunc(gl.ONE, gl.ONE);
      glare.use({ uAt: [sun.x, sun.y, Math.max(w, h) * 0.5, 1], uScreen: screen, uHow: [sun.power, 0, 0, 0] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    free() {
      for (const w of worlds.values()) for (const p of partsOf(w)) gl.deleteTexture(p.texture);
      for (const p of [wisps, slopes, spots]) gl.deleteTexture(p?.texture ?? null);
      drop(gl, film);
    },
  };
}
