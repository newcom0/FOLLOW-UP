// What moves on the Nodes map: where every circle is this moment, the sticky arms between them, and the camera. Plain
// code without React (node-map.tsx draws the circles as real links and hands them over here), so a frame costs no
// drawing of the page: it only writes each circle's place and repaints one canvas. Nothing runs once all is still.
import { isMapWorld, isStill, isWorld, type Look } from "@/shared/lib/look";
import { DRESS, FREE, type Dress, type Knot, type Layer, type Orb } from "./dress";
import type { FreeMap, Room } from "./free-map";
import type { Seen } from "@/shared/space/flight";
import { beside, bottomOf, corner, dots, fan, leftOf, plan, rightOf, round, shapeFor, SHEET_W, topOf, type Field, type Place, type Rect, type Shape, type Way } from "./layout";
import { armOf, DOTS, dotAt, look, mover, rest, ringAt, step, type Eye, type Mover } from "./motion";

/** hub: the open node in the middle. past: an open node behind it. leaf: what the hub holds. dot: what a past one holds. */
export type Role = "hub" | "past" | "leaf" | "dot";

/** One circle of the map. */
export interface Twig {
  /** Its keys from the root on, joined with "/". */
  path: string;
  parent: string | null;
  role: Role;
  weight: number;
  /** Its arm: black, grey (finished) or a dashed line (something to add). */
  arm: "ink" | "soft" | "dash";
  /** Finished: also while it is the open one, whose arm is black. */
  done?: boolean;
  /** Which of a world's six colours it takes (none for the person in the middle): see TONES. */
  tone?: number;
  /** At home it is a main circle of its own: beside the ring, in a smaller one, with what it holds round it. */
  second?: boolean;
  /** That one stands at the left of the ring, not at the right. */
  left?: boolean;
  /** One of the small circles that a circle of the open node shows beside it. */
  kid?: boolean;
  /** Pulled by hand, it may be let go on the one beside it that `takes` it (a task on "Completed tasks"). */
  goes?: boolean;
  takes?: boolean;
  /** One of several that do (a folder); in space only the one without this does. */
  holds?: boolean;
  /** One of the first ones, which stand together in a row on top (a person's priority projects). */
  top?: boolean;
}
/** How many colours the circles of a world take in turn (app/worlds.css). */
export const TONES = 6;

/** What is drawn now; parents come before what they hold. */
export interface Scene {
  twigs: Twig[];
  /** The window open on the hub: beside it, or a whole page (then only the way back is seen). */
  panel: "side" | "page" | null;
  /** On a phone: that window is let down to its title. */
  low: boolean;
  /** A form stands beside one of the circles: it gets a strip of the screen like a window. */
  form: boolean;
  loading: boolean;
  /** Arabic: the reading side is the right. */
  mirror: boolean;
  /** Circles with nothing in them are small. */
  plain: boolean;
  /** The ones without small circles beside them stand nearer (layout.ts, stack()). */
  loose?: boolean;
}

export interface Body {
  twig: Twig;
  m: Mover;
  /** Where it is on the map. */
  x: number;
  y: number;
  /** Its size this moment. */
  size: number;
  /** What the page was last told: its place (its element) and its growth (its disc, and its words beside that). */
  told?: { el: HTMLElement; disc: HTMLElement | null; at: string; g: string };
  /** Going back into the one it came out of; gone at this time. */
  ends?: number;
  /** In a world where they are planets in space (free-map.ts): how much of it is there, how far away it is, its place in
      that space, how the camera sees it, and what the graphics card is told. */
  show: number;
  deep: number;
  world?: { ball: number[]; size: number };
  seen?: Seen;
  /** The open one, down on it: it is the ground under us, and no circle. */
  below?: boolean;
  held?: boolean;
  /** So far down (0 to 1) the ground covers its circle. */
  sunk?: number;
  orb?: Orb;
}
const LAID = { deep: 1, show: 1 };
const NOWHERE: Seen = { x: 0, y: 0, r: 0, far: 9, at: [0, 0, -9], ahead: false };

const SHEET_H = 480;
/** What a window that is let down still takes of the bottom. */
const LOW = 76;
/** The space between a window and the edge of the map. */
const RIM = 14;
/** The room between the edge of the map and the node you came from, and how big the open ones are. */
const EDGE = 84;
const PAST = { wide: 32, small: 25 };
const PAGE_HUB = 38;
const GONE_MS = 420;
/** In a world the lines go on moving (lights, trains) until nobody has touched the page for this long. */
const LIVELY_MS = 120_000;
const NEAREST = 1.9;
const FARTHEST = 0.42;
/** A finger over so much of the map's height goes from one planet to the next. */
const SWIPE = 0.5;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const between = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** Only what changed: writing the same again makes the browser work its styles out again. */
const mark = (el: HTMLElement | undefined, name: "kid" | "up", value: string) => el && el.dataset[name] !== value && (el.dataset[name] = value);

export class MapEngine {
  private bodies = new Map<string, Body>();
  private scene: Scene | null = null;
  private eye: Eye = { x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0 };
  /** Where the camera belongs, and what the person moved it by. */
  private base = { x: 0, y: 0, z: 1 };
  private user = { x: 0, y: 0, z: 1 };
  private size = { w: 0, h: 0 };
  /** How large the map's box is, told by the browser when it changes: asking for it just after React has written the
      page makes the browser lay the whole page out at once, and again after the circles are placed. */
  private room_: { w: number; h: number } | null = null;
  private ring = 0;
  /** The other main circles at home by their path, and how large the ring of each is (its middle is where that circle is now). */
  private others = new Map<string, number>();
  private othersWas = new Map<string, { x: number; y: number; r: number }>();
  private ringPart = 0;
  private clock = 0;
  private raf = 0;
  private last = 0;
  private busyUntil = 0;
  private loadFrom = 0;
  private key = "";
  private drawn = "";
  private quietAt = 0;
  private seen = false;
  private ties = new Map<string, Element>();
  /** Where the windows and forms stand on the screen in this frame. */
  private rects = new Map<Element, DOMRect>();
  private ink = "#211d1e";
  private soft = "#cfcece";
  private inkedAt = 0;
  /** The world that is worn (app/world-*.css): how it draws the lines, its colours, and its own clock. */
  private world_: Look | "" = "";
  private dress: Dress | null = null;
  /** In a world whose circles stand free in space: where they are, and the canvas on which the graphics card draws them. */
  private free: FreeMap | null = null;
  private layer: Layer | null = null;
  private layerOn: HTMLCanvasElement | null = null;
  private making = false;
  /** That world's file did not come: the usual map is shown. */
  private lost = false;
  private tones: string[] = [];
  private beat = 30;
  private still = false;
  private touched = performance.now();
  /** Which way round a corner each line goes, for where its circles belong. */
  private bends = new Map<string, number>();
  private restyled: MutationObserver;
  private stop = new AbortController();
  private sized: ResizeObserver;

  constructor(
    private box: HTMLElement,
    private world: HTMLElement,
    private canvas: HTMLCanvasElement,
    /** The page's element of a circle. */
    private el: (path: string) => HTMLElement | undefined,
    /** The person moved the map away from where it belongs, or it is back. */
    private onAway: (away: boolean) => void,
    /** A circle was let go on the one that takes it; it waits there until it goes in or `back()` is called. */
    private onDrop: (path: string, back: () => void, on: string) => void,
    /** In free space: the path of the planet that the camera stands before; null on a usual map. */
    private onStop: (path: string | null) => void = () => {},
  ) {
    this.sized = new ResizeObserver(() => {
      const first = !this.room_;
      this.room_ = { w: box.clientWidth, h: box.clientHeight };
      const place = () => {
        if (this.scene && !this.stop.signal.aborted && (this.room_!.w !== this.size.w || this.room_!.h !== this.size.h)) this.show(this.scene);
      };
      // The browser has just laid the new map out: its circles are placed in the next picture, or a phone would do both
      // in one long step. Until then they are not seen (app/nodes.css).
      if (first) requestAnimationFrame(place);
      else place();
    });
    this.sized.observe(box);
    // Another theme was chosen.
    this.restyled = new MutationObserver(() => {
      this.inkedAt = 0;
      this.wake(60);
    });
    this.restyled.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look"] });
    this.listen();
  }

