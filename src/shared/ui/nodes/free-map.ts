// The map in the galaxy: no circles beside each other, but a journey (Yasser, 27 December 2026: "look at how it moves…
// make sure not to show all the planets together"). The open node and what it holds are planets along one way through
// space; the wheel, a finger or the keys move the camera on it from one to the next, and a press on a planet dives into
// it. free.ts says what the picture at each stop is, shared/space/flight.ts how the camera moves; engine.ts asks this in
// place of its own places and lines when the world has it (dress/galaxy.ts).
import { back, by, cameraOf, cameraOn, join, long, lookOf, part, placeAt, plus, REST, rushOf, SECS, seenAt, settled, swayAt, travel, turnOf, unit, wayOf, wideOf, type Camera, type Flight, type Lens, type M3, type V3, type Way } from "@/shared/space/flight";
import { seedOf } from "@/shared/space/kinds";
import { aimed, HOLE, SUNWARD, voyage } from "@/shared/space/voyage";
import type { Mist, Orb, View } from "./dress/base";
import type { Body, Scene } from "./engine";
import { hubShot, leafShot, moonsOf, type Frame, type Look, type Shot, type Tale } from "./free";

/** What the map tells: how large it is, where on the window it begins, and what covers it. */
export interface Room extends Frame {
  screen: { w: number; h: number; left: number; top: number };
}
/** A small one that goes round the planet of a stop: its place in space, its size there and on the screen. */
interface Moon {
  of: number;
  ball: number[];
  size: number;
  r: number;
}
/** What was in sight in the space we left: it goes out while we fly. */
interface Ghost {
  orb: Orb;
  ball: number[];
  size: number;
}
/** The radius of the black hole, in heights of the screen. */
const DARK = 0.043;
/** The hand is still for so long: the way comes to rest at a stop. */
const REST_SECS = 0.15;
/** One notch of a mouse wheel is a third of the way to the next stop (less on a screen that shows everything larger), and a finger over half of the screen all of it. */
const WHEEL = 1 / 300;

export class FreeMap {
  private lens: Lens = { f: 800, x: 0, y: 0 };
  private room: Room | null = null;
  private open = "";
  private paths: string[] = [];
  private shots: Shot[] = [];
  private way: Way = { stops: [], gates: [] };
  private moons = new Map<string, Moon>();
  /** Where on the way the camera is and where the hand wants it: 2 is the third stop. */
  private s = 0;
  private v = 0;
  private goal = 0;
  private dir = 0;
  private hand = 0;
  private flight: Flight | null = null;
  private ghosts: Ghost[] = [];
  /** Where this space lies in the clouds, now and at the end of the flight. */
  private off: { from: number[]; to: number[]; now: number[] } = { from: [0, 0, 0], to: [0, 0, 0], now: [0, 0, 0] };
  private cam: Camera = REST;
  private was: Camera = REST;
  private dt = 0;
  private rush = 0;
  private t = 0;
  /** The one in the hand may go into this one, which comes into sight beside it. */
  private taker: string | null = null;
  private takes = 0;

