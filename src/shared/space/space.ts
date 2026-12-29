// The space the galaxy theme flies through: the clouds, the stars and the camera. While the camera flies, the clouds are
// gone through on every picture, small and quickly; as soon as it knows where it will stand, their real picture is made
// there, a piece at a time, and shown when it arrives. Standing still it costs almost nothing.
import { drop, OVER_ALL, picture, program, target, type GL, type Picture, type Target } from "./card";
import { BLOCK, CLOUDS, EVEN, SKY, SPARKS, SPARKS_AT } from "./cloud-shaders";
import { axisOf, back, by, flip, join, LEVEL, long, lookOf, plus, turnOf, wideOf, type M3, type V3 } from "./flight";
import { makeHole } from "./hole";
import { farAt, HOLE, leanOf, SUNWARD, type Here, type Post } from "./voyage";

/** Where the camera is in space, and where it looks (radians). The bank of clouds is under y = 0. */
export interface Eye {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}
export interface Space {
  /** The screen in CSS pixels, and how many points for each. */
  fit: (w: number, h: number, dots: number) => void;
  /** Flies there in this many seconds; 0: is there. */
  go: (to: Eye, secs: number) => void;
  /** The clouds' still picture is made here now; the camera is where `draw` is told (`cam`). */
  stand: (at: Post) => void;
  /** Draws one picture; false while the card is still getting ready. `hand`: where it is, in CSS pixels. With `dt` 0 it is at its place at once. */
  draw: (dt: number, how: { bright: number; sparks: number; hand?: { x: number; y: number } | null; /** The map's camera, in place of its own. */ cam?: Here | null; /** The sun shines in it. */ sun?: boolean; /** The radius of the black hole in heights of the screen; 0: there is none. */ hole?: number }) => boolean;
  /** Where a place in space is on the screen now, and how many pixels one step is there; null when it is behind us. */
  seen: (place: readonly number[]) => { x: number; y: number; per: number } | null;
  /** The place in space that is seen from `eye` at this part of the screen (-1 to 1 each way, up is 1), so far away. */
  place: (eye: Eye, x: number, y: number, far: number) => number[];
  /** How many pixels one step in space is, so far away, once it stands still. */
  per: (far: number) => number;
  /** How fast it flies now, 0 to 1. */
  speed: () => number;
  /** Everything it had to make for this place is made. */
  settled: () => boolean;
  free: () => void;
}

const SIDE = 128;
/** The still picture is a little wider than the screen. */
const OVER = 1.13;
/** How many points of the clouds' picture are made for one picture of the screen. */
const PIECE = { least: 14_000, most: 90_000, first: 45_000 };
const KEYS = ["x", "y", "z", "yaw", "pitch", "roll"] as const;
type Six = [number, number, number, number, number, number];
/** So many seconds of a movement are on one picture: what goes fast is blurred, as on film. */
const SHUTTER = 0.03;

const chance = (i: number, k: number, salt: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7 + salt * 74.7) * 43758.5453;
  return x - Math.floor(x);
};
/** The six brightest young stars near the camera: where they are (see `lamp` in the shaders), and how strong. */
export function lampsAt(eye: Pick<Eye, "x" | "z">): number[] {
  const cell = 5, all: { v: number[]; w: number }[] = [], ci = Math.round(eye.x / cell), ck = Math.round(eye.z / cell);
  for (let i = ci - 3; i <= ci + 3; i++)
    for (let k = ck - 3; k <= ck + 3; k++) {
      const x = (i + chance(i, k, 1) - 0.5) * cell, z = (k + chance(i, k, 2) - 0.5) * cell, high = chance(i, k, 3) > 0.66;
      const y = high ? 50 + chance(i, k, 4) * 0.9 : chance(i, k, 4) * 0.8 - 0.1;
      const d = Math.hypot(x - eye.x, z - eye.z);
      const w = (0.04 + 0.16 * chance(i, k, 5) ** 2) * Math.min(1, Math.max(0, (14 - d) / 4)) * Math.min(1, Math.max(0, (d - 2.6) / 2));
      if (w > 0) all.push({ v: [x, y, z, w], w });
    }
  all.sort((a, b) => b.w - a.w);
  return Array.from({ length: 6 }, (_, i) => all[i]?.v ?? [0, 0, 0, 0]).flat();
}

