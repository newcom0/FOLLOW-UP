"use client";

import { useEffect, useRef } from "react";
import { onGlowColour } from "@/shared/lib/glow-colour";
import { isWorld, useLook, useStill, type World } from "@/shared/lib/look";
import { makePane } from "./pane";
import type { Box, Fitted, MakePainter, Painter, Point, Stage } from "./stage";

/** Each world's scene, downloaded only by the people who wear it. */
const SCENES: Record<World, () => Promise<MakePainter>> = {
  babylon: () => import("./babylon").then((m) => m.ready().then(() => m.babylon)),
  christmas: () => import("./christmas").then((m) => m.christmas),
  halloween: () => import("./halloween").then((m) => m.halloween),
  iraq: () => import("./iraq").then((m) => m.iraq),
  cyberpunk: () => import("./cyberpunk").then((m) => m.cyberpunk),
  noir: () => import("./noir").then((m) => m.noir),
  galaxy: () => import("./galaxy").then((m) => m.galaxy),
  glow: () => import("./glow").then((m) => m.glow),
  baghdad: () => import("./baghdad").then((m) => m.baghdad),
};
/** How many points the graphics card draws for each pixel. */
const SHARP: Record<Stage["place"], (dpr: number) => number> = { door: (dpr) => Math.min(dpr, 1.25), map: () => 1, site: () => 0.8 };
/** Nobody has touched the page for this long: it stands still until someone does. */
const REST_AFTER = 120_000;

/**
 * The moving picture behind the pages of a world (nothing for a look that is only a colour). Two canvases: what stands
 * still is drawn once, what moves on every picture. Decoration only: it is behind everything and never takes a click.
 * With "reduce motion", or stopped by the person (`useStill`), it is one still picture. `onMoving` says whether it moves
 * on this computer, so a stop button shows only where it has a use.
 */
export function LookScene({ place, onMoving }: { place: Stage["place"]; onMoving?: (moving: boolean) => void }) {
  const look = useLook();
  return isWorld(look) ? <Scene key={look} world={look} place={place} onMoving={onMoving} /> : null;
}

/**
 * What was made ready beside the page (./pane.ts) is kept for a moment when its page goes: the next page shows the same
 * scene, and making it ready again would take seconds. Nobody takes it: it is let go, but never in the middle of being
 * made ready, for then the whole page would wait for it.
 */
interface Kept {
  glass: HTMLCanvasElement;
  pane: Fitted & { ready?: () => boolean | "never" };
}
const kept = new Map<string, Kept>();
function letGo(one: Kept) {
  if (one.pane.ready?.() === false) setTimeout(letGo, 1000, one);
  else one.pane.free();
}
function keep(shader: string, one: Kept) {
  const was = kept.get(shader);
  if (was) letGo(was);
  kept.set(shader, one);
  setTimeout(() => {
    if (kept.get(shader) !== one) return;
    kept.delete(shader);
    letGo(one);
  }, 5000);
}
function take(shader: string): Kept | null {
  const one = kept.get(shader);
  if (!one) return null;
  kept.delete(shader);
  return one.glass.getContext("webgl2")?.isContextLost() === false ? one : null;
}