  /** Lays out what is open now. True when the camera flies there. `calm`: it is there at once. */
  lay(scene: Scene, room: Room, bodies: Map<string, Body>, calm: boolean): boolean {
    const { screen, w, h } = room, { twigs } = scene;
    const hub = twigs.find((t) => t.role === "hub")!, held = (path: string) => twigs.filter((t) => t.parent === path && t.role === "leaf"), leaves = held(hub.path);
    const old = { open: this.open, paths: this.paths, shots: this.shots, way: this.way, moons: this.moons, room: this.room, at: this.goal };
    this.lens = { f: screen.h / 2 / wideOf(screen.w, screen.h)[1], x: screen.w / 2 - screen.left - w / 2, y: screen.h / 2 - screen.top - h / 2 };
    // What a window that is let down takes is not there for the planets.
    const frame: Frame = { ...room, h: h - room.floor }, up = -room.floor / 2, kids = leaves.map((l) => held(l.path));
    const shots = [hubShot(frame, hub.parent === null, seedOf(hub.path)), ...leaves.map((l, i) => leafShot(frame, i, seedOf(l.path), kids[i].length))].map((s) => ({ ...s, y: s.y + up }));
    const stands = shots.map((s, i) => ({ place: placeAt(this.lens, s.x, s.y, s.r), turn: this.turned(s.look, up, room), side: s.side, own: seedOf(i ? leaves[i - 1].path : hub.path) }));
    const way = wayOf(stands), paths = [hub.path, ...leaves.map((l) => l.path)], moons = new Map<string, Moon>();
    kids.forEach((all, i) => {
      const { cam, ball } = way.stops[i + 1], shot = shots[i + 1];
      moonsOf(frame, shot, all.length).forEach((m, k) => moons.set(all[k].path, { of: i + 1, ball: plus(ball, by(cam.turn, m.place)), size: m.size, r: m.size * shot.r }));
    });
    Object.assign(this, { open: hub.path, paths, shots, way, moons, room });

    const first = !old.open, same = old.open === hub.path, last = paths.length - 1;
    // The planet that is in both spaces, and the stop where we come to rest.
    let shared: { from: V3; size: number; to: V3; grown: number } | null = null, rest = 0, kind: Flight["way"] = "into";
    if (same) {
      kind = "along";
      const key = old.paths[old.at], at = paths.indexOf(key);
      rest = at >= 0 ? at : Math.min(old.at, last, key?.includes("/~") ? 1 : last);
      if (at >= 0 && at === old.at && JSON.stringify(old.shots[at]) === JSON.stringify(shots[at])) {
        // The same as before up to where we are: the way only goes on differently.
        this.goal = Math.min(this.goal, last);
        this.s = Math.min(this.s, last);
        if (!this.flight) this.station(way.stops[rest].cam);
        return false;
      }
      if (at >= 0) shared = { from: old.way.stops[old.at].ball, size: 1, to: way.stops[at].ball, grown: 1 };
    } else if (hub.path.startsWith(`${old.open}/`)) {
      const at = old.paths.indexOf(hub.path), moon = old.moons.get(hub.path), to = way.stops[0].ball;
      if (at >= 0) shared = { from: old.way.stops[at].ball, size: 1, to, grown: 1 };
      else if (moon) shared = { from: moon.ball, size: moon.size, to, grown: 1 };
    } else if (old.open.startsWith(`${hub.path}/`)) {
      kind = "back";
      const inner = (p: string) => old.open === p || old.open.startsWith(`${p}/`), at = paths.findIndex((p, i) => i > 0 && inner(p)), moon = [...moons].find(([p]) => inner(p))?.[1], from = old.way.stops[0].ball;
      rest = Math.max(0, moon ? moon.of : at);
      if (old.open === paths[at]) shared = { from, size: 1, to: way.stops[at].ball, grown: 1 };
      else if (moon && moons.has(old.open)) shared = { from, size: 1, to: moon.ball, grown: moon.size };
    }
    const goal = way.stops[rest], resized = !!old.room && (old.room.w !== w || old.room.h !== h || old.room.screen.w !== screen.w);
    this.s = this.goal = rest;
    this.v = this.dir = this.hand = 0;
    this.ghosts = [];
    if (calm || (same && resized)) {
      this.flight = null;
      this.off.now = this.off.from = this.off.to = [this.off.now[0], 0, this.off.now[2]];
      this.cam = this.was = goal.cam;
      this.station(goal.cam);
      return !same;
    }
    let from: Camera;
    if (first) {
      // The map is opened: out of the depth of space down to our own horizon.
      from = { at: plus(goal.ball, by(goal.cam.turn, [1.5, 1.9, 7.6])), turn: join(goal.cam.turn, turnOf([-0.16, 0.12, 0.2])) };
      this.off = { from: [0, 0, 0], to: [0, 0, 0], now: [0, 0, 0] };
    } else {
      const k = shared ? shared.grown / shared.size : 1;
      let away = shared ? plus(this.cam.at, shared.from, -1).map((v) => v * k) : by(this.cam.turn, [0, 0.4, 8.5]);
      // From the end of a long way back to the planet we came out of: from no further than it can be seen in the mist.
      if (long(away) > 8.5) away = unit(away).map((v) => v * 8.5);
      const to = shared?.to ?? goal.ball, at = plus(to, away);
      from = { at, turn: this.cam.turn };
      const off = plus(plus(this.cam.at, this.off.now), at, -1);
      this.off = { from: off, to: [off[0], 0, off[2]], now: off };
      const there = (p: V3) => (shared ? plus(to, plus(p, shared.from, -1), k) : plus(at, plus(p, this.cam.at, -1)));
      const keep = shared ? (kind === "into" ? hub.path : kind === "along" ? paths[rest] : old.open) : "";
      for (const b of bodies.values()) if (b.orb && b.show > 0.05 && b.twig.path !== keep && b.world) this.ghosts.push({ orb: b.orb, ball: there(b.world.ball), size: b.world.size * k });
    }
    this.flight = { way: kind, at: 0, secs: first ? 3.4 : SECS[kind], from, to: goal.cam, ball: shared?.to ?? goal.ball };
    this.cam = this.was = from;
    this.station(goal.cam);
    return true;
  }
  /** Turned so that the black hole or the sun is where the picture wants it. */
  private turned(look: Look, up: number, { screen, w, h }: Room): M3 {
    const at = look.hole ?? look.sun;
    if (!at) return lookOf({ yaw: look.yaw ?? 0, pitch: look.pitch ?? 0, roll: look.roll });
    return lookOf(aimed((at[0] + w / 2 + screen.left) / screen.w, (at[1] + up + h / 2 + screen.top) / screen.h, look.roll, screen.w, screen.h, look.hole ? HOLE : SUNWARD));
  }
  /** Tells the scene behind where the camera is going to rest: the fine picture of its clouds is made there. */
  private station(cam: Camera) {
    voyage.rest(this.open, cam, this.off.to);
  }

