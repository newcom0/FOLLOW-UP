"use client";

import { useEffect, useRef } from "react";
import type { Tunnel } from "./tunnel";

/**
 * The tunnel on a canvas filling its box (decoration: hidden from screen readers). The camera flies slowly down the
 * throat until `exitAt` ms, then dives deep as the splash leaves. three.js is loaded only when this shows.
 */
export function TunnelSky({ exitAt, className }: { exitAt: number; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = host.current;
    if (!box) return;
    let gone = false;
    let stop: (() => void) | null = null;
    import("./tunnel").then(({ createTunnel }) => {
      if (gone) return;
      const el = document.createElement("canvas");
      el.setAttribute("aria-hidden", "true");
      el.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      box.appendChild(el);
      const light = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
      let t: Tunnel | null = null;
      try {
        t = createTunnel(el, { light });
      } catch {
        t = null;
      }
      if (!t) {
        el.remove();
        return;
      }
      const tunnel = t;
      tunnel.resize();
      const start = performance.now();
      let raf = 0;
      const loop = (now: number) => {
        const e = now - start;
        // A slow glide in, then the dive.
        const glide = Math.min(1, e / exitAt);
        const dive = Math.max(0, (e - exitAt) / 700);
        tunnel.frame(now, 0.14 * (1 - Math.pow(1 - glide, 2)) + 0.86 * Math.min(1, dive * dive));
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      const onResize = () => tunnel.resize();
      window.addEventListener("resize", onResize);
      stop = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", onResize);
        tunnel.destroy();
        el.remove();
      };
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, [exitAt]);
  return <div ref={host} aria-hidden="true" className={className} />;
}
