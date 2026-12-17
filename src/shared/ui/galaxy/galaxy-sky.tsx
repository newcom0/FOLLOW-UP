"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/shared/lib/utils";
import type { Rgb, Sky, SkyColors, SkyNode, SkyView } from "./scene";

const CANVAS = "pointer-events-none fixed inset-0 -z-10 block h-dvh w-screen print:hidden";

/**
 * Makes the scene on a new canvas inside `host` (three.js is loaded only now, after the page is on the screen). A new
 * canvas each time: the old one's drawing context is given back when the scene is taken down.
 */
async function makeSky(host: HTMLElement, nodes: SkyNode[], quality: { stars: number; maxDpr: number }) {
  const { createSky } = await import("./scene");
  const el = document.createElement("canvas");
  el.setAttribute("aria-hidden", "true");
  el.className = CANVAS;
  host.appendChild(el);
  let s: Sky | null = null;
  try {
    s = createSky(el, { ...quality, nodes });
  } catch {
    s = null;
  }
  if (!s) el.remove();
  return s ? { sky: s, el } : null;
}

/** One page on the galaxy map. The first one is the sun in the middle (`href` null: it opens the whole map). */
export interface GalaxyItem {
  key: string;
  label: string;
  href: string | null;
  parent: string | null;
  /** Where the planet sits while its page is open: on the start side, the end side, or on top (the page fills the rest). */
  stage?: GalaxyStage;
}

/** Where a planet sits beside its page (every planet has its own: the page moves round the screen as you travel). */
export type GalaxyStage = "start" | "end" | "top";

/**
 * The theme's colour for the sky (CSS variables --gx-*, as the canvas's own place in the page sees them), as 0–1
 * numbers. A part of the page that is always night (the sign-in page's .front-door) draws the night sky.
 */
function readColors(el: HTMLElement): SkyColors {
  const probe = document.createElement("i");
  probe.style.display = "none";
  (el.parentElement ?? document.body).appendChild(probe);
  const read = (name: string): Rgb => {
    probe.style.color = `var(${name})`;
    const m = getComputedStyle(probe).color.match(/[\d.]+/g) ?? ["0", "0", "0"];
    return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
  };
  const c: SkyColors = {
    bg: read("--gx-bg"),
    core: read("--gx-core"),
    mid: read("--gx-mid"),
    rim: read("--gx-rim"),
    twinkle: read("--gx-twinkle"),
    flameA: read("--gx-flame-a"),
    flameB: read("--gx-flame-b"),
    mote: read("--gx-mote"),
    planets: [1, 2, 3, 4, 5, 6].map((i) => read(`--gx-planet-${i}`)),
    light: !el.closest(".front-door") && !document.documentElement.classList.contains("dark"),
  };
  probe.remove();
  return c;
}

/** The part of the screen the galaxy keeps beside a page (the rest is the page): matches .galaxy-panel in styles.css. */
export function galaxyArea(w: number, h: number) {
  const phone = w < 768;
  return phone ? { phone, width: w, height: Math.round(h * 0.34) } : { phone, width: Math.round(Math.min(460, Math.max(300, w * 0.3))), height: h };
}

/** The part of the screen (CSS px) a planet and its links fit into while its page is open (see .galaxy-panel). */
function areaFor(stage: GalaxyStage, w: number, h: number) {
  const a = galaxyArea(w, h);
  if (a.phone) return { x: 0, y: 92, w, h: a.height - 92 };
  if (stage === "top") return { x: 0, y: 70, w, h: Math.round(h * 0.4) - 70 };
  const rtl = document.documentElement.dir === "rtl";
  const onRight = (stage === "start") === rtl;
  return { x: onRight ? w - a.width : 0, y: 0, w: a.width, h };
}

// The part of the screen the planet and its links fit into: its own place beside its page, or the whole screen for
// the map.
function viewFor(i: number, whole: boolean, stage: GalaxyStage): SkyView {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const screen = { w, h };
  if (whole) return { focus: i, whole: true, area: { x: 0, y: 60, w, h: h - 140 }, screen };
  return { focus: i, whole: false, area: areaFor(stage, w, h), screen };
}

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The galaxy map (Yasser, 17 December 2026): the whole screen is the sky, and every page is a named planet joined to
 * the others as a tree, from the sun in the middle. Pressing a planet flies the camera to it, lights its links, then
 * opens its page beside it (under it on a phone); the planets it links to stay in view with their names. The sun opens
 * the whole map (`map`); there every planet shows its name.
 * Each planet is a real link (keyboard, screen readers, a new tab with Ctrl), placed over the drawing every frame.
 */
