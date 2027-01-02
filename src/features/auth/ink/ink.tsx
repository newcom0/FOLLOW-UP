"use client";

import { useEffect, useRef } from "react";
import { useLook } from "@/shared/lib/look";
import { fluidBeside, type FluidBeside } from "./beside";
import type { InkColors, Quality, Rgb } from "./fluid";
import { onRing, openingNodes, ringRound, turnFor, type Box, type Point } from "./layout";
import { drawStill } from "./still";

const FULL: Quality = { water: 176, ink: 640, rounds: 18 };
const LIGHT: Quality = { water: 112, ink: 384, rounds: 10 };

/** Seconds from the first drop: the map is drawn, stands a moment, melts, and the one node sets off. */
const DRAWN = 0.24;
const MELTS = 0.62;
const MELTED = 0.8;
const SETS_OFF = 0.95;
/** The node's way in a second, in shares of the screen's short side. */
const PACE = 0.42;
/** Nobody has touched the page for this long: the ink stands still until someone does. */
const REST_AFTER = 120_000;

/** The page's paper and ink as numbers, whatever way the look writes them. */
function readColors(): { gl: InkColors; soft: string; ink: string } {
  const css = getComputedStyle(document.documentElement);
  const g = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const rgb = (value: string, fallback: Rgb): Rgb => {
    if (!g || !value) return fallback;
    g.fillStyle = value;
    g.fillRect(0, 0, 1, 1);
    const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
    return [r / 255, gr / 255, b / 255];
  };
  const soft = css.getPropertyValue("--nd-soft").trim();
  const ink = css.getPropertyValue("--nd-ink").trim();
  return { gl: { paper: rgb(css.getPropertyValue("--bg").trim(), [0.96, 0.96, 0.96]), soft: rgb(soft, [0.81, 0.81, 0.81]), ink: rgb(ink, [0.13, 0.11, 0.12]) }, soft, ink };
}

/**
 * The ink behind the sign-in page (Yasser, 26 December 2026, from a page with moving coloured ink: "make this for our
 * login page and make it suite our site and node design"). It starts as our map, circles tied to the middle; the circles
 * melt into the water, and one node is left, going round the form and leaving ink behind it. The mouse or a finger stirs
 * it too. Decoration only: it is behind everything, never takes a click, and draws back from the words, which are the
 * page's `[data-dry]` parts: "middle" is what the node goes round, and "line" one line of it, for a phone.
 *
 * It starts after the page is on the screen. With "reduce motion", or on a computer that cannot draw it well, there is a
 * still picture instead (./still.ts); `onMoving` says which, so the page shows its stop button only when it has a use.
 */
