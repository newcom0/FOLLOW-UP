"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Rgb, Sky, SkyColors, SkyNode, SkyView } from "./scene";
import { FlatDisc, toneOf, useGalaxyFlat } from "./flat";
import { createPace, keepLevel, keptLevel, LEVELS } from "./pace";

// w-full, not w-screen: 100vw counts the scrollbar, and the drawing then sat 10 px off the circles in right to left
// (Yasser, 21 December 2026: "the line between a page and another should be centred to the circles").
const CANVAS = "pointer-events-none fixed inset-0 -z-10 block h-dvh w-full print:hidden";
/** The page's width without the scrollbar: what the canvas and the planets' buttons share. */
const pageW = () => document.documentElement.clientWidth || window.innerWidth;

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

/** The camera over the whole map, or flown in to one planet (while its page opens). */
function viewFor(i: number, whole: boolean): SkyView {
  const w = pageW();
  const h = window.innerHeight;
  return { focus: i, whole, area: { x: 0, y: 60, w, h: h - 140 }, screen: { w, h } };
}

/** The map in 2D (flat.tsx): the map holds still (Yasser, 19 December 2026: "make the 2D static, and I can't move the
 * screen"): no sway, no flights, no turning or zooming with the mouse. The light along the links still runs (21 December:
 * "why the light stopped? in 2D"). */
const flatNow = () => typeof document !== "undefined" && document.documentElement.hasAttribute("data-gx-flat");
const reduced = () => typeof window !== "undefined" && (window.matchMedia("(prefers-reduced-motion: reduce)").matches || flatNow());

/** "Reduce motion": the sky draws still frames instead of moving. Listens like a media query. */
function stillQuery() {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  return {
    get matches() {
      return media.matches;
    },
    addEventListener: (type: "change", fn: () => void) => media.addEventListener(type, fn),
    removeEventListener: (type: "change", fn: () => void) => media.removeEventListener(type, fn),
  };
}

// Things a press keeps for itself on the map: the galaxy is turned only from its empty space.
const OWN = "a:not(.galaxy-planet), button, input, textarea, select, label, summary, dialog, video, audio, [contenteditable], [role='dialog'], [role='menu'], [role='listbox'], [role='slider'], [draggable='true']";
const mapOpen = () => document.documentElement.dataset.galaxyMap === "open";

/** May a press here turn the galaxy? Only on the open map, anywhere but a button. */
function mayTurn(e: PointerEvent | MouseEvent) {
  if (e.button !== 0 || !mapOpen()) return false;
  const t = e.target instanceof Element ? e.target : null;
  return !!t && !t.closest(OWN);
}

/** How long the sky stays while the page comes in over it, before it stops drawing (.galaxy-canvas fades in this time). */
const LEAVE_MS = 520;

/**
 * The galaxy map (Yasser, 17 December 2026): every page is a named planet joined to the sun in the middle. Pressing one
 * flies the camera to it and opens its page. Each planet is a real link (keyboard, screen readers, a new tab with Ctrl),
 * placed over the drawing every frame.
 *
 * Since 22 December 2026 the map is a place of its own, not the ground under every page (Yasser: "when I enter a page it
 * doesn't feel right… not practical"): the pages have the side menu (shared/shell/side-menu.tsx) and a still night
 * behind them. So the 3D scene is made the first time the map opens, and draws nothing while a page is on the screen.
 */
