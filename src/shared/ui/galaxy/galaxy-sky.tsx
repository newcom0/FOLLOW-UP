"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/shared/lib/utils";
import type { Rgb, Sky, SkyColors, SkyNode, SkyView } from "./scene";
import { FlatDisc, toneOf, useGalaxyFlat } from "./flat";
import { pickMoon, setMoonsHomeless, useMoons, type MoonCard } from "./moons";
import { createPace, keepLevel, keptLevel, LEVELS } from "./pace";
import { avatarClass } from "../tones";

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
  /** Where the planet sits while its page is open: on the start side, the end side, or on top (the page fills the rest). */
  stage?: GalaxyStage;
}

/** Where a planet sits beside its page (every planet has its own: the page moves round the screen as you travel). */
/** Where a page's planet sits beside it: a column on the start or end side, the top, or "free": the page is mostly
 * sky (the chat), the galaxy takes the screen except what the page keeps (its moons' `reserve`). */
export type GalaxyStage = "start" | "end" | "top" | "free";

// What the page on screen keeps for itself on a "free" stage (CSS px from each side), from its moons.
let reserveNow: { start: number; end: number; top: number; bottom?: number } | null = null;
// A page whose moons are the page itself keeps only the top bar and its buttons at the bottom.
const FILL = { start: 40, end: 40, top: 96, bottom: 110 };
// The page on screen has moons: on a "free" stage the camera frames only its planet and them.
let moonsNow = false;
// The page wants its planet zoomed in on a tall band above it (moons.ts `hero`).
let heroNow = false;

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
  if (stage === "top") return { x: 0, y: 70, w, h: Math.round(h * (heroNow ? 0.5 : 0.3)) - 70 };
  if (stage === "free") {
    const r = reserveNow ?? { start: 0, end: 0, top: 70 };
    const rtl = document.documentElement.dir === "rtl";
    const left = rtl ? r.end : r.start;
    const right = rtl ? r.start : r.end;
    return { x: left, y: r.top, w: Math.max(200, w - left - right), h: Math.max(200, h - r.top - (r.bottom ?? 20)) };
  }
  const rtl = document.documentElement.dir === "rtl";
  const onRight = (stage === "start") === rtl;
  return { x: onRight ? w - a.width : 0, y: 0, w: a.width, h };
}

// The part of the screen the planet and its links fit into: its own place beside its page, or the whole screen for
// the map.
function viewFor(i: number, whole: boolean, stage: GalaxyStage): SkyView {
  const w = pageW();
  const h = window.innerHeight;
  const screen = { w, h };
  if (whole) return { focus: i, whole: true, area: { x: 0, y: 60, w, h: h - 140 }, screen };
  return { focus: i, whole: false, area: areaFor(stage, w, h), screen, tight: moonsNow && (stage === "free" || (heroNow && stage === "top")) };
}

/** The map in 2D (flat.tsx): the map holds still (Yasser, 19 December 2026: "make the 2D static, and I can't move the
 * screen"): no sway, no flights, no turning or zooming with the mouse. The light along the links still runs (21 December:
 * "why the light stopped? in 2D"). */
const flatNow = () => typeof document !== "undefined" && document.documentElement.hasAttribute("data-gx-flat");
// "Reduce motion" alone: then nothing draws by itself, and each change draws one still frame.
const motionOff = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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

