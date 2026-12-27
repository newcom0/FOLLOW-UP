// The black hole behind the planets: see hole-shaders.ts. The ways of its light are worked out once, a strip at a time.
import { drop, fineFormat, OVER_ALL, program, target, type GL, type Picture, type Target } from "./card";
import { BEND, HOLE, HOLE_AT, REACH } from "./hole-shaders";

export interface Hole {
  /** Works out a little more of it; true once all of it is there. */
  work: () => boolean;
  /** Over what is there: its middle and its radius in CSS pixels, and how its disc leans on the screen. */
  draw: (at: { x: number; y: number; r: number; lean: number }, screen: { w: number; h: number; dots: number }, time: number, bright: number, noise: Picture, veil: Picture) => void;
  free: () => void;
}
const W = 1280, H = 726, STRIPS = 22;
/** How far we stand over its disc. */
const TILT = 0.105;

export function makeHole(gl: GL, broken: (why: string) => void): Hole {
  // Without fine numbers its picture would be steps: then the space is without it.
  const able = !!fineFormat(gl);
  const bend = able ? program(gl, OVER_ALL, BEND, broken) : null, show = able ? program(gl, HOLE_AT, HOLE, broken) : null;
  let map: Target | null = null, strip = 0;
  return {
    work() {
      if (!bend || !show) return true;
      if (!bend.ready() || !show.ready()) return false;
      if (strip >= STRIPS) return true;
      map ??= target(gl, W, H, { two: true });
      gl.bindFramebuffer(gl.FRAMEBUFFER, map.frame);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.BLEND);
      gl.enable(gl.SCISSOR_TEST);
      bend.use({ uPart: [W, H], uReach: REACH, uTilt: TILT });
      const high = Math.ceil(H / STRIPS);
      gl.scissor(0, strip * high, W, high);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return ++strip >= STRIPS;
    },
    draw({ x, y, r, lean }, { w, h, dots }, time, bright, noise, veil) {
      if (!map || !show || strip < STRIPS || r <= 0 || bright <= 0) return;
      const far = r * Math.hypot(...REACH);
      if (x + far < 0 || x - far > w || y + far < 0 || y - far > h) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      show.use({ uAt: [x, y, r, 0], uScreen: [w, h, dots], uLean: lean, uReach: REACH, uMet: map, uGone: map.second!, uNoise: noise, uVeil: veil, uTime: time, uHow: [bright, 0, 0, 0] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    free: () => drop(gl, map),
  };
}