export function makeSpace(gl: GL, broken: (why: string) => void): Space {
  const block = program(gl, OVER_ALL, BLOCK, broken), clouds = program(gl, OVER_ALL, CLOUDS, broken);
  const sky = program(gl, OVER_ALL, SKY, broken), even = program(gl, OVER_ALL, EVEN, broken), sparks = program(gl, SPARKS_AT, SPARKS, broken);
  const hole = makeHole(gl, broken);
  const noise: Picture = picture(gl, gl.TEXTURE_3D, { wrap: gl.REPEAT });
  gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, SIDE, SIDE, SIDE);
  const frame = gl.createFramebuffer();
  let slice = 0;
  let w = 0, h = 0, dots = 1, time = 0, tick = 0;
  let still: Target | null = null, raw: Target | null = null, rush: Target | null = null;
  let eye: Six = [0, 0, 0, 0, 0, 0], pace: Six = [0, 0, 0, 0, 0, 0];
  let way: { from: Six; pace: Six; to: Six; secs: number; at: number } | null = null;
  /** Where the still picture is made from, and how many of its rows are done. */
  let station: Post | null = null, shot: Post | null = null, row = 0, whole = false, piece = PIECE.first;
  /** Is there a black hole? The clouds are open round it. */
  let dark = false;
  /** 1: the quick picture of the flight; 0: the still one. */
  let going = 1, quickest = 1;
  let camera: { at: number[]; look: M3; wide: [number, number] } | null = null;

  const six = (e: Eye) => KEYS.map((k) => e[k]) as Six;
  const eyeOf = (s: Six) => Object.fromEntries(KEYS.map((k, i) => [k, s[i]])) as unknown as Eye;
  const wide = (more = 1) => wideOf(w, h).map((v) => v * more) as [number, number];
  const over = (t: Target | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t?.frame ?? null);
    gl.viewport(0, 0, t?.w ?? Math.round(w * dots), t?.h ?? Math.round(h * dots));
  };
  const through = (to: Target, [x0, y0, z0]: V3, look: M3, more: number, steps: number, fine: boolean) => {
    const [x, y] = wide(more);
    clouds.use({ uNoise: noise, uPart: [to.w, to.h], uEye: [x0, y0, z0], uLook: look, uWide: [x, y], uSteps: steps, uHole: [...HOLE, dark ? 1 : 0], uFine: fine ? 1 : 0, uDrift: 0, uTurn: fine ? 0 : (tick = (tick + 1) % 16), "uFourLamp[0]": lampsAt({ x: x0, z: z0 }) });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const mips = (t: Target) => {
    gl.bindTexture(gl.TEXTURE_2D, t.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
  };
  /** The next piece of the still picture. */
  const develop = () => {
    if (!station || !still || whole) return;
    shot = station;
    const rows = Math.max(8, Math.ceil(piece / still.w)), from = row;
    over(still);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, from, still.w, rows);
    through(still, station.at, station.look, OVER, 150, true);
    gl.disable(gl.SCISSOR_TEST);
    row += rows;
    if (row < still.h) return;
    whole = true;
    mips(still);
  };

  return {
    fit(width, height, points) {
      if (width === w && height === h && points === dots) return;
      const same = width === w && height === h;
      [w, h, dots] = [width, height, points];
      // Fewer points on a slow computer: the still picture is there already, and stays.
      if (same && still) return;
      drop(gl, still);
      drop(gl, raw);
      drop(gl, rush);
      const fine = Math.min(1, 0.62 * Math.max(1, points));
      still = target(gl, Math.ceil(w * OVER * Math.max(0.72, fine)), Math.ceil(h * OVER * Math.max(0.72, fine)), { two: true, mips: true });
      raw = target(gl, Math.ceil(w * 0.3), Math.ceil(h * 0.3), { two: true });
      rush = target(gl, raw.w, raw.h, { two: true, mips: true });
      [row, whole, going] = [0, false, 1];
    },
    go(to, secs) {
      [row, whole] = [0, false];
      station = { at: [to.x, to.y, to.z], look: lookOf(to) };
      if (secs <= 0) {
        eye = six(to);
        pace = [0, 0, 0, 0, 0, 0];
        way = null;
        going = 1;
        return;
      }
      way = { from: eye, pace, to: six(to), secs, at: 0 };
    },
    stand(at) {
      [row, whole, way] = [0, false, null];
      station = at;
    },
    draw(dt, { bright, sparks: strong, hand, cam, sun = false, hole: size = 0 }) {
      if (![block, clouds, sky, even, sparks].every((p) => p.ready())) return false;
      time += dt;
      dark = size > 0;
      const bent = !dark || hole.work();
      gl.disable(gl.BLEND);
      if (slice < SIDE) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.viewport(0, 0, SIDE, SIDE);
        for (let i = 0; i < 16 && slice < SIDE; i++, slice++) {
          gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, noise.texture, 0, slice);
          block.use({ uSlice: slice, uSide: SIDE });
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (slice < SIDE) return false;
      }
      if (!still || !raw || !rush || !station) return false;
      // A slow card gets smaller pieces.
      if (dt) piece = Math.min(PIECE.most, Math.max(PIECE.least, piece * (dt > 0.03 ? 0.75 : dt < 0.02 ? 1.06 : 1)));
      else if (way) {
        eye = way.to;
        pace = [0, 0, 0, 0, 0, 0];
        way = null;
      }
      const was = eye;
      if (cam) {
        const [x, y, z] = cam.at;
        eye = [x, y, z, 0, 0, 0];
        const run = [x - was[0], y - was[1], z - was[2]], jump = Math.hypot(...run) > 3;
        pace = [...run.map((v, i) => (dt > 0 && !jump ? pace[i] + (v / dt - pace[i]) * 0.5 : 0)), 0, 0, 0] as Six;
      }
      let kick = cam ? cam.rush ** 2 : 0;
      if (way) {
        way.at = Math.min(1, way.at + dt / way.secs);
        const u = way.at, u2 = u * u, u3 = u2 * u, { from, to, secs } = way, v = way.pace;
        eye = from.map((p, i) => (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * secs * v[i] + (3 * u2 - 2 * u3) * to[i]) as Six;
        pace = dt > 0 ? (eye.map((p, i) => (p - was[i]) / dt) as Six) : pace;
        kick = Math.sin(Math.PI * u) ** 2;
        if (u >= 1) {
          way = null;
          pace = [0, 0, 0, 0, 0, 0];
        }
      }
      const fast = Math.hypot(pace[0], pace[1], pace[2]);
      quickest = cam ? cam.rush : Math.min(1, fast / 11);
      // The camera is never quite still.
      const sway = Math.max(0, 1 - quickest * 2);
      const own = eyeOf(eye), look = cam?.look ?? lookOf(own), drift = [0.26 * Math.sin(time * 0.083), 0.11 * Math.sin(time * 0.061 + 1), 0.3 * Math.sin(time * 0.047 + 2)].map((v) => (cam ? 0 : v * sway));
      const at = [0, 1, 2].map((i) => eye[i] + drift[0] * look[i] + drift[1] * look[3 + i] + drift[2] * look[6 + i]);
      const beside = long(plus(at, station.at, -1)) < 0.8 && long(axisOf(join(flip(station.look), look))) < 0.11;
      const goes = cam ? !beside : !!way, nearly = cam ? beside : (way?.at ?? 1) > 0.86;
      if (going >= 1 || !goes) develop();
      // The quick picture until the still one is there and the flight is nearly over.
      const wantStill = whole && (!goes || nearly);
      going = !dt ? +!whole : wantStill ? Math.max(0, going - dt / 0.55) : Math.min(1, going + dt / 0.14);
      const [x, y] = wide(1 + 0.16 * kick);
      // How the camera moved since the picture before, as much of it as one picture shows.
      const last = camera ?? { at, look }, share = dt > 0 ? SHUTTER / Math.max(dt, 0.004) : 0, jumps = long(plus(at, last.at, -1)) > 3;
      const spin = jumps ? LEVEL : turnOf(axisOf(join(flip(last.look), look)).map((v) => v * share)), step = jumps ? [0, 0, 0] : back(last.look, plus(at, last.at, -1)).map((v) => v * share);
      camera = { at, look, wide: [x, y] };
      if (going > 0) {
        over(raw);
        through(raw, at, look, 1 + 0.16 * kick, 30, false);
        over(rush);
        even.use({ uRaw: raw, uRawDeep: raw.second! });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        mips(rush);
      }
      over(null);
      // How far the camera is from where the still picture was made, and how it is turned from there; far away it is no use any more.
      const off = shot ? plus(at, shot.at, -1) : [0, 0, 0], least = Math.min(1, 0.7 / Math.max(0.01, long(off)));
      const beyond = shot ? back(shot.look, off).map((v) => v * least) : off, turn = shot ? join(flip(shot.look), look) : LEVEL;
      // The black hole is so far away that only turning moves it. Light that passes it is bent: what is behind it is seen beside it.
      const place = dark && bent ? farAt(look, HOLE) : null, radius = size * 2 * y;
      const pull = place ? [place[0], place[1], radius, 1] : [0, 0, 0, 0];
      sky.use({
        uHole: pull,
        uNoise: noise, uStill: still, uDeep: still.second!, uRush: rush, uRushDeep: rush.second!, uPart: [w * dots, h * dots], uWide: [x, y], uOver: OVER / (1 + 0.16 * kick),
        uOff: beyond, uTurned: turn, uBack: spin, uStep: step, uLook: look, uHow: [bright, 0, 0, 0], uGoing: [0, 0, quickest, going], uTime: time, uSun: [...SUNWARD, sun ? 1 : 0],
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const veil = going > 0.5 ? rush : still, lamps = lampsAt({ x: at[0], z: at[2] });
      for (const [kind, n] of [[0, 900], [1, 420], [2, 3600], [3, 6], [4, 150]]) {
        sparks.use({ uNoise: noise, uStill: veil, uEye: at, uLook: look, uWide: [x, y], uScreen: [w, h, dots], uBack: spin, uStep: step, uTime: time, uKind: kind, uHole: pull, uHow: [bright, strong, 0, 0], uHand: hand ? [hand.x - w / 2, h / 2 - hand.y, 1, 150] : [0, 0, 0, 1], "uFourLamp[0]": lamps });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
        if (kind || !place) continue;
        hole.draw({ x: (w / 2) * (1 + place[0] / x), y: (h / 2) * (1 - place[1] / y), r: size * h, lean: leanOf(look) }, { w, h, dots }, time, bright, noise, veil);
        gl.blendFunc(gl.ONE, gl.ONE);
      }
      return true;
    },
    seen(place) {
      if (!camera) return null;
      const { at, look, wide: [x, y] } = camera, off = place.map((v, i) => v - at[i]);
      const [a, b, c] = [0, 1, 2].map((k) => off[0] * look[k * 3] + off[1] * look[k * 3 + 1] + off[2] * look[k * 3 + 2]);
      return c > -0.25 ? null : { x: (w / 2) * (1 + a / -c / x), y: (h / 2) * (1 - b / -c / y), per: h / 2 / y / -c };
    },
    place(from, u, v, far) {
      const look = lookOf(from), [x, y] = wide(), own = [u * x * far, v * y * far, -far];
      return plus([from.x, from.y, from.z], by(look, own));
    },
    per: (far) => h / 2 / wide()[1] / far,
    speed: () => quickest,
    settled: () => whole && going <= 0 && !way && (!dark || hole.work()),
    free() {
      drop(gl, still);
      drop(gl, raw);
      drop(gl, rush);
      hole.free();
      gl.deleteTexture(noise.texture);
    },
  };
}