  /** The hand moves on along the way, by so many pixels of a wheel. */
  scroll(by: number) {
    this.drag(Math.min(1.4, Math.max(-1.4, by * WHEEL)));
    this.hand = REST_SECS;
  }
  /** The same by a part of the way to the next stop; it comes to rest after `free`. */
  drag(by: number) {
    if (!by || this.taker) return;
    const last = this.paths.length - 1;
    // Still on the way in: as soon as we are there it goes on to the next one (what is left of an old turn does not count).
    if (this.flight) return void (this.flight.at > 0.35 && (this.goal = Math.min(last, Math.max(0, this.s + Math.sign(by)))));
    this.goal = Math.min(last, Math.max(0, Math.min(this.s + 2.4, Math.max(this.s - 2.4, this.goal + by))));
    this.dir = by;
    this.hand = Infinity;
  }
  /** The hand lets go. `calm`: it is there at once. */
  release(calm = false) {
    if (calm && this.hand) this.goal = settled(this.goal, this.dir, this.paths.length - 1);
    if (this.hand) this.hand = calm ? 0 : 1e-3;
  }
  /** To the stop of this one (or of the planet it goes round). */
  go(path: string): boolean {
    const at = this.moons.get(path)?.of ?? this.paths.indexOf(path);
    if (at < 0 || this.taker) return false;
    this.dir = this.hand = 0;
    if (this.goal === at) return false;
    this.goal = at;
    if (!this.flight) this.station(this.way.stops[at].cam);
    return true;
  }
  /** The next stop, or the one before it. */
  beside = (path: string, by: number): string | null => this.paths[(this.moons.get(path)?.of ?? this.paths.indexOf(path)) + by] ?? null;
  /** The one we stand before, or are going to. */
  get at() {
    return this.paths[Math.min(this.paths.length - 1, Math.max(0, Math.round(this.goal)))];
  }
  get stops() {
    return this.paths.length;
  }
  /** How far along the way, for the row of names. */
  get part() {
    return this.s;
  }
  /** Its words are said now: we stand before it, or nearly. */
  said(path: string) {
    const at = this.paths.indexOf(path), { flight } = this;
    return at >= 0 && (flight ? this.goal === at && flight.at > 0.8 : Math.abs(this.s - at) < 0.15 && Math.abs(this.goal - at) < 0.5);
  }
  tale(path: string): Tale | null {
    return this.shots[this.paths.indexOf(path)]?.tale ?? null;
  }
  /** From where to where its words stand beside it. */
  words(path: string): [number, number] | null {
    const tale = this.tale(path), half = (this.room?.w ?? 0) / 2;
    return tale && tale.way !== "under" && tale.way !== "horizon" ? [tale.left - half, tale.left + tale.width - half] : null;
  }
  /** One of the small ones round a planet. */
  moon = (path: string) => this.moons.has(path);
  carry(taker: string | null) {
    this.taker = taker;
  }

