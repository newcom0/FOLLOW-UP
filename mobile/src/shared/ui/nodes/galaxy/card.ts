// Everything of the galaxy that the graphics card draws, on one canvas. The website has two of them over each other: space
// with its clouds and the black hole (scenes/galaxy.ts), and the planets with their grounds (dress/galaxy.ts). A phone
// would pay for the whole screen twice, so here the planets are drawn right on the picture of space.
import type { Fitted } from "@/shared/scenes/stage";
import { openCard, type GL } from "@/shared/space/card";
import type { KindKey } from "@/shared/space/kinds";
import { makeSpace } from "@/shared/space/space";
import { placeOf, voyage } from "@/shared/space/voyage";
import type { Orb, View } from "../dress/base";
import { dress } from "../dress/galaxy";
import { makeComets } from "./comets";

export interface Voyager extends Fitted {
  /** Draws this moment; true while it has more to get ready. */
  draw: (all: readonly Orb[], view: Omit<View, "dpr">, t: number, dt: number) => boolean;
  /** The ground of this planet is made. */
  landed: (kind: KindKey) => boolean;
  /** The card did not take a shader. */
  broken: () => boolean;
}

/** How bright space is behind the map, and its glittering dust: as on the website. */
const BRIGHT = 0.86, SPARKS = 0.9;
/** The colour of space before it is there (--bg of this theme). */
const DARK = [7 / 255, 8 / 255, 23 / 255] as const;
const soft = (x: number, a: number, b: number) => {
  const v = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return v * v * (3 - 2 * v);
};

/** The planets begin their picture by wiping the canvas clean: not here, where space is on it already. */
function onTop(gl: GL, canvas: HTMLCanvasElement): HTMLCanvasElement {
  let own = false;
  const same = Object.assign(Object.create(gl) as GL, {
    bindFramebuffer(target: number, frame: WebGLFramebuffer | null) {
      if (target !== gl.READ_FRAMEBUFFER) own = !!frame;
      gl.bindFramebuffer(target, frame);
    },
    clear: (what: number) => void (own && gl.clear(what)),
  });
  return {
    get width() {
      return canvas.width;
    },
    get height() {
      return canvas.height;
    },
    // Its size is space's.
    set width(_) {},
    set height(_) {},
    getContext: () => same,
    addEventListener: canvas.addEventListener,
  } as unknown as HTMLCanvasElement;
}

export function makeVoyager(canvas: HTMLCanvasElement): Voyager | null {
  const gl = openCard(canvas);
  if (!gl) return null;
  let bad = false, wrong = false, dots = 1, come = 0, size = [1, 1];
  canvas.addEventListener("webglcontextlost", () => (bad = true));
  const space = makeSpace(gl, (why) => {
    bad = wrong = true;
    if (__DEV__) console.error(why);
  });
  const comets = makeComets(gl), layer = dress.layer!(onTop(gl, canvas));
  const stand = () => {
    const at = voyage.post();
    if (at) space.stand(at);
  };
  space.go(placeOf(voyage.path() || "me"), 0);
  stand();
  const quiet = voyage.on(stand);
  return {
    landed: (kind) => !bad && !!layer?.landed?.(kind),
    broken: () => wrong,
    fit(w, h, points) {
      dots = points;
      size = [w, h];
      canvas.width = Math.round(w * points);
      canvas.height = Math.round(h * points);
      space.fit(w, h, points);
    },
    draw(all, view, t, dt) {
      if (bad) return false;
      const here = voyage.here();
      const drawn = space.draw(dt, { cam: here, sun: true, hole: here?.hole ?? 0, bright: BRIGHT * soft(come, 0, 1), sparks: SPARKS * soft(come, 0.2, 1) });
      if (drawn) come = dt ? Math.min(1, come + dt / 0.9) : 1;
      else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(DARK[0], DARK[1], DARK[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      const crosses = drawn && comets.draw(dt, size[0], size[1], BRIGHT);
      const more = layer?.draw(all, { ...view, dpr: dots }, t, dt);
      return !!more || crosses || !drawn || come < 1 || !space.settled();
    },
    free() {
      quiet();
      space.free();
      layer?.free();
    },
  };
}