function Scene({ world, place, onMoving }: { world: World; place: Stage["place"]; onMoving?: (moving: boolean) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const stopped = useStill();
  const control = useRef<{ play: (on: boolean) => void } | null>(null);
  const wanted = useRef(!stopped);
  useEffect(() => {
    wanted.current = !stopped;
    control.current?.play(!stopped);
  }, [stopped]);

  useEffect(() => {
    const box = host.current;
    if (!box) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let gone = false;
    let end = () => {};

    const play = (make: MakePainter) => {
      const canvases = [0, 1].map(() => document.createElement("canvas"));
      box.replaceChildren(...canvases);
      const [behind, over] = canvases.map((c) => c.getContext("2d"));
      if (!behind || !over) return;
      let painter: Painter | undefined;
      let w = 0, h = 0, raf = 0, last = 0, t = 0, dpr = 1;
      let measured = 0, touched = performance.now(), slow = 0, spare = 0, before = 0, pace = 16;
      // The graphics card's picture is made once, and stays when the screen changes its size.
      let pane: Fitted | null | undefined;
      /** Where it draws, and its shader when it may be kept for the next page. */
      let glassOf: HTMLCanvasElement | null = null, text: string | undefined;
      const over_ = new AbortController(), { signal } = over_;
      /** How many points the card draws for each pixel: fewer on a computer that is slow. */
      let fine = 1;
      // Behind pages of words thirty pictures a second are enough, on the sign-in page and the map sixty.
      let step = place === "site" ? 30 : 11;
      // While the page is still starting, everything is slow for a moment: no judging before this time.
      let fair = 0;
      let mouse: (Point & { at: number }) | null = null;

      const find = (selector: string): Box[] =>
        [...document.querySelectorAll(selector)].map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left, y: r.top, w: r.width, h: r.height };
        });
      const picture = (dt: number) => {
        over.setTransform(1, 0, 0, 1, 0, 0);
        over.clearRect(0, 0, over.canvas.width, over.canvas.height);
        over.setTransform(dpr, 0, 0, dpr, 0, 0);
        painter?.front(over, t, dt);
      };
      /** Standing still: one picture, and more of them while not everything is there. */
      let later = 0;
      const still = () => {
        cancelAnimationFrame(later);
        if (raf) return;
        picture(0);
        if (painter?.busy?.()) later = requestAnimationFrame(still);
      };
      const fit = () => {
        w = document.documentElement.clientWidth || window.innerWidth;
        h = window.innerHeight;
        const small = Math.min(w, h) < 600;
        dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.5);
        for (const c of canvases) {
          c.width = Math.round(w * dpr);
          c.height = Math.round(h * dpr);
        }
        const sized = () => pane?.fit(w, h, SHARP[place](dpr) * fine);
        const card = <T extends Fitted>(from: (canvas: HTMLCanvasElement) => T | null, shader?: string) => {
          if (pane === undefined) {
            const old = shader ? take(shader) : null, glass = (glassOf = old?.glass ?? document.createElement("canvas"));
            const mine = (pane = old?.pane ?? from(glass));
            text = shader;
            if (pane) box.prepend(glass);
            // The computer slept, or needed the card for something else: the picture is made again when it is back.
            glass.addEventListener("webglcontextlost", (e) => e.preventDefault(), { signal });
            glass.addEventListener("webglcontextrestored", () => {
              if (!mine || pane !== mine || !glass.isConnected) return;
              mine.free();
              glass.remove();
              pane = undefined;
              again();
            }, { signal });
          }
          sized();
          // A scene asks for one kind only.
          return pane as T | null;
        };
        painter?.end?.();
        painter = make({ w, h, place, small, mirror: document.documentElement.dir === "rtl", hand: () => mouse, find, pane: (shader, beside) => card((c) => makePane(c, shader, beside), beside ? shader : undefined), card: (from) => card(from), again: still });
        painter.measure?.();
        behind.setTransform(dpr, 0, 0, dpr, 0, 0);
        painter.back(behind);
      };
      const rest = () => {
        cancelAnimationFrame(raf);
        raf = before = 0;
      };
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        // How long a picture takes to be painted cannot be seen from here, but it holds up the next one. Too long: the
        // card draws fewer points, and with no card (or still too long) there are fewer pictures a second, so that the
        // page itself always answers at once.
        if (before && now > fair) pace = pace * 0.97 + Math.min(100, now - before) * 0.03;
        before = now;
        if (pane && fine > 0.45 ? pace > 34 : pace > 24 && step < 66) {
          if (pane && fine > 0.45) {
            fine *= 0.75;
            pane.fit(w, h, SHARP[place](dpr) * fine);
          } else step = step < 30 ? 30 : 66;
          pace = 16;
          fair = now + 500;
        }
        const gap = now - last;
        if (gap < step) return;
        last = now;
        const dt = Math.min(gap / 1000, 0.05);
        t += dt;
        if (now - measured > 400) {
          measured = now;
          painter?.measure?.();
        }
        const from = performance.now();
        picture(dt);
        // Too much for this computer (its own drawing time, whatever else it is doing): less of it.
        spare = spare * 0.95 + (performance.now() - from) * 0.05;
        if (spare > 9 && slow < 3) {
          slow += 1;
          spare = 0;
          painter?.less?.();
        }
        if (now - touched > REST_AFTER) rest();
      };
      const go = (on: boolean) => {
        if (!on) return rest();
        if (raf || calm.matches) return;
        last = performance.now() - 16;
        fair = last + 2500;
        raf = requestAnimationFrame(frame);
      };
      const wake = () => {
        touched = performance.now();
        if (wanted.current) go(true);
      };
      const moved = (e: PointerEvent) => {
        const at = { x: e.clientX, y: e.clientY, at: e.timeStamp };
        const gap = mouse ? (at.at - mouse.at) / 1000 : 0;
        if (raf && mouse && gap > 0 && gap < 0.25) painter?.stir?.(at, (at.x - mouse.x) / gap, (at.y - mouse.y) / gap);
        mouse = at;
        wake();
      };
      const pressed = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") mouse = null;
        if (raf) painter?.press?.({ x: e.clientX, y: e.clientY });
        wake();
      };
      const left = (e: PointerEvent) => {
        if (e.type === "pointerleave" || e.pointerType !== "mouse") mouse = null;
      };
      const typed = () => {
        if (raf) painter?.press?.(null);
        wake();
      };
      const again = () => {
        fit();
        still();
      };
      const scrolled = () => {
        painter?.measure?.();
        still();
      };
      fit();
      // Standing still it is the picture of a later moment, when everything is there.
      if (calm.matches || !wanted.current) {
        t = 30;
        painter!.front(over, 0, 0);
        still();
      }
      box.dataset.scene = calm.matches ? "still" : "moving";
      onMoving?.(!calm.matches);
      // The colour of the board was changed: what moves has it in its next picture, what stands still is drawn again.
      const recoloured = onGlowColour(() => (pane ? still() : again()));
      window.addEventListener("resize", again);
      window.addEventListener("scroll", scrolled, { passive: true });
      window.addEventListener("pointermove", moved, { passive: true });
      window.addEventListener("pointerdown", pressed, { passive: true });
      const leaves = [[window, "pointerup"], [window, "pointercancel"], [document.documentElement, "pointerleave"]] as const;
      for (const [on, what] of leaves) on.addEventListener(what, left as EventListener);
      window.addEventListener("keydown", typed);
      control.current = { play: go };
      go(wanted.current);
      end = () => {
        rest();
        cancelAnimationFrame(later);
        painter?.end?.();
        over_.abort();
        if (pane && glassOf && text) {
          glassOf.remove();
          keep(text, { glass: glassOf, pane });
        } else pane?.free();
        control.current = null;
        recoloured();
        window.removeEventListener("resize", again);
        window.removeEventListener("scroll", scrolled);
        window.removeEventListener("pointermove", moved);
        window.removeEventListener("pointerdown", pressed);
        for (const [on, what] of leaves) on.removeEventListener(what, left as EventListener);
        window.removeEventListener("keydown", typed);
      };
    };

    const start = () =>
      SCENES[world]().then((make) => {
        if (gone) return;
        end();
        play(make);
      });
    start();
    calm.addEventListener("change", start);
    return () => {
      gone = true;
      calm.removeEventListener("change", start);
      end();
      onMoving?.(false);
    };
  }, [world, place, onMoving]);

  return <div ref={host} aria-hidden="true" className="look-scene" />;
}