  destroy() {
    this.stop.abort();
    this.sized.disconnect();
    this.restyled.disconnect();
    this.undress();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** The strip that a form beside a node stands in, on the screen; null on a phone, where it is in the middle. */
  room(): { left: number; right: number } | null {
    const at = this.box.getBoundingClientRect();
    if (this.sheet(at.width, at.height)) return null;
    const w = this.formW(at.width);
    return this.box.dataset.side === "left" ? { left: at.left + RIM, right: at.left + RIM + w } : { left: at.right - RIM - w, right: at.right - RIM };
  }
  private formW = (w: number) => Math.min(512, w * 0.42);
  private sheet = (w: number, h: number) => w < SHEET_W && h >= SHEET_H;

  /** Finds every circle's size and place for what is open now, and where the camera belongs. */
  show(scene: Scene) {
    this.scene = scene;
    // Its size comes from the browser (`sized`): asking for it here would make the browser lay out the whole page at once.
    if (!this.room_) return;
    const { w, h } = this.room_;
    if (!w || !h) return;
    // The same circles again (a list was asked for once more in the background): nothing moves.
    const same = JSON.stringify([w, h, scene]);
    if (same === this.drawn) return;
    // A world without lines: its file has to be here first.
    if (!this.free && !this.lost && FREE.some((f) => f === document.documentElement.dataset.look)) return this.inks(performance.now());
    this.drawn = same;
    if (w !== this.size.w || h !== this.size.h) {
      this.size = { w, h };
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    const { twigs, panel, low, form, mirror } = scene;
    const chain = twigs.filter((t) => t.role === "hub" || t.role === "past");
    const heldBy = new Map<string, Twig[]>();
    for (const t of twigs) if (t.parent !== null) heldBy.set(t.parent, [...(heldBy.get(t.parent) ?? []), t]);
    const sheet = this.sheet(w, h);
    const down = sheet;
    this.box.toggleAttribute("data-over", sheet && !!panel && !low);
    // Let down, a phone's window only takes the bottom of the map.
    const floor = sheet && panel && low ? LOW : 0;
    const over = sheet && !!panel && !low;
    // A tablet held upright is laid out like a phone, only larger.
    const large = sheet ? Math.max(1, w / 540) : 1;
    // The way it grows: from the side of the home ring the first node stands on; on a phone always down.
    const first = chain[1] ? (heldBy.get(chain[0].path) ?? []).filter((t) => t.arm !== "dash").findIndex((t) => t.path === chain[1].path) : 0;
    const many = heldBy.get(chain[0]?.path ?? "")?.length ?? 1;
    // Another main circle opens to the side of the home it stands on.
    const side = chain[1]?.second ? (chain[1].left ? -1 : 1) : (first < many / 2 ? 1 : -1) * (mirror ? -1 : 1);
    const way: Way = down ? "down" : side > 0 ? "right" : "left";
    this.box.dataset.side = side > 0 ? "right" : "left";
    // The room the window takes. A whole page leaves the way back in sight when there is room for it.
    const strip = w >= 1180 ? EDGE + 136 : 62;
    const panelW = !panel || sheet ? 0 : panel === "page" ? w - strip - PAGE_HUB - 44 : between(w * 0.34, 350, 470);
    this.box.style.setProperty("--win-w", `${Math.round(panelW)}px`);
    const lane = panel !== "page" && form && !sheet ? Math.max(panelW, this.formW(w)) : panelW;
    const free = w - (lane ? lane + 26 : 0);
    if (this.free) {
      const at = this.box.getBoundingClientRect();
      const page = panel === "page" && !sheet;
      return this.showFree(scene, { w, h, screen: { w: window.innerWidth, h: window.innerHeight, left: at.left, top: at.top }, tall: sheet, side: side > 0 ? 1 : -1, mirror, lane: page ? 0 : lane ? lane + 26 : 0, floor, strip: page ? w - panelW - 26 : undefined, over });
    }
    const gap = down ? 116 : panel === "page" ? 136 : between(free * 0.2, 170, 290);

    // Where the open nodes stand: each one further on from the one it came out of.
    const hubs = chain.map(() => ({ x: 0, y: 0 }));
    for (let i = 1; i < chain.length; i++) {
      const held = (heldBy.get(chain[i - 1].path) ?? []).filter((t) => t.arm !== "dash");
      const at = held.findIndex((t) => t.path === chain[i].path);
      const lean = held.length > 1 ? (at / (held.length - 1) - 0.5) * 2 : 0;
      hubs[i] = down ? { x: hubs[i - 1].x + (mirror ? -1 : 1) * lean * 34, y: hubs[i - 1].y + gap } : { x: hubs[i - 1].x + side * gap, y: hubs[i - 1].y + (panel === "page" ? 0 : lean * 56) };
    }
    const end = chain.length - 1;
    const hub = hubs[end] ?? { x: 0, y: 0 };
    const open = chain[end];
    const home = end === 0;
    const others = home ? twigs.filter((t) => t.second && heldBy.has(t.path)) : [];
    const leaves = open ? (heldBy.get(open.path) ?? []).filter((t) => !others.includes(t)) : [];
    let shape: Shape = shapeFor(leaves.length, sheet || (!home && h < SHEET_H) ? Math.min(w, 639) : Math.max(700, free), home, scene.plain);
    let places: Place[] = [];
    const target = new Map<string, Place>();
    this.ring = 0;
    this.others.clear();
    if (home) for (const path of [...this.othersWas.keys()]) if (!others.some((t) => t.path === path)) this.othersWas.delete(path);
    if (home) {
      // On a low window the hub and its nodes are smaller, so all of it is on the screen.
      const k = shape.ring ? between(Math.min(w, h) / 640, 0.7, 1.12) : 1;
      if (k !== 1) shape = { ...shape, hub: shape.hub * k, base: Math.max(22, shape.base * k), arm: shape.arm * k };
      const made = plan(leaves.map((t) => t.weight), { w, h }, shape, mirror);
      places = made.places;
      this.ring = made.ring ?? 0;
      const z = Math.min(1, h / made.h);
      this.base = { x: 0, y: 0, z };
      if (others.length) this.base = this.beside(others.map((t) => ({ path: t.path, side: t.left ? -1 : 1, held: heldBy.get(t.path)! })), shape, target, z);
    } else {
      const topRoom = 40 + gap;
      const field: Field = down
        ? { x0: -w / large / 2, x1: w / large / 2, y0: -shape.hub, y1: Math.max(260, (h - floor) / large - topRoom - 10) }
        : side > 0
          ? { x0: -106, x1: Math.max(300, free - gap - EDGE - 16), y0: -(h / 2 - 8), y1: h / 2 - 8 }
          : { x0: -Math.max(300, free - gap - EDGE - 16), x1: 106, y0: -(h / 2 - 8), y1: h / 2 - 8 };
      const small = leaves.map((t) => heldBy.get(t.path) ?? []);
      places = fan(leaves.map((t) => t.weight), field, shape, way, { mirror, lane: (panel === "side" || form) && !sheet, top: leaves.findIndex((t) => !t.top) < 0 ? leaves.length : leaves.findIndex((t) => !t.top), kids: small.map((all) => all.length), loose: scene.loose }).places;
      small.forEach((all, i) => {
        const at = places[i];
        const stand = !all.length ? [] : down ? round(all.length, at) : beside(all.length, at.r, shape, side > 0 ? 1 : -1);
        stand.forEach((p, k) => {
          target.set(all[k].path, p);
          const el = this.el(all[k].path);
          mark(el, "kid", down ? "round" : way);
        });
      });
      const top = Math.min(-shape.hub, ...places.map((p) => topOf(p, shape))), bottom = Math.max(shape.hub, ...places.map((p) => bottomOf(p, shape)));
      if (down) {
        // The way back on top, the hub, and what it holds under it. A window from the bottom: the hub in what is left.
        const all = topRoom + bottom + 10;
        // Never so small that a name can't be read: the last ones are then a pull of the map away.
        const z = large * (over ? 1 : between((h - floor) / large / all, 0.88, 1));
        const hubY = over ? h * (panel === "page" ? 0.06 : 0.13) : topRoom * z;
        this.base = { x: hub.x, y: hub.y + (h / 2 - hubY) / z, z };
      } else if (panel === "page" && !sheet) {
        this.base = { x: hub.x + side * (w / 2 - strip), y: hub.y, z: 1 };
      } else {
        const reach = Math.max(shape.hub + 40, ...places.map((p) => (side > 0 ? rightOf(p, shape) : -leftOf(p, shape))));
        const back = gap + EDGE;
        const z = Math.min(1, Math.max(0.68, Math.min(free / (back + reach + 12), h / (bottom - top + 16))));
        const mid = top * z < -h / 2 + 6 || bottom * z > h / 2 - 6 ? (top + bottom) / 2 : 0;
        // In the middle of what the window leaves, and never so far that the way back is out of sight.
        this.base = { x: hub.x + side * ((reach - back) / 2 + (lane ? (lane + 26) / 2 / z : 0)), y: hub.y + mid, z };
      }
    }

    // Every circle's place, from the one it came out of.
    const small = sheet ? PAST.small : PAST.wide;
    chain.forEach((t, i) => {
      const from = i ? hubs[i - 1] : hubs[0];
      target.set(t.path, { x: hubs[i].x - from.x, y: hubs[i].y - from.y, r: i < end ? small : panel === "page" && !sheet ? PAGE_HUB : over ? 32 : shape.hub, up: false });
      if (i === end) return leaves.forEach((l, k) => target.set(l.path, places[k]));
      const held = (heldBy.get(t.path) ?? []).filter((x) => x.role === "dot");
      const ring = dots(held.length, small, way);
      held.forEach((x, k) => target.set(x.path, ring[k]));
      // Its name stands under its dots, or close under it when there are none below.
      this.el(t.path)?.style.setProperty("--under", ring.some((d) => d.y > 0 && Math.abs(d.x) < 30) ? "34px" : "7px");
    });
    this.box.style.setProperty("--label", `${shape.labelW}px`);

    // The ones already here go to their new place; new ones start inside their hub, one after another.
    const now = performance.now();
    const next = new Map<string, Body>();
    let born = 0;
    const early = this.bodies.size > 0;
    for (const twig of twigs) {
      const at = target.get(twig.path);
      if (!at) continue;
      const old = this.bodies.get(twig.path);
      const el = this.el(twig.path);
      el?.style.setProperty("--r", `${at.r}px`);
      mark(el, "up", String(at.up));
      if (old) {
        const m = old.m;
        // Its size goes from what it is to what it will be.
        if (m.r !== at.r) m.g = (m.g * m.r) / at.r;
        Object.assign(m, { hx: at.x, hy: at.y, r: at.r, held: false, goal: old.ends ? 1 : m.goal, wait: old.ends ? 0 : m.wait });
        if (old.twig.role !== twig.role) m.goal = 1;
        next.set(twig.path, { ...old, twig, ends: undefined });
      } else {
        const wait = twig.role === "leaf" ? (early ? (this.seen ? 0.12 : 0.3) : 0.42) + born++ * 0.03 : 0;
        const m = mover(at.x, at.y, at.r, wait);
        // An open node of an address opened directly is there at once; only what the last one holds shoots out.
        if (twig.role !== "leaf") Object.assign(m, { x: at.x, y: at.y });
        next.set(twig.path, { ...LAID, twig, m, x: 0, y: 0, size: at.r });
        if (el) delete el.dataset.out;
      }
    }
    // What is no longer open goes back into the one it came out of.
    for (const [path, b] of this.bodies) {
      if (next.has(path) || calm()) continue;
      const ends = b.ends ?? now + GONE_MS;
      if (ends <= now) continue;
      // Or into the one it was let go on.
      const into = this.dropped?.path === path ? next.get(this.dropped.on) : undefined;
      Object.assign(b.m, { hx: into?.m.hx ?? 0, hy: into?.m.hy ?? 0, goal: 0.2, wait: 0, held: false });
      next.set(path, { ...b, ends });
    }
    this.bodies = next;

    // Another node, or another window: the camera goes there. New numbers alone leave it where the person put it.
    const key = `${open?.path}|${panel}|${low}|${form}|${w}x${h}|${leaves.length}`;
    const elsewhere = key !== this.key;
    if (elsewhere) {
      this.user = { x: 0, y: 0, z: 1 };
      this.onAway(false);
      this.key = key;
    }
    if (!early) Object.assign(this.eye, this.base);
    if (scene.loading && !this.loadFrom) this.loadFrom = this.clock + 0.001;
    if (!scene.loading) this.loadFrom = 0;
    this.seen = !scene.loading;
    this.wake(1600);
  }

  /** The same in the galaxy: planets along a way through space (free-map.ts). */
  private fading = new WeakMap<HTMLElement, number>();
  private showFree(scene: Scene, room: Room) {
    const free = this.free!, still = calm(), open = scene.twigs.find((t) => t.role === "hub")!;
    const flies = free.lay(scene, room, this.bodies, still), next = new Map<string, Body>();
    for (const twig of scene.twigs) {
      const el = this.el(twig.path), at = free.rest(twig.path), old = this.bodies.get(twig.path);
      const m = old?.m ?? mover(0, 0, 1, 0);
      Object.assign(m, { hx: 0, hy: 0, r: at?.r ?? 1, held: false, goal: 1 }, (flies || still || !old) && { x: 0, y: 0, vx: 0, vy: 0, g: 1, gv: 0 });
      next.set(twig.path, { ...LAID, x: 0, y: 0, size: 0, ...old, twig, m, show: 0 });
      const circle = child(el);
      if (!el || !circle) continue;
      if (free.moon(twig.path)) el.dataset.kid = "round";
      // As large as it is at its stop: seen from there, that is its size for the page.
      if (at) el.style.setProperty("--r", `${at.r.toFixed(1)}px`);
      const tale = free.tale(twig.path);
      if (!tale) continue;
      const say = () => {
        el.style.setProperty("--say-x", `${Math.round(tale.left - room.w / 2)}px`);
        el.style.setProperty("--say-y", `${Math.round(tale.top - room.h / 2)}px`);
        el.style.setProperty("--say-w", `${Math.round(tale.width)}px`);
        if (tale.height) el.style.setProperty("--say-h", `${Math.round(tale.height)}px`);
        el.dataset.say = tale.way;
      };
      // Words that are being read go where they are; they come back at the new place when we have arrived.
      if (flies && el.dataset.near !== undefined) {
        delete el.dataset.near;
        this.fading.set(el, performance.now() + 340);
      }
      const wait = (this.fading.get(el) ?? 0) - performance.now();
      if (wait > 0) setTimeout(say, wait);
      else say();
    }
    this.bodies = next;
    this.dropped = null;
    this.key = `${open.path}|${scene.panel}`;
    this.base = { x: 0, y: 0, z: 1 };
    this.ring = 0;
    this.others.clear();
    this.names = null;
    this.seen = !scene.loading;
    this.wake(1600);
  }

  /** Puts the other main circles, with what they hold, beside the ring of the home; answers where the camera belongs then. */
  private beside(others: { path: string; side: 1 | -1; held: Twig[] }[], shape: Shape, target: Map<string, Place>, z: number) {
    const { w, h } = this.size;
    const own: Shape = { ...shape, hub: shape.hub * 0.84, base: shape.base * 0.94, labelH: 36 };
    let near = z, right = this.ring + 12, left = -right;
    for (const { path, side, held } of others) {
      const made = plan(held.map((t) => t.weight), { w: 4000, h: own.hub * 2 + 150 }, own);
      const r = made.ring ?? own.hub;
      const x = this.ring + between((w / z / 2 - this.ring - r * 2) * 0.5, 44, 110) + r;
      target.set(path, { x: x * side, y: 0, r: own.hub, up: false });
      held.forEach((t, i) => target.set(t.path, made.places[i]));
      this.others.set(path, r);
      if (side > 0) right = x + r + 12;
      else left = -(x + r + 12);
      near = Math.min(near, h / (r * 2 + 16));
    }
    // The person stays in the middle when there is room for all; else all are in sight, smaller only when they must be.
    near = Math.min(near, (w - 8) / (right - left));
    const half = w / 2 / near;
    return { x: Math.max(0, right - half) + Math.min(0, left + half), y: 0, z: near };
  }

  /** Under the mouse or the keyboard's focus a circle grows and says more. */
  grow(path: string, on: boolean) {
    const b = this.bodies.get(path);
    const el = this.el(path);
    if (!b || !el || (el.dataset.big === "true" && on)) return;
    b.m.goal = !on ? 1 : this.free ? (b.twig.kid || b.size < 60 ? 1.3 : 1.004) : this.others.has(path) ? 1.05 : b.twig.role === "leaf" ? 1.2 : b.twig.role === "dot" ? 1.9 : 1.08;
    if (on) el.dataset.big = "true";
    else delete el.dataset.big;
    this.wake(500);
  }

  /** Where a circle stands on the map's box once it is at rest, as big as it is under the mouse. */
  rectOf(path: string): Rect | null {
    const b = this.bodies.get(path);
    if (!b || b.ends) return null;
    if (this.free) {
      const at = this.free.rest(path);
      return at && { l: at.x + this.size.w / 2 - at.r, r: at.x + this.size.w / 2 + at.r, t: at.y + this.size.h / 2 - at.r, b: at.y + this.size.h / 2 + at.r };
    }
    let x = 0, y = 0;
    for (let at: Body | undefined = b; at; at = at.twig.parent === null ? undefined : this.bodies.get(at.twig.parent)) {
      x += at.m.hx;
      y += at.m.hy;
    }
    const eye = this.aim();
    const cx = (x - eye.x) * eye.z + this.size.w / 2, cy = (y - eye.y) * eye.z + this.size.h / 2;
    const r = b.m.r * Math.max(1, b.m.goal) * eye.z;
    return { l: cx - r, r: cx + r, t: cy - r, b: cy + r };
  }

  /** The window or form that belongs to a circle: an arm goes from it to there. */
  tie(path: string, to: Element | null) {
    if (to) this.ties.set(path, to);
    else this.ties.delete(path);
    this.wake(500);
  }

  /** In free space: to the stop of this one. */
  go(path: string) {
    if (this.free?.go(path)) this.wake(900);
  }

  /** Back to where the map belongs. */
  centre() {
    this.user = { x: 0, y: 0, z: 1 };
    this.onAway(false);
    this.wake(900);
  }

  /** Nearer or further, from the middle of the screen. */
  zoom(by: number) {
    this.zoomAt(by, this.size.w / 2, this.size.h / 2);
  }

  /** The nearest circle from this one towards a side (the arrow keys). */
  towards(path: string, dx: number, dy: number): string | null {
    const from = this.bodies.get(path);
    if (!from) return null;
    // On a way there is only on and back: down, or to the side one reads to.
    if (this.free) return this.free.beside(path, dy || (this.scene?.mirror ? -dx : dx));
    let best: string | null = null;
    let least = Infinity;
    for (const [p, b] of this.bodies) {
      if (p === path || b.ends || b.twig.role === "dot") continue;
      const x = b.x - from.x, y = b.y - from.y;
      const along = x * dx + y * dy;
      if (along <= 4) continue;
      const cost = along + Math.abs(x * dy - y * dx) * 2.2;
      if (cost < least) [least, best] = [cost, p];
    }
    return best;
  }

  /** The page's own colours. Asked again now and then: the page may put its design on just after the map is made. */
  private inks(now: number) {
    if (this.inkedAt && now - this.inkedAt < 300) return;
    this.inkedAt = now;
    const css = getComputedStyle(this.box);
    this.ink = css.getPropertyValue("--nd-ink").trim() || this.ink;
    this.soft = css.getPropertyValue("--nd-soft").trim() || this.soft;
    this.still = isStill();
    const look = (document.documentElement.dataset.look ?? "") as Look | "";
    if (look && isWorld(look)) this.tones = Array.from({ length: TONES }, (_, i) => css.getPropertyValue(`--t${i}`).trim());
    if (look === this.world_) return;
    this.world_ = look;
    this.undress();
    if (!look || !isMapWorld(look)) return;
    DRESS[look]().then(({ dress }) => {
      if (this.world_ !== look || this.stop.signal.aborted) return;
      this.dress = dress;
      if (dress.free) {
        this.free = dress.free();
        this.cover(dress);
        this.anew();
      }
      this.wake(60);
    }, () => {
      if (this.world_ !== look || this.stop.signal.aborted || !FREE.some((f) => f === look)) return;
      this.lost = true;
      this.anew();
    });
  }
  /** The canvas on which a world's graphics card draws the circles. */
  private cover(dress: Dress) {
    const on = Object.assign(document.createElement("canvas"), { className: "nd-globes", ariaHidden: "true" });
    this.layer = dress.layer?.(on) ?? null;
    if (this.free) this.free.grounds = this.layer?.landed ?? null;
    if (!this.layer) return;
    this.canvas.after((this.layerOn = on));
    // The computer slept, or needed the card for something else: until it is back the circles are drawn without it.
    on.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      if (this.layerOn === on) this.wake(60);
    });
    on.addEventListener("webglcontextrestored", () => {
      if (this.layerOn !== on) return;
      this.layer?.free();
      on.remove();
      this.layerOn = null;
      this.cover(dress);
      this.wake(60);
    });
  }
  private undress() {
    const was = this.free;
    this.dress = null;
    this.layer?.free();
    this.layerOn?.remove();
    this.layer = this.layerOn = this.free = null;
    this.making = this.lost = false;
    delete this.box.dataset.trip;
    this.stopAt = undefined;
    if (was && !this.stop.signal.aborted) {
      this.onStop(null);
      this.anew();
    }
  }
  /** All of it is laid out again: the world has another way to do that. */
  private anew() {
    const { scene } = this;
    this.bodies.clear();
    this.drawn = this.key = "";
    Object.assign(this.eye, { x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0 });
    for (const el of this.box.querySelectorAll<HTMLElement>(".nd-node")) {
      delete el.dataset.out;
      delete el.dataset.near;
      delete el.dataset.below;
      delete el.dataset.sunk;
      // Also where the last world put it: in space nothing stands beside another, and all it holds would be moved with it.
      for (const what of ["--say-x", "--say-y", "--say-w", "--say-h", "transform"]) el.style.removeProperty(what);
      for (const part of [child(el), child(child(el)), el.querySelector<HTMLElement>(":scope > .nd-circle > .nd-words")]) for (const what of ["opacity", "translate"]) part?.style.removeProperty(what);
    }
    if (scene) this.show(scene);
  }