/** May a press here turn the galaxy? On the map anywhere but a button; on a page only its empty space, by mouse. */
function mayTurn(e: PointerEvent) {
  if (e.button !== 0) return false;
  const t = e.target instanceof Element ? e.target : null;
  if (!t || t.closest(OWN)) return false;
  if (document.documentElement.dataset.galaxyMap === "open") return true;
  if (e.pointerType !== "mouse") return false;
  // On a page only its truly empty space: the page lets presses there fall through to the background itself, so
  // anything that takes a press of its own (a card, a drag handle, words) never starts a turn.
  return t === document.body || t === document.documentElement;
}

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
  const focusRef = useRef<{ i: number; map: boolean; stage: GalaxyStage; owner: number }>({ i: 0, map: false, stage: "start", owner: 0 });
  const links = useRef<(HTMLElement | null)[]>([]);
  // The page's own things round its planet (moons.ts), and their links.
  // Moons only on a wide screen: on a phone the page's own list sits right under the little galaxy.
  const wideSky = useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(min-width: 768px)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 768px)").matches,
    () => false,
  );
  const allMoons = useMoons();
  // A page with no planet of its own on this person's map (Quick actions for a project manager) shows no moons: they
  // would hang off the sun, on top of the pages' planets and their names.
  const hasHome = items.some((it) => it.key === activeKey);
  const moons = wideSky && hasHome ? allMoons : null;
  // ...and the page hears it, to show its own list instead (useMoonsHomeless).
  useEffect(() => setMoonsHomeless(wideSky && !hasHome), [wideSky, hasHome]);
  const moonLinks = useRef<(HTMLElement | null)[]>([]);
  const moonsRef = useRef(moons);
  const [hover, setHover] = useState(-1);
  const hoverRef = useRef(-1);
  // 2D or 3D (flat.tsx): the html carries the choice, for the scene and the circles alike.
  const [flat] = useGalaxyFlat();
  useEffect(() => {
    document.documentElement.toggleAttribute("data-gx-flat", flat);
  }, [flat]);
  const [flying, setFlying] = useState<string | null>(null);

  // The tree as the scene wants it: indexes, parents before children.
  const nodes = useMemo<SkyNode[]>(() => {
    const index = new Map(items.map((it, i) => [it.key, i]));
    return items.map((it) => ({ key: it.key, parent: it.parent == null ? null : (index.get(it.parent) ?? 0) }));
  }, [items]);
  const nodesKey = nodes.map((n) => `${n.key}:${n.parent}`).join("|");
  const focusIndex = Math.max(0, items.findIndex((it) => it.key === (flying ?? activeKey)));
  // The planet the site opened on, and whether the person has moved since (to another planet or the map): until then the
  // sky shows the page at once, with no flight in and no moons growing.
  const firstFocus = useRef(focusIndex);
  const movedRef = useRef(false);
  const stage: GalaxyStage = items[focusIndex]?.stage ?? "start";
  // The page on screen (its moons hang from its planet), even while flying away from it.
  const ownerIndex = Math.max(0, items.findIndex((it) => it.key === activeKey));

  // Which planets are next to the one in focus (its parent and children): their names always show.
  const near = useMemo(() => {
    const f = nodes[focusIndex];
    // The sun (the company, it opens the whole map) is always there too, on every page.
    const set = new Set<number>([focusIndex, 0]);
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
      const still = stillQuery();
      sk.setColors(readColors(el));
      sk.resize();
      // The first view: from the whole map, the camera flies in to the page you opened.
      sk.setView(viewFor(0, true, "start"), false);
  
      // A link moves only when its planet has moved at least 2 px: the slow idle sway leaves the buttons still (easier
      // to press, and steady for tests), while flights and turns still carry them along.
      // In 2D a circle is no nearer or further: its size stays within one small range whatever the camera does (the
      // 3D depth made one circle 192 px and its neighbour 28 px), the sun a little bigger than a page.
      // The page's width and what is shown, read once and not on every frame: asking for the width makes the browser
      // lay the page out there and then, and every attribute written makes it look for new styles.
      let width = pageW();
      const show = (a: HTMLElement, name: "show" | "edge", on: boolean) => {
        const v = on ? "true" : "false";
        if (a.dataset[name] !== v) a.dataset[name] = v;
      };
      const place = (a: HTMLElement, x: number, y: number, r: number, most = 30) => {
        if (document.documentElement.hasAttribute("data-gx-flat")) r = Math.min(r, most);
        const px = Number(a.dataset.px), py = Number(a.dataset.py), pr = Number(a.dataset.pr);
        if (a.dataset.px && Math.abs(px - x) < 2 && Math.abs(py - y) < 2 && Math.abs(pr - r) < 2) return;
        a.dataset.px = String(x);
        a.dataset.py = String(y);
        a.dataset.pr = String(r);
        a.style.transform = `translate(${x - r}px, ${y - r}px)`;
        a.style.setProperty("--r", `${r}px`);
      };
      // The nearer planet's button lies on top (Yasser: "sometimes when I press a planet it takes me to the other
      // one": a planet behind could catch the press where two overlap on the screen).
      const stack = (a: HTMLElement, depth: number, lift = 0) => {
        const z = String(depth > 0 ? Math.max(1, Math.round(5000 - depth * 100)) + lift : 0);
        if (a.style.zIndex !== z) a.style.zIndex = z;
      };
      // Every frame, each planet's link follows its planet.
      sk.onPlace = (pl) => {
        const f = focusRef.current;
        const area = areaFor(f.stage, width, window.innerHeight);
        const whole = document.documentElement.dataset.galaxyMap === "open";
        links.current.forEach((a, k) => {
          if (!a) return;
          let x = Math.round(pl[k * 4]), y = Math.round(pl[k * 4 + 1]), r = Math.round(Math.max(14, pl[k * 4 + 2]));
          const front = pl[k * 4 + 3] > 0;
          const inArea = whole || (x > area.x + 8 && x < area.x + area.w - 8 && y > area.y - 4 && y < area.y + area.h - 8);
          // The sun can be pressed from every page (Yasser: "make it clickable from every page"). When it is off the
          // screen or under the top bar, a small sun waits at the edge of the galaxy's part, on its side, and takes you home.
          let edge = false;
          if (k === 0 && !whole) {
            const W = width, H = window.innerHeight;
            const top = 82, pad = 26;
            const out = !front || x < pad || x > W - pad || y < top || y > H - pad;
            // Only half under the top bar: the press area moves onto the part you can see, with no second sun drawn.
            const peeking = front && x >= pad && x <= W - pad && y > top - r && y < top;
            if (out) {
              edge = !peeking;
              // It waits inside the galaxy's own part of the screen, never over the page's buttons.
              x = Math.min(Math.min(W, area.x + area.w) - pad, Math.max(Math.max(0, area.x) + pad, x));
              y = Math.min(Math.min(H, area.y + area.h) - pad, Math.max(Math.max(top, area.y + 10), y));
              if (!peeking) r = 16;
              else {
                // Over the sun's part below the bar.
                const bottom = Math.round(pl[k * 4 + 1]) + r;
                r = Math.max(14, Math.round((bottom - top) / 2));
                y = top + r;
              }
            }
          }
          place(a, x, y, r, k === 0 ? 34 : 30);
          stack(a, edge ? 1 : pl[k * 4 + 3]);
          show(a, "show", edge || (front && inArea) || (k === 0 && front && !whole));
          if (k === 0) show(a, "edge", edge);
        });
        const n = links.current.length;
        moonLinks.current.forEach((a, j) => {
          if (!a) return;
          const k = n + j;
          if (k * 4 + 3 >= pl.length) {
            show(a, "show", false);
            return;
          }
          const x = Math.round(pl[k * 4]), y = Math.round(pl[k * 4 + 1]), r = Math.round(Math.max(14, pl[k * 4 + 2] + 4));
          place(a, x, y, r, 28);
          // Near the top of the screen its card opens under it instead.
          const flip = y < 400 ? "true" : "false";
          if (a.dataset.flip !== flip) a.dataset.flip = flip;
          // The page's own moons sit in front of the map's planets (the camera looks at them), and the one under the
          // mouse above its neighbours.
          stack(a, pl[k * 4 + 3], 200 + (hoverRef.current === k ? 100 : 0));
          show(a, "show", pl[k * 4 + 3] > 0 && !whole);
        });
        // Each moon's name gets the room up to its nearest neighbour on about the same line, so two names never run
        // into each other (Ali's inbox: two notes side by side). The full name is in the card and the page.
        const spots = moonLinks.current.map((a, j) => (a && a.dataset.show === "true" ? [pl[(n + j) * 4], pl[(n + j) * 4 + 1]] : null));
        moonLinks.current.forEach((a, j) => {
          const me = spots[j];
          if (!a || !me) return;
          let gap = Infinity;
          spots.forEach((o, i) => {
            if (o && i !== j && Math.abs(o[1] - me[1]) < 40) gap = Math.min(gap, Math.abs(o[0] - me[0]));
          });
          const room = gap === Infinity ? "" : `${Math.round(Math.max(64, gap - 12))}px`;
          if (a.style.getPropertyValue("--room") !== room) a.style.setProperty("--room", room);
        });
      };
  
      let raf = 0;
      // A device that can't keep up draws less of the sky (pace.ts), so the page itself stays smooth.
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
        cancelAnimationFrame(raf);
        if (still.matches) drawStill();
        else raf = requestAnimationFrame(loop);
      };
      const onResize = () => {
        width = pageW();
        sk.resize();
        sk.setView(viewFor(focusRef.current.i, focusRef.current.map, focusRef.current.stage), false);
        if (still.matches) drawStill();
      };
      // The canvas's own size, not only the window's: a scrollbar coming or going changes it with no "resize" event,
      // and the picture was then squeezed 10 px off the planets' circles.
      const sized = new ResizeObserver(onResize);
      sized.observe(el);

      // The mouse turns the galaxy (Yasser: "make that I can rotate or move it with the mouse"): a drag from empty
      // space; the wheel zooms while the map is open; a double-click straightens it.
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
        if (document.documentElement.dataset.galaxyMap !== "open" || flatNow()) return;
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
        if (flatNow() || !mayTurn(e as PointerEvent)) return;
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
            sk.setView(viewFor(focusRef.current.i, focusRef.current.map, focusRef.current.stage), false);
          }
          run();
        } else if (still.matches) drawStill();
      });
      themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "data-tint", "style", "data-gx-flat"] });
      window.addEventListener("resize", onResize);
      still.addEventListener("change", run);
      run();
      const m = moonsRef.current;
      sk.setMoons(m ? focusRef.current.owner : -1, m?.moons.map((x) => ({ tone: x.tone ?? 0, key: x.key, look: x.look })) ?? [], !movedRef.current);
      // The camera starts on the page you opened (no flight in: the page and its planets are there at once; Lighthouse
      // counts the largest text when it shows). Moving to another planet flies.
      sk.setView(viewFor(focusRef.current.i, focusRef.current.map, focusRef.current.stage), !reduced() && movedRef.current);
      // Still (2D, "reduce motion"): nothing draws by itself, so draw the page's view now. Before, a page with no small
      // planets of its own (Reports, Audit, Admin, Inbox) kept the first frame: the whole map, over its table.
      if (still.matches) drawStill();
  
      return () => {
        cancelAnimationFrame(raf);
        themeWatch.disconnect();
        window.removeEventListener("resize", onResize);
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
    focusRef.current = { i: focusIndex, map, stage, owner: ownerIndex };
    // Before the scene is ready too: right after signing in the map is open from the first drawing, while the 3D scene
    // is still loading, and the page's styles and parts that read this would otherwise wait for the first move.
    document.documentElement.dataset.galaxyMap = map ? "open" : "closed";
    const s = sky.current;
    if (!s) return;
    if (focusIndex !== firstFocus.current || map) movedRef.current = true;
    s.setView(viewFor(focusIndex, map, stage), !reduced() && movedRef.current);
    if (motionOff()) s.frame(performance.now(), true);
  }, [focusIndex, map, nodesKey, stage, ownerIndex]);

  useEffect(() => {
    hoverRef.current = hover;
    sky.current?.setHover(hover);
  }, [hover]);

  // The page's moons came (or changed): they grow round its planet and the camera makes room for them.
  const moonsKey = moons ? moons.moons.map((m) => `${m.key}:${m.tone ?? 0}:${m.look ?? ""}`).join("|") + JSON.stringify(moons.reserve ?? null) + (moons.fill ? "+fill" : "") + (moons.hero ? "+hero" : "") : "";
  useEffect(() => {
    moonsRef.current = moons;
    reserveNow = moons?.reserve ?? (moons?.fill ? FILL : null);
    moonsNow = !!moons?.moons.length;
    heroNow = !!moons?.hero;
    focusRef.current.owner = ownerIndex;
    const s = sky.current;
    if (!s) return;
    // The opening page's planets are there at once; after a move they grow in one after another.
    s.setMoons(moons ? ownerIndex : -1, moons?.moons.map((x) => ({ tone: x.tone ?? 0, key: x.key, look: x.look })) ?? [], !movedRef.current);
    s.setView(viewFor(focusRef.current.i, focusRef.current.map, focusRef.current.stage), !reduced() && movedRef.current);
    if (motionOff()) s.frame(performance.now(), true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- moonsKey stands for the moons
  }, [moonsKey, ownerIndex]);

  // The window changes size: the planet keeps its place beside the page.
  useEffect(() => {
    const onResize = () => {
      sky.current?.setView(viewFor(focusIndex, map, stage), false);
      if (motionOff()) sky.current?.frame(performance.now(), true);
    };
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

  // A page under its planet (inside a project, Ratings): once you scroll into the page, the planets step back to a faint
  // glow, so they never sit over its numbers (Yasser, 17 December 2026). Back at the top they light up again.
  // On a phone every page is under its planets, so it is the same there (19 December 2026: they showed through the
  // CEO dashboard's words while scrolling).
  const underTop = !map && items.find((i) => i.key === activeKey)?.stage === "top";
  useEffect(() => {
    const root = document.documentElement;
    if (map) return;
    const narrow = window.matchMedia("(max-width: 767px)");
    const check = () => root.toggleAttribute("data-gx-low", (underTop || narrow.matches) && window.scrollY > Math.min(160, window.innerHeight * 0.16));
    check();
    window.addEventListener("scroll", check, { passive: true });
    narrow.addEventListener("change", check);
    return () => {
      window.removeEventListener("scroll", check);
      narrow.removeEventListener("change", check);
      root.removeAttribute("data-gx-low");
    };
  }, [map, underTop]);

  return (
    <>
      <div ref={canvas} aria-hidden="true" className="galaxy-canvas" />
      {/* One layer for the planets' and the moons' buttons, so they stack by depth across both lists. */}
      <div className="galaxy-links pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden">
      <nav aria-label={label} className="galaxy-nav" data-map={map ? "open" : "closed"}>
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
                  data-tone={toneOf(item.key, i)}
                  className="galaxy-planet"
                >
                  <FlatDisc k={item.href ? item.key : "sun"} />
                  <span className={cn("galaxy-name", named && "is-named")}>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {moons && moons.moons.length > 0 && (
        <nav aria-label={moons.label} className="galaxy-nav">
          <ul>
            {moons.moons.map((m, j) => (
              <li key={m.key}>
                <Link
                  ref={(el) => {
                    moonLinks.current[j] = el;
                  }}
                  href={m.href}
                  onClick={(e) => {
                    if (!moons.pick || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    const box = e.currentTarget.getBoundingClientRect();
                    if (pickMoon(m.key, { x: box.left + box.width / 2, y: box.top + box.height / 2 })) e.preventDefault();
                  }}
                  onMouseEnter={() => setHover(items.length + j)}
                  onMouseLeave={() => setHover((h) => (h === items.length + j ? -1 : h))}
                  onFocus={() => setHover(items.length + j)}
                  onBlur={() => setHover((h) => (h === items.length + j ? -1 : h))}
                  aria-current={m.active ? "page" : undefined}
                  aria-hidden={moons.quiet || undefined}
                  tabIndex={moons.quiet ? -1 : undefined}
                  data-show="false"
                  data-look={m.look ?? "planet"}
                  data-tone={m.tone ?? 0}
                  className="galaxy-planet is-moon"
                >
                  {m.look !== "avatar" && <FlatDisc k={activeKey} />}
                  {m.ring && (
                    // How far their work is done, as a ring round the picture (Performance; the number is in the note).
                    <svg aria-hidden="true" viewBox="0 0 100 100" className="galaxy-moon-ring" data-late={m.ring.late || undefined}>
                      <circle cx="50" cy="50" r="47" />
                      {m.ring.value > 0 && <circle cx="50" cy="50" r="47" pathLength={100} strokeDasharray={`${Math.min(100, Math.round(m.ring.value * 100))} 100`} className="is-done" />}
                    </svg>
                  )}
                  {m.look === "avatar" && m.face && (
                    // The person's round picture (Yasser, on Ratings: "show the people as avatars"), or their letter.
                    <span aria-hidden="true" className={cn("galaxy-moon-face", avatarClass(m.face.id))}>
                      {m.face.src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.face.src} alt="" draggable={false} loading="lazy" decoding="async" />
                      ) : (
                        m.face.letter
                      )}
                    </span>
                  )}
                  <span className="galaxy-name is-named">
                    <span className="galaxy-moon-title">
                      <span dir="auto" className="truncate">
                        {m.label}
                      </span>
                      {!!m.badge && <span className="galaxy-moon-count">{m.badge}</span>}
                    </span>
                    {m.note && (
                      <span dir="auto" className="galaxy-moon-note">
                        {m.note}
                      </span>
                    )}
                  </span>
                  {/* More about it on a small glass card above it, while the mouse is on it (said by the hint too). */}
                  {(m.card || !!m.lines?.length) && <MoonCardView label={m.label} card={m.card} lines={m.lines} />}
                  {m.hint && <span className="sr-only">{m.hint}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      </div>
    </>
  );
}

/** A moon's card: its kicker, name, chips, progress, numbers, rows and first words (or plain lines). */
function MoonCardView({ label, card, lines }: { label: string; card?: MoonCard; lines?: string[] }) {
  return (
    <span className="galaxy-moon-card" aria-hidden="true">
      {card?.kicker && (
        <span dir="auto" className="gmc-kicker">
          {card.kicker}
        </span>
      )}
      <strong dir="auto">{label}</strong>
      {!!card?.chips?.length && (
        <span className="gmc-chips">
          {card.chips.map((c) => (
            <span key={c.text} className="gmc-chip" data-tone={c.tone ?? "info"}>
              {c.text}
            </span>
          ))}
        </span>
      )}
      {card?.progress && (
        <span className="gmc-progress">
          <span className="gmc-progress-head">
            <span>{card.progress.label}</span>
            <span className="num">{Math.round(card.progress.value * 100)}%</span>
          </span>
          <span className="gmc-bar">
            <span style={{ inlineSize: `${Math.max(0, Math.min(1, card.progress.value)) * 100}%` }} />
            {card.progress.planned !== undefined && <i style={{ insetInlineStart: `${Math.max(0, Math.min(1, card.progress.planned)) * 100}%` }} />}
          </span>
        </span>
      )}
      {!!card?.stats?.length && (
        <span className="gmc-stats">
          {card.stats.map((x) => (
            <span key={x.label} data-tone={x.tone}>
              <b className="num">{x.value}</b>
              {x.label}
            </span>
          ))}
        </span>
      )}
      {!!card?.rows?.length && (
        <span className="gmc-rows">
          {card.rows.map((r) => (
            <span key={r.label} data-tone={r.tone}>
              <span>{r.label}</span>
              <span dir="auto">{r.value}</span>
            </span>
          ))}
        </span>
      )}
      {card?.text && (
        <span dir="auto" className="gmc-text">
          {card.text}
        </span>
      )}
      {!card &&
        lines?.map((l) => (
          <span key={l} dir="auto">
            {l}
          </span>
        ))}
    </span>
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
