"use client";

import { useEffect, useRef } from "react";
import type { Rgb } from "./black-hole";

// w-full, not w-screen: 100vw counts the scrollbar.
const CANVAS = "pointer-events-none fixed inset-0 -z-10 block h-dvh w-full print:hidden";
const pageW = () => document.documentElement.clientWidth || window.innerWidth;

/** The night's colours (CSS variables --gx-*, as the canvas's own place in the page sees them), as 0–1 numbers. */
function readColors(el: HTMLElement) {
  const probe = document.createElement("i");
  probe.style.display = "none";
  (el.parentElement ?? document.body).appendChild(probe);
  const read = (name: string): Rgb => {
    probe.style.color = `var(${name})`;
    const m = getComputedStyle(probe).color.match(/[\d.]+/g) ?? ["0", "0", "0"];
    return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
  };
  const c = { bg: read("--gx-bg"), core: read("--gx-core"), mid: read("--gx-mid"), twinkle: read("--gx-twinkle"), flame: read("--gx-flame-a") };
  probe.remove();
  return c;
}

/**
 * Where the sign-in page's black hole sits: the middle of the half beside the form on a wide screen (its end side),
 * above the form on a phone. Big: the hole's radius, in CSS pixels; its disk reaches about five times as far.
 */
function holePlace(w: number, h: number, rtl: boolean) {
  if (w >= 1024) {
    const half = w / 2;
    return { x: rtl ? half * 0.5 : half * 1.5, y: h * 0.5, r: Math.round(Math.min(half, h) * 0.12) };
  }
  return { x: w / 2, y: Math.min(h * 0.19, 190), r: Math.round(Math.min(w, h) * 0.085) };
}

/**
 * The sign-in page's sky (Yasser, 17 December 2026): one big black hole with its turning disk of light, beside the
 * form (above it on a phone), the stars bent round it. Decoration only (./black-hole.ts); three.js is loaded after the
 * page is on the screen, and with "reduce motion" it is a still picture.
 */
export function FrontSky() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = host.current;
    if (!box) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
    let stop: (() => void) | null = null;
    let gone = false;
    import("./black-hole").then(({ createBlackHole }) => {
      if (gone) return;
      const el = document.createElement("canvas");
      el.className = CANVAS;
      box.appendChild(el);
      const bh = createBlackHole(el, { maxDpr: coarse ? 1.25 : 1.75 });
      if (!bh) {
        el.remove();
        return;
      }
      const still = window.matchMedia("(prefers-reduced-motion: reduce)");
      const colors = () => {
        const c = readColors(el);
        const mix = (p: Rgb, q: Rgb, t: number): Rgb => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
        bh.setColors({ bg: c.bg, hot: mix([1, 1, 1], c.flame, 0.3), warm: c.twinkle, cool: mix(c.mid, c.core, 0.35) });
      };
      const place = () => bh.resize(holePlace(pageW(), window.innerHeight, document.documentElement.dir === "rtl"));
      colors();
      place();
      let raf = 0;
      const loop = (now: number) => {
        bh.frame(now);
        raf = requestAnimationFrame(loop);
      };
      const run = () => {
        cancelAnimationFrame(raf);
        if (still.matches) bh.frame(performance.now());
        else raf = requestAnimationFrame(loop);
      };
      const again = () => {
        place();
        if (still.matches) bh.frame(performance.now());
      };
      // The other language: the hole changes sides.
      const turned = new MutationObserver(again);
      turned.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"] });
      window.addEventListener("resize", again);
      still.addEventListener("change", run);
      run();
      stop = () => {
        cancelAnimationFrame(raf);
        turned.disconnect();
        window.removeEventListener("resize", again);
        still.removeEventListener("change", run);
        bh.destroy();
        el.remove();
      };
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, []);
  return <div ref={host} aria-hidden="true" />;
}