  /** Something moves on the lines, whether or not a circle does. */
  private lively = (now: number) => !!this.dress && !this.still && this.scene?.panel !== "page" && now - this.touched < LIVELY_MS;

  /* ── Moving ── */

  private aim() {
    const z = between(this.base.z * this.user.z, FARTHEST, NEAREST);
    return { x: this.base.x + this.user.x, y: this.base.y + this.user.y, z };
  }

  private wake(ms: number) {
    this.busyUntil = Math.max(this.busyUntil, performance.now() + ms);
    if (calm()) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      rest([...this.bodies.values()].map((b) => b.m));
      Object.assign(this.eye, this.aim(), { vx: 0, vy: 0, vz: 0 });
      this.ringPart = 1;
      this.clock = 99;
      this.free?.step(0, false, true);
      delete this.box.dataset.trip;
      this.draw();
      // Its circles are still being made.
      if (this.making) this.raf = requestAnimationFrame(() => this.wake(0));
      return;
    }
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    // Only the lines move: half as many pictures are as smooth, for half of the work.
    if (this.quietAt && now < this.quietAt + 28) {
      this.raf = requestAnimationFrame(this.frame);
      return;
    }
    const dt = between((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    this.clock += dt;
    this.dt = dt;
    if (this.lively(now)) this.beat += dt;
    const groups = new Map<string | null, Mover[]>();
    for (const [path, b] of this.bodies) {
      if (b.ends && b.ends <= now) {
        this.bodies.delete(path);
        continue;
      }
      const g = groups.get(b.twig.parent);
      if (g) g.push(b.m);
      else groups.set(b.twig.parent, [b.m]);
    }
    let moves = false;
    for (const list of groups.values()) {
      step(list, dt);
      moves ||= list.some((m) => m.wait > 0 || m.held || Math.abs(m.vx) + Math.abs(m.vy) > 1.2 || Math.abs(m.gv) > 0.02);
    }
    const goes = look(this.eye, this.aim(), dt);
    if (this.free) {
      if (this.free.step(dt, this.lively(now))) moves = true;
      if (this.free.flies) this.box.dataset.trip = "true";
      else delete this.box.dataset.trip;
    }
    const wantRing = this.ring ? ringAt(this.clock) : 0;
    this.ringPart += (wantRing - this.ringPart) * (this.ring ? 1 : 0.25);
    this.draw();
    const lively = this.lively(now);
    this.quietAt = lively && !(this.free && moves) && !this.making && !goes && !this.scene?.loading && now > this.busyUntil && !this.fast(groups) ? now : 0;
    const on = moves || goes || lively || this.making || !!this.scene?.loading || now < this.busyUntil || (!this.ring && this.ringPart > 0.01);
    this.raf = on ? requestAnimationFrame(this.frame) : 0;
  };

  /** Is any circle on its way, or in someone's hand? */
  private fast = (groups: Map<string | null, Mover[]>) => [...groups.values()].some((l) => l.some((m) => m.wait > 0 || m.held || Math.abs(m.vx) + Math.abs(m.vy) > 14 || Math.abs(m.gv) > 0.05));

  /* ── Drawing ── */

  private draw() {
    const g = this.canvas.getContext("2d");
    const { w, h } = this.size;
    if (!g || !w) return;
    this.inks(performance.now());
    // First everything that is read from the page, then what is written: a read after a write makes the browser work
    // out the whole page's styles in the middle of the frame (60 ms of it on a weak laptop).
    this.lookUp();
    if (this.free) return this.drawFree(g, this.free);
    const { x: ex, y: ey, z } = this.eye;
    this.world.style.transform = `translate(${(-ex * z).toFixed(2)}px, ${(-ey * z).toFixed(2)}px) scale(${z.toFixed(4)})`;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (w / 2 - ex * z), dpr * (h / 2 - ey * z));

    const arms = { ink: new Path2D(), soft: new Path2D(), dash: new Path2D() };
    const loose = new Path2D();
    const { dress } = this;
    const lines: [Knot, Knot, Body][] = [];
    for (const b of this.bodies.values()) {
      const p = b.twig.parent === null ? undefined : this.bodies.get(b.twig.parent);
      const { m } = b;
      b.x = (p?.x ?? 0) + m.x;
      b.y = (p?.y ?? 0) + m.y;
      const d = Math.hypot(m.x, m.y);
      const far = Math.hypot(m.hx, m.hy);
      const born = b.twig.parent === null || b.ends ? 1 : m.wait > 0 ? 0 : Math.min(1, d / Math.max(1, far * 0.55));
      const grown = m.g * (0.3 + 0.7 * born);
      b.size = m.r * grown;
      const el = b.ends ? undefined : this.el(b.twig.path);
      if (el) {
        // Only what changed: its size is still nearly always, and writing it again costs as much as a new one.
        const at = `translate3d(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px, 0)`;
        const size = grown.toFixed(3);
        const disc = discOf(el);
        const told = b.told?.el === el ? b.told : undefined;
        if (told?.at !== at) el.style.transform = at;
        if (told?.g !== size || told.disc !== disc) {
          disc?.style.setProperty("--g", size);
          wordsOf(disc)?.style.setProperty("--g", size);
        }
        b.told = { el, disc, at, g: size };
        // Its words come once it is nearly there, and then stay.
        if (d >= far * 0.8 && !el.dataset.out) el.dataset.out = "true";
        // Half a name at the edge of the screen says nothing: the path in the top row has it whole.
        if (b.twig.role === "past") {
          const x = (b.x - ex) * z + w / 2, half = 62 * z;
          el.toggleAttribute("data-cut", !this.sheet(w, h) && (x - half < 0 || x + half > w));
        }
      } else if (b.ends) {
        loose.moveTo(b.x + b.size, b.y);
        loose.arc(b.x, b.y, Math.max(0, b.size), 0, Math.PI * 2);
      }
      // Another main circle, and its ring.
      const own = this.others.get(b.twig.path);
      if (own) this.othersWas.set(b.twig.path, { x: b.x, y: b.y, r: own });
      if (!p || m.wait > 0) continue;
      if (dress) {
        // Another main circle: between the two rings, not between the circles in them.
        const at = (far: number): Knot => ({ ...this.knot(b), x: p.x + (m.x / (d || 1)) * far, y: p.y + (m.y / (d || 1)) * far, r: 0, role: "none" });
        lines.push(own ? [at(Math.min(d, this.ring)), at(Math.max(this.ring, d - own)), b] : [this.knot(p), this.knot(b), b]);
        continue;
      }
      if (b.twig.arm === "dash" && !b.ends) {
        const from = p.size + 4, to = d - b.size - 3;
        if (to <= from) continue;
        arms.dash.moveTo(p.x + (m.x / d) * from, p.y + (m.y / d) * from);
        arms.dash.lineTo(p.x + (m.x / d) * to, p.y + (m.y / d) * to);
        continue;
      }
      if (own) {
        // Its ends are on the two lines, not inside the rings.
        const from = this.ring - 1, to = d - own - 1, long = to - from;
        if (long > 6) arm(arms.ink, p.x, p.y, m.x / d, m.y / d, { from, to, root: 9, waist: 2.2, tip: 9, rootLen: long * 0.42, tipLen: long * 0.42 });
        continue;
      }
      const thick = b.twig.role === "hub" || b.twig.role === "past" ? 1.25 : b.twig.kid ? 0.8 * m.g : m.g;
      const shape = armOf(p.size, d, b.size, Math.max(far, p.size + b.size + 20), thick);
      // Several small ones leave a circle on one side: each a thin root of its own, not one black patch.
      if (shape && b.twig.kid) shape.root = Math.max(shape.waist, 5);
      arm(arms[b.twig.arm === "soft" ? "soft" : "ink"], p.x, p.y, m.x / (d || 1), m.y / (d || 1), shape);
    }
    if (dress) {
      const t = this.beat;
      this.ringOf(g);
      for (const [from, to, b] of lines) dress.link(g, from, to, b.twig.arm, t, b.twig.tone ?? 0, dress.ways ? this.bend(b, dress.ways) : 2);
      this.windowArms(g);
      const root = [...this.bodies.values()].find((b) => b.twig.parent === null);
      if (root) dress.knot?.(g, this.knot(root), undefined, t, 0);
      for (const [from, , b] of lines) dress.knot?.(g, this.knot(b), from, t, b.twig.tone ?? 0);
      g.fillStyle = this.ink;
      g.fill(loose);
      return;
    }
    g.fillStyle = this.soft;
    g.fill(arms.soft);
    g.strokeStyle = this.ink;
    g.lineWidth = 1.6;
    g.setLineDash([1.5, 6]);
    g.lineCap = "round";
    g.stroke(arms.dash);
    g.setLineDash([]);
    g.fillStyle = this.ink;
    g.fill(arms.ink);
    g.fill(loose);
    this.windowArms(g);
    this.intro(g);
  }