  /** Goes on by so many seconds; true while the camera is on its way. */
  step(dt: number, floats: boolean, calm = false): boolean {
    this.t += floats ? dt : 0;
    this.dt = dt;
    this.takes += ((this.taker ? 1 : 0) - this.takes) * (calm ? 1 : Math.min(1, dt * 7));
    if (!this.paths.length) return false;
    let own: Camera, near = 1;
    if (this.flight && !calm) {
      const f = this.flight;
      f.at = Math.min(1, f.at + dt / f.secs);
      own = cameraOf(f);
      near = part(f.at, 0.7, 1);
      const e = part(f.at, 0, 0.9);
      this.off.now = this.off.from.map((v, i) => v + (this.off.to[i] - v) * e);
      if (f.at >= 1) {
        this.flight = null;
        this.ghosts = [];
        if (Math.round(this.goal) !== Math.round(this.s)) this.station(this.way.stops[Math.round(this.goal)].cam);
      }
    } else {
      this.flight = null;
      if (this.hand > 0 && this.hand < Infinity && (this.hand -= dt) <= 0) {
        this.hand = 0;
        this.goal = settled(this.goal, this.dir, this.paths.length - 1);
      }
      const was = Math.round(this.goal);
      [this.s, this.v] = calm ? [was, 0] : travel(this.s, this.v, this.goal, dt);
      own = cameraOn(this.way, this.s);
      near = 1 - part(Math.abs(this.s - Math.round(this.s)), 0, 0.3);
      if (this.stood !== `${this.open}|${was}`) this.station(this.way.stops[was].cam);
      this.stood = `${this.open}|${was}`;
    }
    // It is never quite still: at a stop it swings slowly round the planet, which stays where it is on the screen.
    const [a, b] = swayAt(this.t), ball = this.flight?.ball ?? this.way.stops[Math.round(this.s)].ball, swing = turnOf([b * 0.024 * near, a * 0.05 * near, 0]), turn = join(own.turn, swing);
    const from = back(own.turn, plus(own.at, ball, -1));
    this.was = this.cam;
    this.cam = calm ? own : { at: plus(ball, by(turn, from)), turn };
    // How fast: over the ground, and round.
    const run = dt > 0 ? long(plus(this.cam.at, this.was.at, -1)) / dt : 0, round = dt > 0 ? Math.acos(Math.min(1, Math.max(-1, [0, 1, 2].reduce((sum, i) => sum + this.cam.turn[6 + i] * this.was.turn[6 + i], 0)))) / dt : 0;
    const fast = this.flight ? Math.max(rushOf(this.flight) * 0.9, Math.min(1, run / 11)) : Math.min(1, Math.max(run / 9, round / 2.2));
    this.rush = calm ? 0 : this.rush + (fast - this.rush) * Math.min(1, dt * 14);
    const moves = !!this.flight || this.s !== this.goal || this.hand > 0;
    voyage.see(this.cam, this.off.now, { moving: moves, rush: this.rush, hole: DARK });
    return moves || Math.abs(this.takes - (this.taker ? 1 : 0)) > 0.01;
  }
  private stood = "";
  /** Nothing is said while the camera flies. */
  get flies() {
    return !!this.flight && this.flight.at < 0.8;
  }

