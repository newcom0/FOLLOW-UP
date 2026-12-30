// What moves in the galaxy: engine.ts of the website for this one theme, without a page to write on. Once for each picture
// it asks the journey (free-map.ts) where the camera is and tells the graphics card; where the planets are goes to the
// phone's drawing thread in one list, for what stands on them (their orbit, their names); and React hears only when
// another planet is before us. Nothing runs once all is still, nor behind other apps.
import type { SharedValue } from "react-native-reanimated";
import { isStill } from "@/shared/lib/look";
import type { Seen } from "@/shared/space/flight";
import { voyage } from "@/shared/space/voyage";
import type { Orb } from "../dress/base";
import { dress } from "../dress/galaxy";
import type { Body, Scene } from "@web/shared/ui/nodes/engine";
import type { Tale } from "../free";
import type { FreeMap, Room } from "../free-map";
import { mover, rest, step } from "../motion";
import type { Voyager } from "./card";

/** The middle of a circle from the left top corner of the map, its size now as a part of the one at rest, and how much of it is there. */
export type Place = [x: number, y: number, k: number, show: number];
export type Places = Record<string, Place>;
/** What React has to know: the planet we stand before or are going to, the one whose words are said now, and whether the camera flies. */
export interface Told {
  at: string;
  near: string | null;
  flies: boolean;
}
/** The planet in the hand, the one that takes it (if any), and whether the hand is over that one now. */
export interface Carry {
  path: string;
  taker: string | null;
  onto: boolean;
}