export function GalaxySky({
  items,
  activeKey,
  map,
  onMap,
  label,
}: {
  items: GalaxyItem[];
  /** The page you are on (its planet is in focus). */
  activeKey: string | undefined;
  /** The whole map is open (no page beside it). */
  map: boolean;
  /** Opens (true) or closes (false) the whole map. */
  onMap: (open: boolean) => void;
  /** The name of the list of planets, for screen readers ("Main menu"). */
  label: string;
}) {
  const router = useRouter();
  const canvas = useRef<HTMLDivElement>(null);
  const sky = useRef<Sky | null>(null);
  // Where the camera should be when the scene arrives (it loads after the page).
  const focusRef = useRef<{ i: number; map: boolean; stage: GalaxyStage }>({ i: 0, map: false, stage: "start" });
  const links = useRef<(HTMLElement | null)[]>([]);
  const [hover, setHover] = useState(-1);
  const [flying, setFlying] = useState<string | null>(null);

  // The tree as the scene wants it: indexes, parents before children.
  const nodes = useMemo<SkyNode[]>(() => {
    const index = new Map(items.map((it, i) => [it.key, i]));
    return items.map((it) => ({ key: it.key, parent: it.parent == null ? null : (index.get(it.parent) ?? 0) }));
  }, [items]);
  const nodesKey = nodes.map((n) => `${n.key}:${n.parent}`).join("|");
  const focusIndex = Math.max(0, items.findIndex((it) => it.key === (flying ?? activeKey)));
  const stage: GalaxyStage = items[focusIndex]?.stage ?? "start";

  // Which planets are next to the one in focus (its parent and children): their names always show.
  const near = useMemo(() => {
    const f = nodes[focusIndex];
    const set = new Set<number>([focusIndex]);
    if (f?.parent != null) set.add(f.parent);
    nodes.forEach((n, i) => n.parent === focusIndex && set.add(i));
    return set;
  }, [nodes, focusIndex]);


  // The scene: made once per tree.
  useEffect(() => {
    const host = canvas.current;
    if (!host) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
    // Runs a scene: places the planet links every frame, follows the theme and the window, and takes it all down.
    const start = (sk: Sky, el: HTMLCanvasElement) => {
      sky.current = sk;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)");
      sk.setColors(readColors(el));
      sk.resize();
      // The first view: from the whole map, the camera flies in to the page you opened.
      sk.setView(viewFor(0, true, "start"), false);
  
      // Every frame, each planet's link follows its planet.
      sk.onPlace = (pl) => {
        const f = focusRef.current;
        const area = areaFor(f.stage, window.innerWidth, window.innerHeight);
        const whole = document.documentElement.dataset.galaxyMap === "open";
        links.current.forEach((a, k) => {
          if (!a) return;
          const x = pl[k * 4], y = pl[k * 4 + 1], r = Math.max(14, pl[k * 4 + 2]), front = pl[k * 4 + 3] > 0;
          const inArea = whole || (x > area.x + 8 && x < area.x + area.w - 8 && y > area.y - 4 && y < area.y + area.h - 8);
          const show = front && inArea;
          a.style.transform = `translate(${x - r}px, ${y - r}px)`;
          a.style.setProperty("--r", `${r}px`);
          a.dataset.show = show ? "true" : "false";
        });
      };
  
      let raf = 0;
      const loop = (now: number) => {
        sk.frame(now);
        raf = requestAnimationFrame(loop);
      };
      const drawStill = () => sk.frame(performance.now(), true);
      const run = () => {
        cancelAnimationFrame(raf);
        if (still.matches) drawStill();
        else raf = requestAnimationFrame(loop);
      };
      const onResize = () => {
        sk.resize();
        if (still.matches) drawStill();
      };
      const themeWatch = new MutationObserver(() => {
        sk.setColors(readColors(el));
        if (still.matches) drawStill();
      });
      themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] });
      window.addEventListener("resize", onResize);
      still.addEventListener("change", run);
      run();
      // The camera goes straight to the page you are on (the flight in starts from the whole map).
      sk.setView(viewFor(focusRef.current.i, focusRef.current.map, focusRef.current.stage), !still.matches);
  
      return () => {
        cancelAnimationFrame(raf);
        themeWatch.disconnect();
        window.removeEventListener("resize", onResize);
        still.removeEventListener("change", run);
        sk.destroy();
        el.remove();
        sky.current = null;
      };
    };
  
    let stop: (() => void) | null = null;
    let gone = false;
    makeSky(host, nodes, { stars: coarse ? 70000 : 200000, maxDpr: coarse ? 1.5 : 2 }).then((made) => {
      if (!made) return;
      if (gone) {
        made.sky.destroy();
        made.el.remove();
        return;
      }
      stop = start(made.sky, made.el);
    });
    return () => {
      gone = true;
      stop?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the scene is rebuilt only when the tree itself changes
  }, [nodesKey]);

  // The page (or the whole map) changed: the camera flies there.
  useEffect(() => {
    focusRef.current = { i: focusIndex, map, stage };
    const s = sky.current;
    if (!s) return;
    document.documentElement.dataset.galaxyMap = map ? "open" : "closed";
    s.setView(viewFor(focusIndex, map, stage), !reduced());
    if (reduced()) s.frame(performance.now(), true);
  }, [focusIndex, map, nodesKey, stage]);

  useEffect(() => {
    sky.current?.setHover(hover);
  }, [hover]);

  // The window changes size: the planet keeps its place beside the page.
  useEffect(() => {
    const onResize = () => sky.current?.setView(viewFor(focusIndex, map, stage), false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [focusIndex, map, stage]);

  // Escape closes the whole map.
  useEffect(() => {
    if (!map) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onMap(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [map, onMap]);

  // A planet pressed: fly to it first, then open its page (at once with "reduce motion", or for a new tab).
  const go = (e: React.MouseEvent, item: GalaxyItem) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (!item.href) {
      onMap(!map);
      return;
    }
    const href = item.href;
    setFlying(item.key);
    const done = () => {
      setFlying(null);
      onMap(false);
      router.push(href);
    };
    if (reduced()) done();
    else window.setTimeout(done, 650);
  };

  return (
    <>
      <div ref={canvas} aria-hidden="true" />
      <nav aria-label={label} className="galaxy-nav pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden" data-map={map ? "open" : "closed"}>
        <ul>
          {items.map((item, i) => {
            const here = i === focusIndex;
            const named = map || near.has(i) || hover === i;
            return (
              <li key={item.key}>
                <Link
                  ref={(el) => {
                    links.current[i] = el;
                  }}
                  href={item.href ?? "#"}
                  onClick={(e) => go(e, item)}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover((h) => (h === i ? -1 : h))}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover((h) => (h === i ? -1 : h))}
                  aria-current={here && item.href ? "page" : undefined}
                  aria-expanded={item.href ? undefined : map}
                  data-show="false"
                  data-here={here ? "true" : undefined}
                  data-sun={item.href ? undefined : "true"}
                  className="galaxy-planet"
                >
                  <span className={cn("galaxy-name", named && "is-named")}>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

const SUN_ONLY: SkyNode[] = [{ key: "sun", parent: null }];

/**
 * The galaxy without its page planets (the sign-in page): the star on the end side of the screen, the black hole far
 * behind it. Decoration only.
 */
export function GalaxyBackdrop() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = host.current;
    if (!box) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
    let stop: (() => void) | null = null;
    let gone = false;
    makeSky(box, SUN_ONLY, { stars: coarse ? 60000 : 160000, maxDpr: coarse ? 1.5 : 2 }).then((made) => {
      if (!made) return;
      if (gone) {
        made.sky.destroy();
        made.el.remove();
        return;
      }
      const { sky: sk, el } = made;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)");
      const view = (): SkyView => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const rtl = document.documentElement.dir === "rtl";
        // Beside the sign-in form on a wide screen (on its end side), above it on a phone.
        const area = w >= 1024 ? { x: rtl ? 0 : w / 2, y: 0, w: w / 2, h } : { x: 0, y: 0, w, h: h * 0.5 };
        return { focus: 0, whole: true, area, screen: { w, h }, distance: 7 };
      };
      sk.setColors(readColors(el));
      sk.resize();
      sk.setView(view(), false);
      let raf = 0;
      const loop = (now: number) => {
        sk.frame(now);
        raf = requestAnimationFrame(loop);
      };
      const run = () => {
        cancelAnimationFrame(raf);
        if (still.matches) sk.frame(performance.now(), true);
        else raf = requestAnimationFrame(loop);
      };
      const onResize = () => {
        sk.resize();
        sk.setView(view(), false);
        if (still.matches) sk.frame(performance.now(), true);
      };
      const themeWatch = new MutationObserver(() => {
        sk.setColors(readColors(el));
        sk.setView(view(), false);
        if (still.matches) sk.frame(performance.now(), true);
      });
      themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "dir"] });
      window.addEventListener("resize", onResize);
      still.addEventListener("change", run);
      run();
      stop = () => {
        cancelAnimationFrame(raf);
        themeWatch.disconnect();
        window.removeEventListener("resize", onResize);
        still.removeEventListener("change", run);
        sk.destroy();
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