  /** Where each planet is on the screen at this moment. */
  see(bodies: Iterable<Body>) {
    const { lens, flight, s } = this;
    for (const b of bodies) {
      const { path } = b.twig, at = this.paths.indexOf(path), moon = this.moons.get(path), of = moon ? moon.of : at;
      Object.assign(b, { x: 0, y: 0, size: 0, deep: 0, show: 0, world: undefined, seen: undefined });
      if (of < 0) continue;
      const ball = moon?.ball ?? this.way.stops[at].ball, size = moon?.size ?? 1;
      let seen = seenAt(lens, this.cam, ball, size);
      // Only the one we go to: the next one is in the mist until the last is behind us.
      const out = s - of;
      let show = flight ? (of === Math.round(this.goal) || (flight.way === "along" && Math.abs(out) < 0.5) ? 1 : 0) : part(out, -0.8, -0.42) * (1 - part(out, 0.55, 0.75));
      if (moon) show *= flight ? part(flight.at, 0.72, 1) : 1 - part(Math.abs(out), 0.1, 0.36);
      if (path === this.taker || (this.takes > 0.01 && b.twig.takes && at !== Math.round(s))) {
        // It waits at the other side for the one in the hand.
        const { side } = this.shots[Math.round(s)], [x, y, r] = [-side * this.room!.w * 0.27, 0, 92];
        seen = { x, y, r, at: placeAt(lens, x, y, r), far: 2, ahead: true };
        show = this.takes;
      }
      // In the hand, or on its way back out of it: small, where the hand is, and before everything else.
      const { m } = b, off = Math.abs(m.x) + Math.abs(m.y);
      if (off > 0.5 || m.g < 0.97) {
        const [x, y, r] = [seen.x + m.x, seen.y + m.y, Math.max(1, seen.r * m.g)];
        seen = { x, y, r, at: placeAt(lens, x, y, r), far: 1.2, ahead: true };
      } else if (moon && m.g !== 1) seen = seenAt(lens, this.cam, ball, size * m.g);
      if (!seen.ahead || show <= 0) continue;
      Object.assign(b, { x: seen.x, y: seen.y, size: seen.r, deep: seen.far * size, show, world: { ball, size }, seen });
    }
  }
  /** What was in sight before the flight. */
  *left(): Generator<Orb> {
    const { flight } = this;
    if (!flight) return;
    const show = 1 - part(flight.at, 0, 0.24);
    if (show <= 0) return;
    for (const g of this.ghosts) {
      const seen = seenAt(this.lens, this.cam, g.ball, g.size);
      if (seen.ahead) yield { ...g.orb, x: seen.x, y: seen.y, r: seen.r, place: seen.at, far: seen.far * g.size, show: show * g.orb.show, felt: false };
    }
  }
  /** Where one stands when all is at rest, from the middle of the map. */
  rest(path: string) {
    const at = this.paths.indexOf(path), moon = this.moons.get(path), stop = this.way.stops[moon ? moon.of : at];
    if (!stop) return null;
    const { x, y, r } = moon ? seenAt(this.lens, stop.cam, moon.ball, moon.size) : this.shots[at];
    return { x, y, r };
  }
  /** Mist along the way: before each planet and behind it, and between them, so that every one comes out of it. */
  private mists(): Mist[] {
    const all: Mist[] = [], { stops, gates } = this.way, here = Math.round(this.s);
    const put = (at: V3, size: number, thick: number, seed: number) => {
      const place = back(this.cam.turn, plus(at, this.cam.at, -1)), far = -place[2];
      const show = thick * part(far, 0.35, 1.5) * (1 - part(far, 9, 15));
      if (show > 0.01) all.push({ place, size, show, seed });
    };
    for (let i = Math.max(0, here - 1); i <= Math.min(stops.length - 1, here + 1); i++) {
      const { cam, ball, side } = stops[i], deep = long(plus(ball, cam.at, -1)), own = seedOf(this.paths[i]);
      const from = (x: number, y: number, z: number) => plus(cam.at, by(cam.turn, [x, y, -z]));
      const at = back(cam.turn, plus(ball, cam.at, -1));
      if (deep > 1.6) {
        put(from(at[0] - side * 0.9, at[1] - 1.05, -at[2] - 0.75), 1.9, 0.5, own);
        put(from(at[0] + side * 0.7, at[1] - 1.2, -at[2] - 0.35), 1.6, 0.42, own + 0.3);
      }
      put(from(at[0] - side * 2.6, at[1] - 0.6, -at[2] + 2.4), 4.2, 0.5, own + 0.5);
      put(from(at[0] + side * 1.6, at[1] + 1.4, -at[2] + 3.4), 4.6, 0.36, own + 0.7);
      const gate = gates[i], next = stops[i + 1];
      if (!gate) continue;
      for (let k = 0; k < 5; k++) {
        const u = 0.12 + k * 0.2, turn = own * 9 + k * 2.4;
        put(plus(plus(gate, plus(next.cam.at, gate, -1), u), [Math.cos(turn) * 1.35, Math.sin(turn * 1.7) * 0.85 - 0.25, Math.sin(turn) * 1.35]), 1.5 + (k % 3) * 0.5, 0.5, own + k * 0.17);
      }
    }
    return all;
  }
  /** The canvas over the whole window, where the map is on it, and the camera that sees it. */
  get view(): Omit<View, "dpr" | "soon"> {
    const { lens, room } = this, { w, h } = room!.screen;
    return { w, h, x: -lens.x, y: -lens.y, f: lens.f, cam: this.cam, was: this.was, dt: this.dt, rush: this.rush, mists: this.mists(), turn: this.way.stops[Math.round(this.goal)].cam.turn };
  }
}