  /** In free space: each where the camera sees it, the far ones first. */
  private drawFree(g: CanvasRenderingContext2D, free: FreeMap) {
    const { w, h } = this.size, { dress, layer } = this, t = this.beat;
    if (!free.stops) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.world.style.transform = "none";
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(dpr, 0, 0, dpr, (dpr * w) / 2, (dpr * h) / 2);
    free.see(this.bodies.values());
    const all: Orb[] = [...free.left()];
    for (const b of this.bodies.values()) {
      if (b.seen && b.show > 0.004) all.push((b.orb = this.orb(b, b.seen)));
      const el = this.el(b.twig.path);
      if (!el) continue;
      if (b.twig.role === "past" || b.twig.role === "dot") {
        // Those we came through are behind us.
        el.removeAttribute("data-near");
        continue;
      }
      // The words stand still on the screen; only what is pressed goes with the planet.
      // A small one takes its name with it, and so does the one that waits for what is in the hand.
      const circle = child(el), disc = child(circle), moon = free.moon(b.twig.path), goes = moon ? circle : disc, told = b.told?.el === el ? b.told : undefined;
      const at = b.seen || b.below ? `${b.x.toFixed(1)}px ${b.y.toFixed(1)}px` : "", size = (b.size / b.m.r).toFixed(3);
      if (told?.at !== at) {
        if (at) goes?.style.setProperty("translate", at);
        if (at && circle?.nextElementSibling?.matches(".nd-star")) (circle.nextElementSibling as HTMLElement).style.setProperty("translate", at);
        if (at && b.twig.takes) circle?.querySelector<HTMLElement>(":scope > .nd-words")?.style.setProperty("translate", at);
        el.toggleAttribute("data-out", !!at);
      }
      if (told?.g !== size || told.disc !== disc) disc?.style.setProperty("--g", size);
      b.told = { el, disc, at, g: size };
      if (el.hasAttribute("data-below") !== !!b.below) el.toggleAttribute("data-below", !!b.below);
      const sunk = b.sunk === undefined ? undefined : `${Math.round(b.sunk * 100)}%`;
      if (el.dataset.sunk !== sunk) {
        if (sunk) disc?.style.setProperty("--sunk", (el.dataset.sunk = sunk));
        else delete el.dataset.sunk;
      }
      const seen = b.show >= 0.995 ? "" : b.show.toFixed(2);
      if (goes && goes.style.opacity !== seen) goes.style.opacity = seen;
      const near = moon ? b.show > 0.6 : free.said(b.twig.path);
      if (el.hasAttribute("data-near") !== near) el.toggleAttribute("data-near", near);
    }
    all.sort((a, b) => b.far - a.far);
    const soon = [1, -1].map((by) => this.bodies.get(free.beside(free.at, by) ?? "")).filter((b) => b !== undefined).map((b) => this.orb(b, NOWHERE));
    for (const o of all) if (!layer?.holds(o)) dress?.knot?.(g, o, undefined, t, o.hue ?? 0);
    if (layer) this.making = layer.draw(all, { ...free.view, dpr, soon }, t, this.dt);
    this.windowArms(g);
    if (free.at !== this.stopAt) this.onStop((this.stopAt = free.at));
    this.row(free.part);
  }
  private stopAt: string | undefined;
  /** The light on the row of names (node-map.tsx) that goes along with the camera, and where the names stand on it. */
  private names: { light: HTMLElement; at: number[]; row: HTMLElement; wide: number; all: number } | null = null;
  private row(part: number) {
    if (!this.names?.light.isConnected) {
      const light = this.box.querySelector<HTMLElement>(".nd-way-light"), row = light?.parentElement;
      if (!light || !row) return;
      const all = [...row.querySelectorAll<HTMLElement>("button")];
      this.names = { light, row, at: all.map((b) => b.offsetLeft + b.offsetWidth / 2), wide: row.clientWidth, all: row.scrollWidth };
    }
    const { light, at, row, wide, all } = this.names, i = Math.min(at.length - 1, Math.floor(part)), x = at[i] + ((at[i + 1] ?? at[i]) - at[i]) * (part - i);
    if (Number.isNaN(x)) return;
    light.style.transform = `translateX(${x.toFixed(1)}px)`;
    // Longer than the screen: it goes along, and the one we stand before is in its middle.
    if (all > wide + 2) row.scrollLeft = x - wide / 2;
  }
  private dt = 0;
  private orb = (b: Body, seen: Seen): Orb => ({ ...this.knot(b), path: b.twig.path, hue: b.twig.parent === null ? undefined : (b.twig.tone ?? 0), done: b.twig.done, second: b.twig.second && !b.twig.left, felt: b.m.goal > 1, show: b.show, far: b.deep, held: b.held, place: seen.at, moon: b.twig.kid || (b.world?.size ?? 1) < 1, words: this.free?.words(b.twig.path) });