const NOWHERE: Seen = { x: 0, y: 0, r: 0, far: 9, at: [0, 0, -9], ahead: false };
/** Nobody has touched the map for this long: it stands still until someone does. */
const LIVELY_MS = 120_000;
/** While it only swings a little, thirty pictures a second are as smooth. */
const QUIET_GAP = 28;
/** In the hand a planet is so large at most: one sees where it goes. */
const SMALL = 56;
/** So far the hand has to come before what is under it counts. On a phone the one that takes it may appear right there. */
const FROM = 36;
/** One step of what moves, and as much as one picture may make up for (after a stop it does not jump). In seconds. */
const STEP = 0.05, MOST = 0.35;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export class Journey {
  card: Voyager | null = null;
  /** Is much being made just now? */
  making = false;
  private free: FreeMap = dress.free!();
  private bodies = new Map<string, Body>();
  private scene: Scene | null = null;
  private room: Room | null = null;
  private drawn = "";
  private raf = 0;
  private last = 0;
  private quietAt = 0;
  private busyUntil = 0;
  private touched = performance.now();
  private beat = 30;
  private dt = 0;
  private on = true;
  private said: Told = { at: "", near: null, flies: true };
  /** Whose places are asked for: what stands on them is drawn by the phone. */
  private asked: readonly string[] = [];
  /** What is in the hand; where the hand is and where it took hold, from the middle of the map; where the planet belongs; and how far from the hand it still is. */
  private grip: (Carry & { x: number; y: number; from: [number, number]; home: [number, number]; off: [number, number] }) | null = null;

  constructor(
    private places: SharedValue<Places>,
    /** How far along the way, for the row of names. */
    private way: SharedValue<number>,
    private tell: (now: Told) => void,
    private tellCarry: (now: Carry | null) => void,
    /** The card did not take what it was given. */
    private onBroken: () => void,
  ) {
    // Until the card is here its grounds are only not made yet.
    this.free.grounds = (kind) => !!this.card?.landed(kind);
  }

  /** The phone has no such card: the planets are drawn more simply, and there is no ground to stand on. */
  plain() {
    this.card = null;
    if (!this.free.grounds) return;
    this.free = dress.free!();
    this.bodies.clear();
    this.drawn = "";
    if (this.scene && this.room) this.show(this.scene, this.room);
  }

  /** Lays out what is open now. */
  show(scene: Scene, room: Room) {
    [this.scene, this.room] = [scene, room];
    const same = JSON.stringify([room, scene]);
    if (same === this.drawn) return;
    this.drawn = same;
    const { free } = this, still = calm(), flies = free.lay(scene, room, this.bodies, still), next = new Map<string, Body>();
    // New data can come while one is in the hand: it stays there, as long as we stay before it and it can go where it was going.
    const { grip } = this, own = grip && scene.twigs.find((t) => t.path === grip.path && t.role === "leaf");
    if (grip && (flies || !own || (grip.taker && !scene.twigs.some((t) => t.path === grip.taker && t.takes)))) this.letGo();
    for (const twig of scene.twigs) {
      const at = free.rest(twig.path), old = this.bodies.get(twig.path), m = old?.m ?? mover(0, 0, 1, 0);
      const held = this.grip?.path === twig.path;
      Object.assign(m, { hx: 0, hy: 0, r: at?.r ?? 1 }, !held && { held: false, goal: 1 }, !held && (flies || still || !old) && { x: 0, y: 0, vx: 0, vy: 0, g: 1, gv: 0 });
      next.set(twig.path, { deep: 1, x: 0, y: 0, size: 0, ...old, twig, m, show: 0 });
    }
    this.bodies = next;
    this.wake(1600);
  }
  /** Where a planet stands when all is at rest, and where its words are. */
  rest(path: string) {
    const at = this.free.rest(path), { w, h } = this.room ?? { w: 0, h: 0 };
    return at && { x: at.x + w / 2, y: at.y + h / 2, r: at.r };
  }
  tale = (path: string): Tale | null => this.free.tale(path);
  /** What we know of one that is in sight: is it the ground under us, and so far down (0 to 1) the mountains cover it. */
  seen = (path: string) => {
    const b = this.bodies.get(path);
    return { below: !!b?.below, sunk: b?.sunk };
  };
  ask(paths: readonly string[]) {
    this.asked = paths;
    this.wake(60);
  }
  get stops() {
    return this.free.stops;
  }

  /* ── The hand ── */
  go(path: string) {
    this.touched = performance.now();
    if (this.free.go(path)) this.wake(900);
  }
  /** On along the way, by a part of the way to the next stop. */
  drag(by: number) {
    this.touched = performance.now();
    this.free.drag(by);
    this.wake(300);
  }
  release() {
    this.free.release(calm());
    this.wake(900);
  }
  /** A finger is on it: it answers with a little more light. */
  hold(path: string, on: boolean) {
    const b = this.bodies.get(path);
    if (!b) return;
    this.touched = performance.now();
    b.m.goal = !on ? 1 : b.twig.kid || b.size < 60 ? 1.18 : 1.004;
    this.wake(500);
  }
  touch = () => {
    this.touched = performance.now();
    if (!this.raf) this.wake(0);
  };

  /* ── One in the hand ── */
  /** Takes a planet off its place. It goes where the finger goes (from the middle of the map), and the one that takes it comes into sight. False: this one cannot be moved. */
  lift(path: string, x: number, y: number): boolean {
    const b = this.bodies.get(path);
    if (!b?.seen || b.twig.role !== "leaf") return false;
    const taker = (b.twig.goes && this.scene?.twigs.find((t) => t.takes && t.parent === b.twig.parent)?.path) || null, home: [number, number] = [b.x - b.m.x, b.y - b.m.y];
    // It comes under the finger in a moment, without a jump.
    this.grip = { path, taker, onto: false, x, y, from: [x, y], home, off: calm() ? [0, 0] : [b.x - x, b.y - y] };
    this.free.carry(taker);
    this.tellCarry({ path, taker, onto: false });
    this.pull(x, y);
    return true;
  }
  pull(x: number, y: number) {
    if (!this.grip) return;
    Object.assign(this.grip, { x, y });
    this.touched = performance.now();
    this.wake(300);
    this.over();
  }
  /** Lets go of it. In space it is a planet again at once: it goes when the question is answered. True: it was over the one that takes it. */
  letGo(): boolean {
    const { grip } = this;
    if (!grip) return false;
    const m = this.bodies.get(grip.path)?.m, taker = grip.taker && this.bodies.get(grip.taker);
    if (m) Object.assign(m, { held: false, goal: 1 });
    if (taker) taker.m.goal = 1;
    this.grip = null;
    this.free.carry(null);
    this.tellCarry(null);
    this.wake(900);
    return grip.onto;
  }
  /** The one that takes it answers as soon as the finger is on it. */
  private over() {
    const { grip } = this, t = grip?.taker ? this.bodies.get(grip.taker) : undefined;
    if (!grip || !t) return;
    const onto = t.show > 0.4 && Math.hypot(t.x - grip.x, t.y - grip.y) < t.size && Math.hypot(grip.x - grip.from[0], grip.y - grip.from[1]) > FROM;
    // Each time: with less motion all of them are put to rest before every picture.
    t.m.goal = onto ? 1.35 : 1;
    if (onto === grip.onto) return;
    grip.onto = onto;
    this.tellCarry({ path: grip.path, taker: grip.taker, onto });
  }
  /** Where the hand has it at this moment. */
  private grasp(m: Body["m"]) {
    const grip = this.grip!, near = Math.exp(-this.dt * 14), { off } = grip;
    off[0] *= near;
    off[1] *= near;
    Object.assign(m, { held: true, x: grip.x + off[0] - grip.home[0], y: grip.y + off[1] - grip.home[1], vx: 0, vy: 0, goal: Math.min(1, SMALL / m.r) });
    if (calm()) Object.assign(m, { g: m.goal, gv: 0 });
  }

  /* ── Time ── */
  play(on: boolean) {
    this.on = on;
    if (on) return this.wake(200);
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
  /** `free` may come back: React runs an effect twice while developing. */
  end() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.drawn = "";
    voyage.leave();
  }
  wake(ms: number) {
    this.busyUntil = Math.max(this.busyUntil, performance.now() + ms);
    if (!this.on || !this.scene) return;
    if (calm()) {
      cancelAnimationFrame(this.raf);
      rest([...this.bodies.values()].filter((b) => !b.m.held).map((b) => b.m));
      this.free.step(0, false, true);
      this.dt = 0;
      this.draw();
      // The planets are still being made.
      this.raf = this.making ? requestAnimationFrame(() => this.wake(0)) : 0;
      return;
    }
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }
  private lively = (now: number) => !isStill() && this.scene?.panel !== "page" && now - this.touched < LIVELY_MS;
  private frame = () => {
    const now = performance.now();
    this.raf = 0;
    if (this.quietAt && now < this.quietAt + QUIET_GAP) return void (this.raf = requestAnimationFrame(this.frame));
    const past = Math.max(0, (now - this.last) / 1000), dt = (this.dt = Math.min(STEP, past)), lively = this.lively(now);
    this.last = now;
    if (lively) this.beat += dt;
    const movers = [...this.bodies.values()].map((b) => b.m);
    // Also on a slow phone a flight takes its time and no longer: what one picture missed is made up for in small steps.
    let flies = false;
    for (let left = Math.min(MOST, past); left > 0; left -= STEP) {
      step(movers, Math.min(STEP, left));
      flies = this.free.step(Math.min(STEP, left), lively);
    }
    const moves = flies || movers.some((m) => Math.abs(m.gv) > 0.02);
    this.draw();
    const busy = moves || this.making || now < this.busyUntil;
    this.quietAt = lively && !busy ? now : 0;
    if (busy || lively) this.raf = requestAnimationFrame(this.frame);
  };

  private orb = (b: Body, seen: Seen): Orb => {
    const { twig } = b;
    return { x: b.x, y: b.y, r: b.size, role: twig.role, tone: "", arm: twig.arm, path: twig.path, hue: twig.parent === null ? undefined : (twig.tone ?? 0), done: twig.done, second: twig.second && !twig.left, felt: b.m.goal > 1, show: b.show, far: b.deep, held: b.held, place: seen.at, moon: twig.kid || (b.world?.size ?? 1) < 1, words: this.free.words(twig.path) };
  };
  private draw() {
    const { free, bodies, room } = this;
    if (!free.stops || !room) return;
    const { grip } = this, held = grip && bodies.get(grip.path);
    if (held) this.grasp(held.m);
    free.see(bodies.values());
    if (grip && held?.seen) grip.home = [held.x - held.m.x, held.y - held.m.y];
    this.over();
    const all: Orb[] = [...free.left()];
    for (const b of bodies.values()) if (b.seen && b.show > 0.004) all.push((b.orb = this.orb(b, b.seen)));
    all.sort((a, b) => b.far - a.far);
    const soon = [1, -1].map((by) => bodies.get(free.beside(free.at, by) ?? "")).filter((b) => b !== undefined).map((b) => this.orb(b, NOWHERE));
    if (this.card?.broken()) return this.onBroken();
    this.making = this.card?.draw(all, { ...free.view, soon }, this.beat, this.dt) ?? false;

    const places: Places = {};
    for (const path of this.asked) {
      const b = bodies.get(path);
      if (b) places[path] = [b.x + room.w / 2, b.y + room.h / 2, b.size / (b.m.r || 1), b.show];
    }
    this.places.value = places;
    this.way.value = free.part;
    const at = free.at, now: Told = { at, near: free.said(at) ? at : null, flies: free.flies }, was = this.said;
    if (now.at !== was.at || now.near !== was.near || now.flies !== was.flies) this.tell((this.said = now));
  }
}
