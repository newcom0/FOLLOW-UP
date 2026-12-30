// The galaxy: every circle is a planet (shared/space), drawn by the graphics card on a canvas of its own, one at a time
// on a journey through space (../free-map.ts). At home one stands over one's own blue world; the overview is the great
// ringed one; what is finished is a grey moon; something that can be made is still a small core in the wide disc of dust
// that will be a planet one day. The scene behind
// them, with the clouds, the sun and the black hole, is seen by the same camera (shared/scenes/galaxy.ts).
import { openCard } from "@/shared/space/card";
import { axisOf, back, flip, frontOf, join, long, part, plus, turnOf, unit, type M3, type V3 } from "@/shared/space/flight";
import { kindFor, KINDS, seedOf, type KindKey } from "@/shared/space/kinds";
import { makeLands, type Glass } from "@/shared/space/land";
import { makePlanets, type Globe, type Puff } from "@/shared/space/planets";
import { farAt, HOLE, SUNWARD } from "@/shared/space/voyage";
import { FreeMap } from "../free-map";
import { TURN, type Dress, type Layer, type Mist, type Orb, type View } from "./base";

const ICE = "#cfe4ff";
/** The worlds that were given out: a circle keeps its own, also after a reload, and those beside it have others. */
const WORLDS = "p3.worlds", given = new Map<string, KindKey>(kept());
function kept(): [string, KindKey][] {
  try {
    return (JSON.parse(sessionStorage.getItem(WORLDS) ?? "[]") as [string, KindKey][]).filter(([, kind]) => kind in KINDS);
  } catch {
    return [];
  }
}
let writes = 0;
const keep = () => {
  clearTimeout(writes);
  writes = window.setTimeout(() => {
    try {
      sessionStorage.setItem(WORLDS, JSON.stringify([...given].slice(-400)));
    } catch {
      // Without a store they are given out anew.
    }
  }, 600);
};
/** How fine the maps of a planet are that is this large on the screen. One's own, the largest, is finer still where the computer has the memory for it. */
const sideFor = (r: number, home: boolean) => (r > 620 ? (home && r > 900 && ((navigator as { deviceMemory?: number }).deviceMemory ?? 4) >= 8 ? 1536 : 1024) : r > 240 ? 768 : r > 110 ? 512 : 256);
/** A planet leans over, to one side or the other: so its warm lands are seen, not its ice. */
const lean = (seed: number) => (seed < 0.5 ? -1 : 1) * (0.35 + Math.abs(seed - 0.5) * 1.5);
/** The sun stands a little more on our side than it truly does, or most of a planet would be night. One that has the sun
    behind it stays a crescent; on a phone, where the sun is hardly ever in the picture, none does. */
const round = ([x, y, z]: number[], phone: boolean) => unit([x, y, z + (phone ? 0.95 : 0.52 * part(z, -1.05, -0.45))] as V3);
/** The world of a circle: the home is the blue one, the overview the great violet one, what is finished a moon. */
function worldOf(k: Pick<Orb, "arm" | "hue" | "second" | "done" | "path">): KindKey {
  if (k.arm === "dash") return "umber";
  if (k.hue === undefined) return "home";
  if (k.second || k.done) return k.second ? "crown" : "moon";
  let own = given.get(k.path);
  if (own) return own;
  const at = k.path.lastIndexOf("/"), beside = k.path.slice(0, at + 1);
  const taken = [...given].filter(([path]) => path.startsWith(beside) && !path.includes("/", at + 1)).map(([, kind]) => kind);
  // In the sky of a planet hangs no second one like it, and the first in every sky is not always of the same kind.
  const up = k.path.slice(0, Math.max(0, at)), under = given.get(up);
  given.set(k.path, (own = kindFor(k.hue + (under ? Math.floor(seedOf(up) * 6) : 0), k.path.slice(at + 1), under ? [...taken, under] : taken)));
  keep();
  return own;
}