export function Ink({ playing, onMoving }: { playing: boolean; onMoving: (moving: boolean) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const control = useRef<{ play?: (on: boolean) => void; color: () => void } | null>(null);
  const wanted = useRef(playing);
  useEffect(() => {
    wanted.current = playing;
    control.current?.play?.(playing);
  }, [playing]);
  // Another colour was chosen: the same ink in it.
  const look = useLook();
  useEffect(() => control.current?.color(), [look]);

  useEffect(() => {
    const box = host.current;
    const page = box?.parentElement;
    if (!box || !page) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop = () => {};
    let gone = false;

    const canvas = () => {
      const el = document.createElement("canvas");
      box.replaceChildren(el);
      return el;
    };
    const size = () => ({ w: document.documentElement.clientWidth || window.innerWidth, h: window.innerHeight });
    const place = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    };
    /** What the node goes round. */
    const middle = () => place(page.querySelector('[data-dry="middle"]') ?? page);
    /** Where words are now. On a phone the middle fills the screen, so there it is each line by itself. */
    const words = (small: boolean) => [...page.querySelectorAll(small ? '[data-dry]:not([data-dry="middle"])' : '[data-dry]:not([data-dry="line"])')].map(place);

    const standStill = () => {
      onMoving(false);
      box.dataset.ink = "still";
      const el = canvas();
      const draw = () => {
        const { w, h } = size();
        drawStill(el, middle(), w, h, readColors());
      };
      draw();
      control.current = { color: draw };
      window.addEventListener("resize", draw);
      stop = () => {
        control.current = null;
        window.removeEventListener("resize", draw);
      };
    };

    const flow = (el: HTMLCanvasElement, fluid: FluidBeside, small: boolean) => {
      let light = small;
      box.replaceChildren(el);
      box.dataset.ink = "moving";
      onMoving(true);

      let { w, h } = size();
      let dry: Box[] = [];
      let ring = ringRound(middle(), w, h);
      let measured = 0;
      const measure = () => {
        dry = words(small);
        ring = ringRound(middle(), w, h);
        measured = performance.now();
      };
      const fit = () => {
        ({ w, h } = size());
        fluid.resize(w, h, Math.min(window.devicePixelRatio || 1, small ? 2 : 1.5));
        measure();
      };
      const show = (r: number) => fluid.draw(before && { ...before, r }, dry, small ? 30 : 72, small ? 0.12 : 0.05);
      fit();
      fluid.setColors(readColors().gl);

      const nodes = openingNodes(w, h);
      const unit = Math.min(w, h);
      const nodeSize = small ? 9 : 13;
      let raf = 0;
      let last = 0;
      let t = 0;
      let angle = -Math.PI / 2;
      let before: Point | null = null;
      let mouse: Point | null = null;
      let mouseWas: Point | null = null;
      let touched = performance.now();
      let gaps = 0;
      let counted = 0;

      const opening = (dt: number) => {
        const share = Math.min(dt, DRAWN) / DRAWN;
        for (const n of nodes) {
          fluid.drop(n, n.r * 0.8, 9 * share);
          fluid.drop({ x: w / 2, y: h / 2 }, 5, 9 * share, n);
        }
      };
      const melt = (dt: number) => {
        nodes.forEach((n, i) => {
          const a = i * 2.4 + t * 9;
          fluid.push(n, Math.cos(a) * unit * 16 * dt, Math.sin(a) * unit * 16 * dt, n.r * 1.1);
        });
      };
      /** The node's place now, and the ink it leaves on the way there. */
      const go = (dt: number) => {
        angle += turnFor(ring, angle, unit * PACE * dt);
        const at = onRing(ring, angle, 0.93 + 0.07 * Math.sin(angle * 0.37));
        if (before) {
          const vx = at.x - before.x;
          const vy = at.y - before.y;
          fluid.drop(before, unit * 0.034, 24 * dt, at);
          fluid.push(at, vx * 18, vy * 18, unit * 0.045);
        }
        before = at;
      };
      const stir = (dt: number) => {
        if (mouse && mouseWas) {
          const vx = mouse.x - mouseWas.x;
          const vy = mouse.y - mouseWas.y;
          if (vx || vy) {
            fluid.drop(mouseWas, unit * 0.02, 9 * dt, mouse);
            fluid.push(mouse, vx * 22, vy * 22, unit * 0.04);
          }
        }
        mouseWas = mouse;
      };

      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const gap = now - last;
        // A screen faster than 90 pictures a second: every second one is enough.
        // And never more than the card can take: it is still at the last one.
        if (last && (gap < 11 || fluid.busy())) return;
        last = now;
        const dt = Math.min(gap / 1000, 1 / 30);
        if (t < DRAWN) opening(dt);
        else if (t > MELTS && t < MELTED) melt(dt);
        if (t > SETS_OFF) go(dt);
        stir(dt);
        // The words change (the demo accounts arrive, an error under a field, the other language).
        if (now - measured > 400) measure();
        fluid.step(dt, t < MELTS);
        t += dt;
        show(Math.min(1, (t - SETS_OFF) * 3) * nodeSize);

        // Slower than about 38 pictures a second: a coarser ink. Slower than 20 even so: the still picture.
        if (t > 1.2 && gap < 400) {
          gaps += gap;
          counted += 1;
          if (counted === 50) {
            const mean = gaps / counted;
            gaps = counted = 0;
            if (mean > 26 && !light) {
              light = true;
              fluid.setQuality(LIGHT);
            } else if (mean > 50) {
              stop();
              standStill();
              return;
            }
          }
        }
        if (now - touched > REST_AFTER) rest();
      };
      const rest = () => {
        cancelAnimationFrame(raf);
        raf = 0;
      };
      const play = (on: boolean) => {
        if (!on) return rest();
        if (raf) return;
        last = performance.now() - 16;
        raf = requestAnimationFrame(frame);
      };
      const wake = () => {
        touched = performance.now();
        if (wanted.current) play(true);
      };
      const moved = (e: PointerEvent) => {
        mouse = { x: e.clientX, y: e.clientY };
        wake();
      };
      const down = (e: PointerEvent) => {
        // A finger starts a new line where it lands.
        if (e.pointerType !== "mouse") mouse = mouseWas = null;
        moved(e);
      };
      const again = () => {
        fit();
        if (!raf) show(nodeSize);
      };
      const lost = (e: Event) => {
        e.preventDefault();
        stop();
        standStill();
      };
      window.addEventListener("resize", again);
      window.addEventListener("scroll", measure, { passive: true });
      window.addEventListener("pointermove", moved, { passive: true });
      window.addEventListener("pointerdown", down, { passive: true });
      window.addEventListener("keydown", wake);
      el.addEventListener("webglcontextlost", lost);
      const color = () => {
        fluid.setColors(readColors().gl);
        if (!raf) show(nodeSize);
      };
      control.current = { play, color };
      play(true);
      if (!wanted.current) rest();

      stop = () => {
        rest();
        control.current = null;
        window.removeEventListener("resize", again);
        window.removeEventListener("scroll", measure);
        window.removeEventListener("pointermove", moved);
        window.removeEventListener("pointerdown", down);
        window.removeEventListener("keydown", wake);
        el.removeEventListener("webglcontextlost", lost);
        fluid.destroy();
      };
    };

    let turn = 0;
    const start = () => {
      stop();
      stop = () => {};
      const mine = ++turn;
      const over = () => gone || mine !== turn;
      if (still.matches) return standStill();
      // Put on the page once it has something to show: until then it would be a black sheet.
      const el = document.createElement("canvas");
      const small = Math.min(window.innerWidth, window.innerHeight) < 600;
      fluidBeside(el, small ? LIGHT : FULL).then((fluid) => {
        if (over()) fluid?.destroy();
        else if (fluid) flow(el, fluid, small);
        else standStill();
      });
    };
    start();
    still.addEventListener("change", start);
    return () => {
      gone = true;
      still.removeEventListener("change", start);
      stop();
    };
  }, [onMoving]);

  return <div ref={host} aria-hidden="true" className="door-ink" />;
}