export function GalaxySky({
  items,
  activeKey,
  map,
  onMap,
  label,
}: {
  items: GalaxyItem[];
  /** The page you are on (its planet is marked). */
  activeKey: string | undefined;
  /** The map is open (over the page). */
  map: boolean;
  /** Opens (true) or closes (false) the map. */
  onMap: (open: boolean) => void;
  /** The name of the list of planets, for screen readers ("Main menu"). */
  label: string;
}) {
  const router = useRouter();
  const canvas = useRef<HTMLDivElement>(null);
  const sky = useRef<Sky | null>(null);
  const links = useRef<(HTMLElement | null)[]>([]);
  const [hover, setHover] = useState(-1);
  const [flying, setFlying] = useState<string | null>(null);
  // Made the first time the map opens; kept after that, so opening it again is instant.
  const [wanted, setWanted] = useState(map);
  if (map && !wanted) setWanted(true);
  // 2D or 3D (flat.tsx): the html carries the choice, for the scene and the circles alike.
  const [flat] = useGalaxyFlat();
  useEffect(() => {
    document.documentElement.toggleAttribute("data-gx-flat", flat);
  }, [flat]);

  // The tree as the scene wants it: indexes, parents before children.
  const nodes = useMemo<SkyNode[]>(() => {
    const index = new Map(items.map((it, i) => [it.key, i]));
    return items.map((it) => ({ key: it.key, parent: it.parent == null ? null : (index.get(it.parent) ?? 0) }));
  }, [items]);
  const nodesKey = nodes.map((n) => `${n.key}:${n.parent}`).join("|");
  const here = Math.max(0, items.findIndex((it) => it.key === activeKey));
  const focus = Math.max(0, items.findIndex((it) => it.key === (flying ?? activeKey)));
  // What the scene should show when it arrives (it loads after the page).
  const view = useRef({ i: focus, whole: true, map });
  const drive = useRef<{ run: () => void; rest: () => void } | null>(null);

  // The scene: made once per tree.
  useEffect(() => {
    const host = canvas.current;
    if (!host || !wanted) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
    // Runs a scene: places the planet links every frame, follows the theme and the window, and takes it all down.
    const start = (sk: Sky, el: HTMLCanvasElement) => {
      sky.current = sk;
      const still = stillQuery();
      sk.setColors(readColors(el));
      sk.resize();
      sk.setView(viewFor(view.current.i, view.current.whole), false);

      // A link moves only when its planet has moved at least 2 px: the slow idle sway leaves the buttons still (easier
      // to press, and steady for tests), while flights and turns still carry them along. In 2D a circle's size stays
      // within one small range whatever the camera does, the sun a little bigger than a page.
      const place = (a: HTMLElement, x: number, y: number, r: number, most: number) => {
        if (flatNow()) r = Math.min(r, most);
        const px = Number(a.dataset.px), py = Number(a.dataset.py), pr = Number(a.dataset.pr);
        if (a.dataset.px && Math.abs(px - x) < 2 && Math.abs(py - y) < 2 && Math.abs(pr - r) < 2) return;
        a.dataset.px = String(x);
        a.dataset.py = String(y);
        a.dataset.pr = String(r);
        a.style.transform = `translate(${x - r}px, ${y - r}px)`;
        a.style.setProperty("--r", `${r}px`);
      };
      sk.onPlace = (pl) => {
        links.current.forEach((a, k) => {
          if (!a) return;
          const depth = pl[k * 4 + 3];
          place(a, Math.round(pl[k * 4]), Math.round(pl[k * 4 + 1]), Math.round(Math.max(14, pl[k * 4 + 2])), k === 0 ? 34 : 30);
          // The nearer planet's button lies on top: a planet behind could catch the press where two overlap.
          const z = String(depth > 0 ? Math.max(1, Math.round(5000 - depth * 100)) : 0);
          if (a.style.zIndex !== z) a.style.zIndex = z;
          const shown = depth > 0 ? "true" : "false";
          if (a.dataset.show !== shown) a.dataset.show = shown;
        });
      };

      let raf = 0;
      let leave = 0;
      // A device that can't keep up draws less of the sky (pace.ts).
      const pace = createPace(keptLevel());
      if (pace.level) sk.setLevel(LEVELS[pace.level]);
      const loop = (now: number) => {
        const p = pace.next(now, sk.busy());
        if (p.changed) {
          keepLevel(pace.level);
          sk.setLevel(LEVELS[pace.level]);
        }
        if (p.draw) sk.frame(now);
        raf = requestAnimationFrame(loop);
      };
      const drawStill = () => sk.frame(performance.now(), true);
      const run = () => {
        clearTimeout(leave);
        cancelAnimationFrame(raf);
        if (!view.current.map) return;
        if (still.matches) drawStill();
        else raf = requestAnimationFrame(loop);
      };
      // The page is here: the sky fades under it, then nothing is drawn at all until the map opens again.
      const rest = () => {
        clearTimeout(leave);
        leave = window.setTimeout(() => cancelAnimationFrame(raf), LEAVE_MS);
      };
      drive.current = { run, rest };
      const onResize = () => {
        sk.resize();
        sk.setView(viewFor(view.current.i, view.current.whole), false);
        if (still.matches && view.current.map) drawStill();
      };
      // The canvas's own size, not only the window's: a scrollbar coming or going changes it with no "resize" event,
      // and the picture was then squeezed 10 px off the planets' circles.
      const sized = new ResizeObserver(onResize);
      sized.observe(el);

      // The mouse turns the galaxy (Yasser: "make that I can rotate or move it with the mouse"): a drag from empty
      // space; the wheel zooms; a double-click straightens it.
      let drag: { x: number; y: number; moved: boolean } | null = null;
      const onDown = (e: PointerEvent) => {
        if (flatNow() || !mayTurn(e)) return;
        drag = { x: e.clientX, y: e.clientY, moved: false };
      };
      const onMove = (e: PointerEvent) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 6) return;
        if (!drag.moved) {
          drag.moved = true;
          document.documentElement.classList.add("gx-turning");
          window.getSelection()?.removeAllRanges();
        }
        drag.x = e.clientX;
        drag.y = e.clientY;
        sk.turn(dx, dy, true);
        if (still.matches) drawStill();
      };
      const onUp = () => {
        if (!drag) return;
        if (drag.moved) {
          sk.turn(0, 0, false);
          document.documentElement.classList.remove("gx-turning");
          // The click that ends a drag opens nothing.
          const swallow = (c: MouseEvent) => {
            c.preventDefault();
            c.stopPropagation();
          };
          window.addEventListener("click", swallow, { capture: true, once: true });
          setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
        }
        drag = null;
      };
      const onWheel = (e: WheelEvent) => {
        if (!mapOpen() || flatNow()) return;
        // A wheel over a window, a menu or a list scrolls that (Yasser, 19 December 2026: the themes window zoomed the
        // sky instead of scrolling); and while a window is open the sky behind it stays still.
        const t = e.target instanceof Element ? e.target : null;
        if (t?.closest("dialog, [role='dialog'], [role='menu'], [role='listbox']")) return;
        if (document.querySelector("dialog[open], [aria-modal='true']")) return;
        e.preventDefault();
        sk.zoom(e.deltaY);
        if (still.matches) drawStill();
      };
      const onDbl = (e: MouseEvent) => {
        if (flatNow() || !mayTurn(e)) return;
        sk.straighten();
        if (still.matches) drawStill();
      };
      window.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      window.addEventListener("wheel", onWheel, { passive: false });
      window.addEventListener("dblclick", onDbl);
      let wasFlat = flatNow();
      sk.setFlat(wasFlat);
      const themeWatch = new MutationObserver(() => {
        sk.setColors(readColors(el));
        sk.setFlat(flatNow());
        if (flatNow() !== wasFlat) {
          // Into 2D: straight and still at once; back to 3D: moving again.
          wasFlat = flatNow();
          if (wasFlat) {
            sk.straighten();
            sk.setView(viewFor(view.current.i, view.current.whole), false);
          }
          run();
        } else if (still.matches && view.current.map) drawStill();
      });
      themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "data-tint", "style", "data-gx-flat"] });
      still.addEventListener("change", run);
      run();

      return () => {
        clearTimeout(leave);
        cancelAnimationFrame(raf);
        drive.current = null;
        themeWatch.disconnect();
        sized.disconnect();
        still.removeEventListener("change", run);
        window.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        window.removeEventListener("wheel", onWheel);
        window.removeEventListener("dblclick", onDbl);
        document.documentElement.classList.remove("gx-turning");
        sk.destroy();
        el.remove();
        sky.current = null;
      };
    };

    let stop: (() => void) | null = null;
    let gone = false;
    makeSky(host, nodes, { stars: coarse ? 70000 : 200000, maxDpr: coarse ? 1.5 : 2 }).then((made) => {
      if (!made) {
        // No 3D here: the page and its side menu, instead of an empty map.
        if (!gone) onMap(false);
        return;
      }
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
  }, [nodesKey, wanted]);

  // The map opens (all of it), a planet is pressed (the camera flies in), or the page takes over (the sky rests).
  useEffect(() => {
    const opening = map && !view.current.map;
    const whole = !flying;
    view.current = { i: focus, whole, map };
    // Before the scene is ready too: the page's styles and parts read this.
    document.documentElement.dataset.galaxyMap = map ? "open" : "closed";
    if (!map) {
      drive.current?.rest();
      return;
    }
    sky.current?.setView(viewFor(focus, whole), !opening && !reduced());
    drive.current?.run();
  }, [focus, map, flying, nodesKey]);

  useEffect(() => {
    sky.current?.setHover(hover);
  }, [hover]);

  // Escape closes the map.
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
    // The sun is the way back to the page you came from.
    if (!item.href) return onMap(false);
    const href = item.href;
    setFlying(item.key);
    // The page is asked for at once and shows as the flight ends.
    router.prefetch(href);
    const done = () => {
      setFlying(null);
      onMap(false);
      router.push(href);
    };
    if (reduced()) done();
    else window.setTimeout(done, 480);
  };

  return (
    <>
      <div ref={canvas} aria-hidden="true" className="galaxy-canvas" />
      {map && (
        <nav aria-label={label} className="galaxy-links galaxy-nav pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden">
          <ul>
            {items.map((item, i) => (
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
                  aria-current={i === here && item.href ? "page" : undefined}
                  data-show="false"
                  data-here={i === focus ? "true" : undefined}
                  data-sun={item.href ? undefined : "true"}
                  data-tone={toneOf(item.key, i)}
                  className="galaxy-planet"
                >
                  <FlatDisc k={item.href ? item.key : "sun"} />
                  <span className="galaxy-name is-named">{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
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
 * form (above it on a phone), the stars bent round it. Decoration only (shared/ui/galaxy/black-hole.ts).
 */
export function GalaxyBackdrop() {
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
      const made = createBlackHole(el, { maxDpr: coarse ? 1.25 : 1.75 });
      if (!made) {
        el.remove();
        return;
      }
      const bh = made;
      const still = stillQuery();
      const colors = () => {
        const c = readColors(el);
        const mix = (p: Rgb, q: Rgb, t: number): Rgb => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
        bh.setColors({ bg: c.bg, hot: mix([1, 1, 1], c.flameA, 0.3), warm: c.twinkle, cool: mix(c.mid, c.core, 0.35) });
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
      const onResize = () => {
        place();
        if (still.matches) bh.frame(performance.now());
      };
      let wasFlat = flatNow();
      const themeWatch = new MutationObserver(() => {
        colors();
        place();
        if (flatNow() !== wasFlat) {
          wasFlat = flatNow();
          run();
        } else if (still.matches) bh.frame(performance.now());
      });
      themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "data-tint", "dir", "data-gx-flat"] });
      window.addEventListener("resize", onResize);
      still.addEventListener("change", run);
      run();
      stop = () => {
        cancelAnimationFrame(raf);
        themeWatch.disconnect();
        window.removeEventListener("resize", onResize);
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