  private tone = (twig: Twig) => (twig.tone === undefined ? this.ink : this.tones[twig.tone] || this.ink);
  private knot = (b: Body): Knot => ({ x: b.x, y: b.y, r: b.size, role: this.others.has(b.twig.path) ? "hub" : b.twig.role, tone: this.tone(b.twig), arm: b.twig.arm });
  /** The home's ring in a world; it shrinks into the open node like the other. */
  private ringOf(g: CanvasRenderingContext2D) {
    if (this.ring) this.ringWas = this.ring;
    if (!this.ringWas || this.ringPart <= 0.01) return;
    this.dress?.ring(g, this.ringWas, Math.min(1, this.ringPart), this.beat);
    for (const o of this.othersWas.values()) {
      g.save();
      g.translate(o.x, o.y);
      this.dress?.ring(g, o.r, Math.min(1, this.ringPart), this.beat);
      g.restore();
    }
  }

  /** The way round a corner on which a line passes the fewest of the other circles. Worked out once for each place. */
  private bend(b: Body, ways: number): number {
    const { hx, hy } = b.m;
    const key = `${b.twig.path}|${Math.round(hx)}|${Math.round(hy)}|${this.key}`;
    const known = this.bends.get(key);
    if (known !== undefined) return known;
    if (this.bends.size > 400) this.bends.clear();
    const others = [...this.bodies.values()].filter((o) => o !== b && o.twig.parent === b.twig.parent && !o.ends).map((o) => o.m);
    let best = ways - 1, least = Infinity;
    for (let way = 0; way < ways; way++) {
      const c = corner(0, 0, hx, hy, way);
      const points = c ? [{ x: 0, y: 0 }, c, { x: hx, y: hy }] : [{ x: 0, y: 0 }, { x: hx, y: hy }];
      let hit = way * 0.1;
      for (const o of others)
        for (let i = 1; i < points.length; i++) {
          const p = points[i - 1], q = points[i];
          const u = between(((o.hx - p.x) * (q.x - p.x) + (o.hy - p.y) * (q.y - p.y)) / ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 || 1), 0, 1);
          const room = Math.hypot(p.x + (q.x - p.x) * u - o.hx, p.y + (q.y - p.y) * u - o.hy) - o.r;
          // Its words are under it or over it.
          if (room < 16) hit += (16 - room) / 8 + (room < 0 ? 4 : 0);
        }
      if (hit < least) [least, best] = [hit, way];
    }
    this.bends.set(key, best);
    return best;
  }

  /** The window that is open on the hub, and where it, the forms and the map stand now. */
  private window: Element | null = null;
  private lookUp() {
    this.rects.clear();
    this.window = this.scene?.panel && !this.scene.low ? ([...this.box.children].find((el) => el.hasAttribute("data-map-window")) ?? null) : null;
    const all = [...this.ties.values()].filter((el) => el.isConnected);
    if (this.window) all.push(this.window);
    if (all.length) for (const el of [this.box, ...all]) this.rects.set(el, el.getBoundingClientRect());
  }

  /** From the open node to its window, and from a "+" to its form. */
  private windowArms(g: CanvasRenderingContext2D) {
    const at = this.rects.get(this.box);
    if (!at) return;
    const hub = [...this.bodies.values()].find((b) => b.twig.role === "hub");
    const ties: [Body, Element][] = [];
    if (hub && this.window && !this.free) ties.push([hub, this.window]);
    for (const [path, el] of this.ties) {
      const b = this.bodies.get(path);
      if (b) ties.push([b, el]);
    }
    const { w, h } = this.size;
    const { x: ex, y: ey, z } = this.eye;
    const shape = new Path2D();
    for (const [b, el] of ties) {
      const r = this.rects.get(el);
      if (!r?.width) continue;
      const x0 = (r.left - at.left - w / 2) / z + ex, x1 = (r.right - at.left - w / 2) / z + ex;
      const y0 = (r.top - at.top - h / 2) / z + ey, y1 = (r.bottom - at.top - h / 2) / z + ey;
      const tx = between(b.x, x0 + Math.min(26, (x1 - x0) / 2), x1 - Math.min(26, (x1 - x0) / 2));
      const ty = between(b.y, y0 + Math.min(30, (y1 - y0) / 2), y1 - Math.min(30, (y1 - y0) / 2));
      // To the nearest edge: sideways when it stands beside the node, else up or down.
      const px = b.x < x0 ? x0 : b.x > x1 ? x1 : tx;
      const py = b.x < x0 || b.x > x1 ? this.clear(b, px, ty, y0 + 30, y1 - 30) : b.y < y0 ? y0 : y1;
      const d = Math.hypot(px - b.x, py - b.y);
      if (d <= b.size + 4) continue;
      if (this.dress) {
        this.dress.link(g, this.knot(b), { x: px, y: py, r: 0, role: "none", tone: this.tone(b.twig), arm: "ink" }, "ink", this.beat, b.twig.tone ?? 0, 2);
        continue;
      }
      arm(shape, b.x, b.y, (px - b.x) / d, (py - b.y) / d, armOf(b.size, d + 12, 14, d + 12, 1.35));
    }
    g.fillStyle = this.ink;
    g.fill(shape);
  }

  /** Where a line from this circle meets the side of a window without running through another circle: nearest to `y`. */
  private clear(from: Body, x: number, y: number, low: number, high: number): number {
    const others = [...this.bodies.values()].filter((b) => b !== from && b.twig.role === "leaf");
    // The first with room beside it; else the one with the most.
    let best = y, most = -Infinity;
    for (let step = 0; step < 40; step++)
      for (const to of step ? [y - step * 14, y + step * 14] : [y]) {
        if (step && (to < low || to > high)) continue;
        const [dx, dy] = [x - from.x, to - from.y];
        const len = Math.hypot(dx, dy) || 1;
        const room = Math.min(...others.map((b) => {
          const along = ((b.x - from.x) * dx + (b.y - from.y) * dy) / len;
          return along < 0 || along > len ? Infinity : Math.abs((b.x - from.x) * dy - (b.y - from.y) * dx) / len - b.size;
        }));
        if (room > 12) return to;
        if (room > most) [best, most] = [to, room];
      }
    return best;
  }

  /** The first second: dots fall into the big circle, then the ring closes round the home. They fall again while a node loads. */
  private intro(g: CanvasRenderingContext2D) {
    const hub = [...this.bodies.values()].find((b) => b.twig.role === "hub");
    if (!hub || calm()) return this.drawRing(g);
    const t = this.loadFrom ? (this.clock - this.loadFrom) % 1.3 : this.clock;
    if (t < 1.4) {
      g.beginPath();
      for (const dot of DOTS) {
        const p = dotAt(dot, t, hub.size);
        if (!p) continue;
        g.moveTo(hub.x + p.x + p.r, hub.y + p.y);
        g.arc(hub.x + p.x, hub.y + p.y, p.r, 0, Math.PI * 2);
      }
      g.fill();
    }
    this.drawRing(g);
  }

  private drawRing(g: CanvasRenderingContext2D) {
    const part = this.ringPart;
    const r = this.ring || this.ringWas;
    if (this.ring) this.ringWas = this.ring;
    if (!r || part <= 0.01) return;
    g.lineWidth = 2;
    g.strokeStyle = this.ink;
    for (const c of [{ x: 0, y: 0, r }, ...this.othersWas.values()])
      for (const from of [-Math.PI / 2, Math.PI / 2]) {
        const to = from + Math.PI * part;
        g.beginPath();
        g.arc(c.x, c.y, c.r, from, to);
        g.stroke();
        if (part >= 0.995) continue;
        g.beginPath();
        g.arc(c.x + Math.cos(to) * c.r, c.y + Math.sin(to) * c.r, 5, 0, Math.PI * 2);
        g.fill();
      }
  }
  private ringWas = 0;

  /* ── The hand: move the map, zoom it, pull a node ── */

  /** The circle that the one in the hand would go into, and the one that waits in it for an answer. */
  private onto: string | null = null;
  private dropped: { path: string; on: string } | null = null;

  /** While one that may go is in the hand, those that take it show themselves, and the nearest opens when it is near. */
  private over(b: Body | null) {
    const far = (t: Body) => Math.hypot(t.x - b!.x, t.y - b!.y);
    const takers = b?.twig.goes ? [...this.bodies].filter(([, t]) => t !== b && t.twig.takes && !t.ends && t.twig.parent === b.twig.parent && !(this.free && t.twig.holds)) : [];
    const taker = takers.length ? takers.reduce((one, two) => (far(two[1]) < far(one[1]) ? two : one)) : undefined;
    const near = !!taker && far(taker[1]) < taker[1].m.r * 1.25 + b!.size * 0.6;
    this.box.toggleAttribute("data-carry", !!taker);
    this.free?.carry(taker?.[0] ?? null);
    const now = near ? taker[0] : null;
    if (now === this.onto) return;
    if (this.onto) {
      this.el(this.onto)?.removeAttribute("data-over");
      const was = this.bodies.get(this.onto);
      if (was) was.m.goal = 1;
    }
    this.onto = now;
    if (!now) return;
    this.el(now)?.setAttribute("data-over", "true");
    taker![1].m.goal = 1.35;
  }

  private drop(path: string, b: Body, on: string) {
    const taker = this.bodies.get(on);
    if (!taker) return;
    // In space it is a planet again at once: it goes when the question is answered.
    if (this.free) return this.onDrop(path, () => {}, on);
    this.dropped = { path, on };
    // Small, on the middle of it, while the question is open.
    Object.assign(b.m, { held: false, goal: 0.5 });
    const home = { hx: b.m.hx, hy: b.m.hy };
    Object.assign(b.m, { hx: taker.m.hx, hy: taker.m.hy });
    this.onDrop(path, () => {
      if (this.dropped?.path === path) this.dropped = null;
      const still = this.bodies.get(path);
      if (!still || still.ends) return;
      Object.assign(still.m, home, { goal: 1 });
      this.wake(900);
    }, on);
  }

  private zoomAt(by: number, sx: number, sy: number) {
    if (this.free) return;
    const from = this.aim();
    const z = between(from.z * by, FARTHEST, NEAREST);
    // The place under the mouse stays under it.
    const dx = sx - this.size.w / 2, dy = sy - this.size.h / 2;
    this.user = { x: from.x + dx / from.z - dx / z - this.base.x, y: from.y + dy / from.z - dy / z - this.base.y, z: z / this.base.z };
    this.moved();
  }

  private moved() {
    this.onAway(Math.hypot(this.user.x, this.user.y) > 60 || Math.abs(this.user.z - 1) > 0.08);
    this.wake(400);
  }

  private listen() {
    const { signal } = this.stop;
    const { box } = this;
    const fingers = new Map<number, { x: number; y: number }>();
    let pan: { id: number; x: number; y: number; moved: boolean } | null = null;
    let pull: { id: number; path: string; x: number; y: number; dx: number; dy: number; moved: boolean } | null = null;
    let apart = 0, turned = 0;
    const inside = (e: Event) => (e.target instanceof Element ? e.target : null);
    /** The click that ends a drag opens nothing. */
    const swallow = () => {
      const no = (c: MouseEvent) => {
        c.preventDefault();
        c.stopPropagation();
      };
      window.addEventListener("click", no, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", no, { capture: true }), 0);
    };
    const toMap = (x: number, y: number) => {
      const r = box.getBoundingClientRect();
      if (this.free) return { x: x - r.left - this.size.w / 2, y: y - r.top - this.size.h / 2 };
      return { x: (x - r.left - this.size.w / 2) / this.eye.z + this.eye.x, y: (y - r.top - this.size.h / 2) / this.eye.z + this.eye.y };
    };

    box.addEventListener("pointerdown", (e) => {
      const t = inside(e);
      if (!t || e.button !== 0 || t.closest("[data-map-window], dialog, .nd-say button")) return;
      const node = t.closest<HTMLElement>(".nd-circle");
      if (e.pointerType === "mouse" && node) {
        const path = node.closest<HTMLElement>("[data-path]")?.dataset.path;
        const b = path && this.bodies.get(path);
        // Only what can go into another one is taken in the hand there; else the hand moves us on.
        const stays = !!this.free && !(b && b.twig.goes);
        if (!stays && (!b || b.twig.role !== "leaf" || calm())) return;
        if (!stays && b) {
          const at = toMap(e.clientX, e.clientY);
          pull = { id: e.pointerId, path: b.twig.path, x: e.clientX, y: e.clientY, dx: b.x - at.x, dy: b.y - at.y, moved: false };
          return;
        }
      }
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 1) pan = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()];
        apart = Math.hypot(a.x - b.x, a.y - b.y);
      }
    }, { signal });

    const here = () => {
      this.touched = performance.now();
      if (this.dress && !this.raf && !calm() && !isStill()) this.wake(0);
    };
    for (const what of ["pointermove", "pointerdown", "keydown"]) window.addEventListener(what, here, { signal, passive: true });

    window.addEventListener("pointermove", (e) => {
      if (pull && e.pointerId === pull.id) {
        const b = this.bodies.get(pull.path);
        const p = b?.twig.parent ? this.bodies.get(b.twig.parent) : undefined;
        if (!b || !p || (this.free && !b.seen)) return;
        if (!pull.moved && Math.hypot(e.clientX - pull.x, e.clientY - pull.y) < 8) return;
        pull.moved = true;
        const hand = toMap(e.clientX, e.clientY), to = { x: hand.x + pull.dx, y: hand.y + pull.dy };
        // A planet is as large as the screen: in the hand it is a small one, right under it.
        if (this.free) Object.assign(b.m, { held: true, x: hand.x - (b.x - b.m.x), y: hand.y - (b.y - b.m.y), vx: 0, vy: 0, goal: Math.min(1, 56 / b.m.r) });
        else Object.assign(b.m, { held: true, x: to.x - p.x, y: to.y - p.y, vx: 0, vy: 0 });
        this.el(pull.path)?.setAttribute("data-held", "true");
        this.over(b);
        this.wake(300);
        return;
      }
      const was = fingers.get(e.pointerId);
      if (!was) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size >= 2) {
        const [a, b] = [...fingers.values()];
        const now = Math.hypot(a.x - b.x, a.y - b.y);
        const r = box.getBoundingClientRect();
        if (apart > 0 && now > 0) this.zoomAt(now / apart, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        apart = now;
        if (pan) pan.moved = true;
        return;
      }
      if (!pan || pan.id !== e.pointerId) return;
      if (!pan.moved && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) < 7) return;
      if (!pan.moved) {
        if (this.free && this.free.stops < 2) return;
        pan.moved = true;
        box.dataset.moving = "true";
        window.getSelection()?.removeAllRanges();
      }
      if (this.free) {
        // On along the way: up, or to the side that comes next, whichever the finger does more.
        const x = (e.clientX - was.x) * (this.scene?.mirror ? 1 : -1), y = was.y - e.clientY;
        this.free.drag((Math.abs(e.clientX - pan.x) > Math.abs(e.clientY - pan.y) ? x : y) / (this.size.h * SWIPE));
        return this.wake(300);
      }
      const dx = (e.clientX - was.x) / this.eye.z, dy = (e.clientY - was.y) / this.eye.z;
      this.user = { ...this.user, x: this.user.x - dx, y: this.user.y - dy };
      // The map is under the hand, not behind it.
      this.eye.x -= dx;
      this.eye.y -= dy;
      this.moved();
    }, { signal });

    const up = (e: PointerEvent) => {
      if (pull && e.pointerId === pull.id) {
        const b = this.bodies.get(pull.path);
        const on = pull.moved && e.type === "pointerup" ? this.onto : null;
        if (b && on && !this.free) this.drop(pull.path, b, on);
        else if (b) Object.assign(b.m, { held: false }, this.free && { goal: 1 });
        this.over(null);
        if (b && on && this.free) this.drop(pull.path, b, on);
        this.el(pull.path)?.removeAttribute("data-held");
        if (pull.moved) swallow();
        pull = null;
        this.wake(900);
      }
      if (!fingers.delete(e.pointerId)) return;
      if (fingers.size) {
        // One finger is left of two: the map goes on from there.
        const [id, at] = [...fingers][0];
        pan = { id, x: at.x, y: at.y, moved: true };
        return;
      }
      if (pan?.moved && e.type === "pointerup") swallow();
      if (pan?.moved && this.free) {
        this.free.release(calm());
        this.wake(900);
      }
      pan = null;
      delete box.dataset.moving;
    };
    window.addEventListener("pointerup", up, { signal });
    window.addEventListener("pointercancel", up, { signal });

    box.addEventListener("wheel", (e) => {
      if (inside(e)?.closest("[data-map-window], dialog, [role='dialog'], [role='menu'], [role='listbox']") || document.querySelector("dialog[open], [aria-modal='true']")) return;
      e.preventDefault();
      if (this.free) {
        const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX * (this.scene?.mirror ? -1 : 1) : e.deltaY;
        if (e.ctrlKey || pull?.moved) return;
        // With less motion one turn of the wheel is one stop.
        if (calm()) {
          const next = e.timeStamp - turned > 350 && Math.abs(by) > 8 ? this.free.beside(this.free.at, Math.sign(by)) : null;
          if (next) turned = e.timeStamp;
          return next ? this.go(next) : undefined;
        }
        this.free.scroll(by * (e.deltaMode ? 33 : 1));
        return this.wake(900);
      }
      const r = box.getBoundingClientRect();
      this.zoomAt(Math.exp(-between(e.deltaY * (e.deltaMode ? 24 : 1), -160, 160) * (e.ctrlKey ? 0.008 : 0.0014)), e.clientX - r.left, e.clientY - r.top);
    }, { signal, passive: false });

    // The keys go on along the way too, while nothing else is asked with them.
    window.addEventListener("keydown", (e) => {
      const by = ({ ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, ArrowLeft: this.scene?.mirror ? 1 : -1, ArrowRight: this.scene?.mirror ? -1 : 1 } as Record<string, number>)[e.key];
      if (!by || !this.free || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || this.scene?.panel || !(document.activeElement ?? document.body).matches("body, .nd-way-row > button") || document.querySelector("dialog[open], [aria-modal='true']")) return;
      const next = this.free.beside(this.free.at, by);
      if (!next) return;
      e.preventDefault();
      this.go(next);
    }, { signal });

    box.addEventListener("dblclick", (e) => {
      if (!inside(e)?.closest(".nd-circle, [data-map-window], button")) this.centre();
    }, { signal });
  }
}