/** The mist: violet and blue in the dark, gold towards the sun, red gold towards the black hole. As light. */
const DIM: V3 = [0.03, 0.03, 0.082], GOLD: V3 = [0.62, 0.38, 0.2], FIRE: V3 = [0.42, 0.15, 0.05];
/** So many seconds of a movement are on one picture: what goes fast is drawn out, as on film. */
const SHUTTER = 0.024;
/** Over one's own world it is always early: the edge of the night lies across it, and its towns are still lit. */
const DAWN = unit([-0.8, 0.02, -0.6]);

function layer(canvas: HTMLCanvasElement): Layer | null {
  const gl = openCard(canvas, true);
  if (!gl) return null;
  let bad = false;
  const planets = makePlanets(gl, (why) => {
    bad = true;
    if (process.env.NODE_ENV !== "production") console.error(why);
  });
  // The ground of the planet we are down on. Without one the rest goes on.
  const lands = makeLands(gl, (why) => {
    if (process.env.NODE_ENV !== "production") console.error(why);
  }, Math.min(window.innerWidth, window.innerHeight) > 600);
  /** How long a picture took lately, in seconds, and since when that is counted. */
  let slow = 0, counted = 0;
  canvas.addEventListener("webglcontextlost", () => (bad = true));
  /** How far each has turned round itself, how much the mouse is on it, and how it was turned to us when it was first seen. */
  const turns = new Map<string, { turn: number; felt: number; base: M3 }>();

  /** One that is not there yet, as large in its disc as this. */
  const CORE = 0.4, coming = (k: Orb) => k.arm === "dash";
  const ringsOf = (kind: KindKey, k: Orb): Globe["rings"] =>
    k.moon ? undefined : coming(k) ? [1.3, 2.9] : kind === "crown" ? [1.24, 2.2] : (kind === "giant" || kind === "slate") && seedOf(`${k.path}o`) > 0.3 ? [1.28, 1.72] : undefined;

  /** What the mist looks like in this direction. */
  const lightAt = (place: V3, sun: V3, hole: V3): number[] => {
    const to = unit(place), a = Math.max(0, to[0] * sun[0] + to[1] * sun[1] + to[2] * sun[2]), b = Math.max(0, to[0] * hole[0] + to[1] * hole[1] + to[2] * hole[2]);
    return DIM.map((v, i) => v + GOLD[i] * (a ** 5 * 0.75 + a ** 40) + FIRE[i] * b ** 14);
  };
  const puff = (m: Mist, view: View, sun: V3, hole: V3): Puff & { deep: number } => {
    const deep = -m.place[2];
    return { x: view.w / 2 + (view.f * m.place[0]) / deep, y: view.h / 2 - (view.f * m.place[1]) / deep, r: (view.f * m.size) / deep, light: lightAt(m.place, sun, hole), thick: m.show, seed: m.seed % 1, deep };
  };
  /** A planet with its light, as the camera sees it from where it is. */
  const globe = (k: Orb, view: View, sun: V3, hole: V3, t: number): Globe => {
    // In the sky of a ground its air lies before it: at day its dark side is as bright as the sky.
    const air = view.down && !k.held && lands.has(view.down.kind) ? lands.air(view.down, k.place) : null;
    const kind = worldOf(k), seed = seedOf(k.path), was = turns.get(k.path)!, home = kind === "home", rings = ringsOf(kind, k), size = k.r / (view.f / Math.sqrt(Math.max(1.0001, long(k.place) ** 2 - 1)) || 1);
    // Its own front, then the camera, then how space lay when it was first seen: it does not turn with us.
    const front = frontOf(k.place), from = join(flip(was.base), join(view.cam.turn, front));
    const deep = k.far * (size || 1);
    return {
      kind, x: k.x + view.w / 2 + view.x, y: k.y + view.h / 2 + view.y, r: k.r, far: long(k.place), from,
      spin: (home ? 1.6 : seed * TURN) + was.turn, pitch: home ? 0.4 : rings ? 0.26 : 0.1 + seed * 0.3, roll: home ? -1.2 : rings ? -0.3 + seedOf(`${k.path}t`) * 0.2 : lean(seedOf(`${k.path}r`)) * ("belts" in KINDS[kind] ? 0.45 : 1),
      rings, drift: t * 0.006 + seed * 5, alpha: k.show, bright: 1 + was.felt * 0.12, grey: k.done ? 0.4 : coming(k) ? 0.3 : 0,
      sun: home ? back(front, back(view.cam.turn, DAWN)) : round(back(front, sun), view.w < 700), fire: [...back(front, hole), home ? 0.42 : 0.8],
      mist: air ? [air[0] * 0.62, air[1] * 0.62, air[2] * 0.62, Math.min(0.5, air[3] * 0.6) * view.down!.show] : [...lightAt(k.place, sun, hole), coming(k) ? 0.24 : part(deep, 6, 16) * 0.9],
    };
  };
  /** The moons of the larger ones, that nobody presses: behind it and before it, and their shadow on it. */
  const moons = (k: Orb, g: Globe, view: View, t: number): Globe[] => {
    const seed = seedOf(`${k.path}m`);
    if (g.kind === "home" || k.moon || k.done || coming(k) || k.r < 30 || seed < 0.3) return [];
    const all: Globe[] = [], front = frontOf(k.place), shades: number[][] = [];
    for (let i = 0; i < (seed > 0.7 ? 2 : 1); i++) {
      // Their paths lie in space, not on the screen.
      const out = (g.rings ? g.rings[1] + 0.2 : 1.5) + i * 0.45, a = t * (0.09 - i * 0.03) * (seed > 0.55 ? 1 : -1) + seed * 40 + i * 2.4, size = i ? 0.055 : 0.1;
      const space = [Math.cos(a) * out, Math.sin(a * 1 + seed * 7) * 0.16 * out, Math.sin(a) * out], at = back(front, back(view.cam.turn, space));
      const deep = Math.max(0.2, long(k.place) - at[2]), scale = long(k.place) / deep, x = g.x + at[0] * k.r * scale, r = k.r * size * scale;
      const [from, to] = k.words?.map((v) => v + view.w / 2 + view.x) ?? [1e6, 1e6], clear = part(Math.max(from - x, x - to), r, r + 70);
      if (clear <= 0) continue;
      all.push({ kind: i ? "umber" : "moon", x, y: g.y - at[1] * k.r * scale, r, spin: a, pitch: 0.2, roll: 0, alpha: g.alpha! * part(deep, 0.3, 0.9) * clear, sun: g.sun, fire: g.fire, mist: g.mist, far: at[2] > 0 ? 9 : -9, shades: [[-at[0] / size, -at[1] / size, -at[2] / size, 1 / size]] });
      shades.push([...at, size]);
    }
    g.shades = shades;
    return all;
  };

  return {
    holds: (k) => !bad && planets.has(worldOf(k)),
    landed: (kind) => !bad && lands.has(kind),
    draw(all, view, t, dt) {
      const { w, h, cam, was: before } = view, dpr = Math.min(1.5, view.dpr);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      if (bad) return false;
      // What we stand before is made first and as fine as it is seen; then the ones beside it on the way, before we are there.
      for (const k of [...all].sort((a, b) => b.r - a.r)) planets.want(worldOf(k), sideFor(k.r * dpr, worldOf(k) === "home"));
      if (!view.rush) for (const k of view.soon) planets.want(worldOf(k), w > 700 ? 768 : 512);
      planets.want("moon", 256);
      for (const kind of view.next) lands.want(kind);
      // The planets first: they are on the screen already.
      const more = planets.work() && !view.clouds ? true : lands.work();
      const down = view.down && lands.has(view.down.kind) ? view.down : null, wide = [w / 2 / view.f, h / 2 / view.f] as const, glass: Glass = { w: canvas.width, h: canvas.height, wide, time: t };
      if (down && dt > 0) {
        slow += (Math.min(dt, 0.1) - slow) * 0.03;
        if (++counted > 120 && slow > 0.027) {
          lands.coarser();
          counted = 0;
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (turns.size > 400) turns.clear();
      const sun = back(cam.turn, SUNWARD), hole = back(cam.turn, HOLE);
      const list: { deep: number; what: Globe | Puff; held?: boolean }[] = view.mists.map((m) => puff(m, view, sun, hole)).map((p) => ({ deep: p.deep, what: p }));
      let near = 5;
      for (const one of all) {
        const k = coming(one) ? { ...one, r: one.r * CORE, place: one.place.map((v) => v / CORE) } : one;
        const was = turns.get(k.path) ?? { turn: 0, felt: 0, base: view.turn };
        was.felt += (+k.felt - was.felt) * Math.min(1, dt * 6);
        // One's own world shows its coasts and their lights: it hardly turns.
        was.turn += dt * (worldOf(k) === "home" ? 0.0015 : 0.012 + was.felt * 0.05);
        turns.set(k.path, was);
        if (coming(k)) for (let i = 0; i < 6; i++) {
          const a = i * 1.05 + was.turn * 2, out = 0.45 + 0.3 * (i % 2), p = puff({ place: plus(one.place, [Math.cos(a) * out, Math.sin(a) * out * 0.42, 0.3 * Math.sin(a * 2)]), size: 0.85, show: 0.6 * k.show, seed: i * 0.17 }, view, sun, hole);
          list.push({ deep: p.deep, what: { ...p, light: p.light.map((v, j) => v * 1.6 + [0.16, 0.1, 0.075][j]) } });
        }
        const g = globe(k, view, sun, hole, t);
        list.push({ deep: k.far, what: g, held: k.held }, ...moons(k, g, view, t).map((m) => ({ deep: k.far - (m.far! > 0 ? 0.01 : -0.01), what: m, held: k.held })));
        if (!k.moon && k.show > 0.3) near = Math.min(near, Math.max(0.5, k.far - 0.7));
      }
      list.sort((a, b) => b.deep - a.deep);
      const at = farAt(cam.turn, SUNWARD), x = w / 2 + (at?.[0] ?? 0) * view.f, y = h / 2 - (at?.[1] ?? 0) * view.f;
      // How much of the sun is seen beside the planets.
      let free = 0;
      if (at) for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = Math.sqrt(i / 8) * view.f * 0.03, [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        if (!list.some(({ what: g }) => "kind" in g && Math.hypot(px - g.x, py - g.y) < g.r)) free += 1 / 9;
      }
      const edge = at ? part(Math.min(x, w - x, y, h - y), -w * 0.12, w * 0.05) : 0;
      let smear = null, spun: M3 | null = null;
      if (view.rush > 0.03 && view.dt > 0) {
        const share = Math.min(3, SHUTTER / Math.max(view.dt, 0.004)), spin = turnOf(axisOf(join(flip(before.turn), cam.turn)).map((v) => v * share)), step = back(before.turn, plus(cam.at, before.at, -1)).map((v) => v * share);
        if (view.rush > 0.12) spun = spin;
        smear = { back: spin, step, deep: near, x: w / 2, y: h / 2, f: view.f };
      }
      const light = at && { x, y, power: free * edge }, what = (held: boolean) => list.filter((o) => !down || !!o.held === held).map((o) => o.what);
      if (!down) planets.draw(what(false), { w, h, dots: dpr, sun: light, smear }, t);
      else {
        // Its air, the planets in it, the clouds before them, and the ground, which hides those that are only coming up.
        lands.sky(down, glass);
        planets.draw(what(false), { w, h, dots: dpr, smear }, t);
        lands.sky(down, glass, true);
        lands.ground(down, glass, spun);
        planets.draw([], { w, h, dots: dpr, sun: light && { ...light, power: light.power * (1 - down.show + down.show * 0.7 * lands.sunny(down)) } }, t);
        lands.shade(down, glass);
        planets.draw(what(true), { w, h, dots: dpr }, t);
      }
      if (view.clouds) lands.rush(view.clouds.kind, view.clouds.thick, view.clouds.fallen, view.clouds.hot, glass);
      return more;
    },
    free() {
      planets.free();
      lands.free();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

export const dress: Dress = {
  free: () => new FreeMap((t) => worldOf({ path: t.path, arm: t.arm, done: t.done, second: t.second && !t.left, hue: t.parent === null ? undefined : (t.tone ?? 0) })),
  layer,
  // Only from a circle to a card or a form that belongs to it: a thin ray of light.
  link(g, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, from = a.r + 8;
    if (d <= from + 4) return;
    const light = g.createLinearGradient(a.x, a.y, b.x, b.y);
    light.addColorStop(0, "rgb(207 228 255 / 0)");
    light.addColorStop(1, ICE);
    g.strokeStyle = light;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(a.x + (dx / d) * from, a.y + (dy / d) * from);
    g.lineTo(b.x, b.y);
    g.stroke();
  },
  knot(g, k, _from, t, seed) {
    const show = k.show ?? 1;
    if (show <= 0.01) return;
    if (k.arm === "dash") {
      // A world that is not there yet, until its picture is made: dust that turns round nothing.
      const glow = g.createRadialGradient(k.x, k.y, 0, k.x, k.y, k.r * 1.25);
      glow.addColorStop(0, "rgb(120 96 214 / 0.5)");
      glow.addColorStop(0.65, "rgb(82 62 170 / 0.32)");
      glow.addColorStop(1, "rgb(60 40 140 / 0)");
      g.globalAlpha = show;
      g.fillStyle = glow;
      g.beginPath();
      g.arc(k.x, k.y, k.r * 1.25, 0, TURN);
      g.fill();
      g.fillStyle = ICE;
      for (let i = 0; i < 60; i++) {
        const far = k.r * (0.82 + 0.34 * seedOf(`d${i}`)), a = i * 2.399 + t * (0.5 - 0.22 * (far / k.r)) + seed, size = 0.8 + 1.3 * seedOf(`${i}s`);
        g.globalAlpha = show * (0.3 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.9)));
        g.fillRect(k.x + Math.cos(a) * far - size / 2, k.y + Math.sin(a) * far - size / 2, size, size);
      }
      g.globalAlpha = 1;
      return;
    }
    // Until its surface is made, or without a graphics card: a ball with the same light.
    const kind = worldOf(k as Orb), { ground, air } = KINDS[kind], own = kind === "home";
    // Day at the side of the sun, dusk, and night; its edge is its thin air.
    const ball = g.createLinearGradient(k.x - k.r * 0.86, k.y - k.r * 0.5, k.x + k.r * 0.8, k.y + k.r * 0.42);
    for (const [at, color] of [[0, own ? "#9cc4e6" : ground[4]], [0.2, own ? "#4d86b8" : ground[3]], [0.4, own ? "#1d4a78" : ground[2]], [0.58, ground[own ? 0 : 1]], [0.76, "#090a1c"], [1, "#04050f"]] as const) ball.addColorStop(at, color);
    const rim = g.createRadialGradient(k.x - k.r * 0.05, k.y - k.r * 0.03, k.r * 0.8, k.x, k.y, k.r);
    rim.addColorStop(0, `${air}00`);
    rim.addColorStop(1, `${air}8c`);
    g.globalAlpha = show;
    g.beginPath();
    g.arc(k.x, k.y, k.r, 0, TURN);
    for (const paint of [ball, rim]) {
      g.fillStyle = paint;
      g.fill();
    }
    g.globalAlpha = 1;
  },
  ring() {},
};
