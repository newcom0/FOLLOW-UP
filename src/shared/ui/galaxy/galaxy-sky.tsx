"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/shared/lib/utils";
import { createSky, type Rgb, type Sky, type SkyColors, type SkyNode, type SkyView } from "./scene";

/** One page on the galaxy map. The first one is the sun in the middle (`href` null: it opens the whole map). */
export interface GalaxyItem {
  key: string;
  label: string;
  href: string | null;
  parent: string | null;
}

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

// The part of the screen the planet and its links fit into: the galaxy's side beside the page (the top on a
// phone, under the controls), or the whole screen for the map.
function viewFor(i: number, whole: boolean): SkyView {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const screen = { w, h };
  if (whole) return { focus: i, whole: true, area: { x: 0, y: 60, w, h: h - 140 }, screen };
  const a = galaxyArea(w, h);
  if (a.phone) return { focus: i, whole: false, area: { x: 0, y: 92, w, h: a.height - 92 }, screen };
  const rtl = document.documentElement.dir === "rtl";
  return { focus: i, whole: false, area: { x: rtl ? w - a.width : 0, y: 0, w: a.width, h }, screen };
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
  const canvas = useRef<HTMLCanvasElement>(null);
  const sky = useRef<Sky | null>(null);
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
    const el = canvas.current;
    if (!el) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
    let s: Sky | null = null;
    try {
      s = createSky(el, { stars: coarse ? 70000 : 200000, maxDpr: coarse ? 1.5 : 2, nodes });
    } catch {
      s = null;
    }
    if (!s) return;
    const sk = s;
    sky.current = sk;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    sk.setColors(readColors(el));
    sk.resize();
    // The first view: from the whole map, the camera flies in to the page you opened.
    sk.setView(viewFor(0, true), false);

    // Every frame, each planet's link follows its planet.
    sk.onPlace = (pl) => {
      const area = galaxyArea(window.innerWidth, window.innerHeight);
      const rtl = document.documentElement.dir === "rtl";
      const whole = document.documentElement.dataset.galaxyMap === "open";
      links.current.forEach((a, k) => {
        if (!a) return;
        const x = pl[k * 4], y = pl[k * 4 + 1], r = Math.max(14, pl[k * 4 + 2]), front = pl[k * 4 + 3] > 0;
        const inArea = whole || (area.phone ? y > 86 && y < area.height - 10 : rtl ? x > window.innerWidth - area.width + 10 : x < area.width - 10);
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

    return () => {
      cancelAnimationFrame(raf);
      themeWatch.disconnect();
      window.removeEventListener("resize", onResize);
      still.removeEventListener("change", run);
      sk.destroy();
      sky.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the scene is rebuilt only when the tree itself changes
  }, [nodesKey]);

  // The page (or the whole map) changed: the camera flies there.
  useEffect(() => {
    const s = sky.current;
    if (!s) return;
    document.documentElement.dataset.galaxyMap = map ? "open" : "closed";
    s.setView(viewFor(focusIndex, map), !reduced());
    if (reduced()) s.frame(performance.now(), true);
  }, [focusIndex, map, nodesKey]);

  useEffect(() => {
    sky.current?.setHover(hover);
  }, [hover]);

  // The window changes size: the planet keeps its place beside the page.
  useEffect(() => {
    const onResize = () => sky.current?.setView(viewFor(focusIndex, map), false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [focusIndex, map]);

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
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 block h-dvh w-screen print:hidden" />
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
 * The galaxy without its page planets (the sign-in page): the sun in its ring on the end side of the screen, the
 * reference's ringed sky round it, the motes drifting past. Decoration only.
 */
export function GalaxyBackdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
    let s: Sky | null = null;
    try {
      s = createSky(el, { stars: coarse ? 60000 : 160000, maxDpr: coarse ? 1.5 : 2, nodes: SUN_ONLY });
    } catch {
      s = null;
    }
    if (!s) return;
    const sk = s;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const view = (): SkyView => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const rtl = document.documentElement.dir === "rtl";
      // Beside the sign-in form on a wide screen (on its end side), above it on a phone.
      const area = w >= 1024 ? { x: rtl ? 0 : w / 2, y: 0, w: w / 2, h } : { x: 0, y: 0, w, h: h * 0.5 };
      return { focus: 0, whole: true, area, screen: { w, h }, distance: 8 };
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
    return () => {
      cancelAnimationFrame(raf);
      themeWatch.disconnect();
      window.removeEventListener("resize", onResize);
      still.removeEventListener("change", run);
      sk.destroy();
    };
  }, []);
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 block h-dvh w-screen" />;
}