// A circle's two parts that grow (node-map.tsx: the item, its link, then the disc and the words). They are told one by
// one: told to the item, its size would go down to every icon and word in it, and the browser works all of them out.
const child = (el: Element | null | undefined) => (el?.firstElementChild ?? null) as HTMLElement | null;
const discOf = (item: HTMLElement) => child(child(item));
const wordsOf = (disc: HTMLElement | null) => {
  const next = disc?.nextElementSibling as HTMLElement | null | undefined;
  return next?.classList.contains("nd-words") ? next : null;
};

/** Adds one sticky arm to `path`: from (x, y) along (ux, uy), wide at both ends and thin between them. */
function arm(path: Path2D, x: number, y: number, ux: number, uy: number, a: ReturnType<typeof armOf>) {
  if (!a) return;
  const at = (along: number, across: number): [number, number] => [x + ux * along - uy * across, y + uy * along + ux * across];
  const side = (s: 1 | -1) => [at(a.from, s * a.root), at(a.from + a.rootLen * 0.45, s * a.waist), at(a.from + a.rootLen, s * a.waist), at(a.to - a.tipLen, s * a.waist), at(a.to - a.tipLen * 0.4, s * a.waist), at(a.to + a.tip * 0.24, s * a.tip)];
  const [p0, c0, p1, p2, c1, p3] = side(1);
  const [q3, k1, q2, q1, k0, q0] = side(-1);
  path.moveTo(...p0);
  path.quadraticCurveTo(...c0, ...p1);
  path.lineTo(...p2);
  path.quadraticCurveTo(...c1, ...p3);
  path.lineTo(...q0);
  path.quadraticCurveTo(...k0, ...q1);
  path.lineTo(...q2);
  path.quadraticCurveTo(...k1, ...q3);
  path.closePath();
}
