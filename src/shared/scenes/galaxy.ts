// The galaxy (Yasser, 27 December 2026: "make it so advanced, real and realistic… like travelling between planets"): a
// real volume of clouds that the camera flies through, stars, glittering dust, and planets with a relief of their own.
// The graphics card makes it (shared/space). On the sign-in page the great ringed planet is the picture; behind the map
// there is only space, because there the circles themselves are the planets; behind pages of words one planet, far away.
import { openCard } from "@/shared/space/card";
import { KINDS, seedOf, type KindKey } from "@/shared/space/kinds";
import { makePlanets, type Globe } from "@/shared/space/planets";
import { makeSpace } from "@/shared/space/space";
import { aimed, placeOf, voyage } from "@/shared/space/voyage";
import { between, disc, ease, rnd, TURN, type Fitted, type Painter, type Point, type Stage } from "./stage";

/** A planet of the scene: where on the screen it stands (0 to 1), its size in heights of the screen, and how far away it is. */
interface World {
  kind: KindKey;
  x: number;
  y: number;
  r: number;
  far: number;
  rings?: readonly [number, number];
  /** The moons that go round it: how far, how large (in its own size), how fast. */
  moons?: readonly (readonly [number, number, number])[];
}
interface Placed extends World {
  at: number[];
  size: number;
  /** How much the hand is on it, and how far it has turned because of that. */
  felt: number;
  turn: number;
}

/** The sign-in page: the words are in the middle, one great world beside them, and its moon ("not all the planets together"). */
const DOOR: World[] = [
  { kind: "moon", x: 0.068, y: 0.155, r: 0.027, far: 15 },
  { kind: "crown", x: 0.122, y: 0.5, r: 0.185, far: 9, rings: [1.28, 1.9] },
];
const DOOR_SMALL: World[] = [{ kind: "crown", x: 0.86, y: 0.135, r: 0.075, far: 9, rings: [1.28, 2.3] }];
/** The black hole over the sign-in page: where on the screen (0 to 1), and its radius in heights of it. */
const DARK = { wide: { x: 0.81, y: 0.25, r: 0.033 }, tall: { x: 0.3, y: 0.115, r: 0.0125 } };
/** How long the sign-in page flies in, a flight to another node, and to another page. */
const SECS = { door: 5.5, map: 1.5, site: 1.3 };
const FAR_ONES = (Object.keys(KINDS) as KindKey[]).filter((k) => k !== "moon" && k !== "regent");

/** The card with the space and the planets on it. */
interface Card extends Fitted {
  space: ReturnType<typeof makeSpace>;
  planets: ReturnType<typeof makePlanets>;
  dots: () => number;
  /** The card did not take a shader: the simpler picture is shown. */
  broken: () => boolean;
}
function makeCard(canvas: HTMLCanvasElement): Card | null {
  const gl = openCard(canvas);
  if (!gl) return null;
  let bad = false, dots = 1;
  const broken = (why: string) => {
    bad = true;
    if (process.env.NODE_ENV !== "production") console.error(why);
  };
  canvas.addEventListener("webglcontextlost", () => (bad = true));
  const space = makeSpace(gl, broken), planets = makePlanets(gl, broken);
  return {
    space, planets,
    dots: () => dots,
    broken: () => bad,
    fit(w, h, points) {
      // A phone has fine points: with fewer the stars are blots.
      if (Math.min(w, h) < 600) points = Math.min(window.devicePixelRatio || 1, points * 1.5);
      dots = points;
      canvas.width = Math.round(w * points);
      canvas.height = Math.round(h * points);
      space.fit(w, h, points);
    },
    free() {
      space.free();
      planets.free();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

export function galaxy(stage: Stage): Painter {
  const { w, h, place, small } = stage;
  const door = place === "door", site = place === "site";
  const card = stage.card(makeCard);
  let worlds: Placed[] = [];
  let come = 0, where = "", asked = false, busy = true, simple = false, plainOn: CanvasRenderingContext2D | null = null;
  const comets: { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number }[] = [];
  let next = 3 + rnd(7) * 5;
  const strength = { bright: door ? 1 : site ? 0.62 : 0.86, sparks: door ? 1 : site ? 0.6 : 0.9 };

  /** What there is to see from a place. */
  const stand = (path: string): World[] => {
    if (door) return small ? DOOR_SMALL : DOOR;
    // The map has planets of its own.
    if (!site) return [];
    const kind = FAR_ONES[Math.floor(seedOf(path) * FAR_ONES.length)];
    const ringed = kind === "crown" || kind === "giant" || kind === "slate";
    // In the dashboard it stands under the menu, where there is room; else half behind the sheet, at the far corner.
    const far = small || h < 860 || !document.querySelector(".nb-link");
    const at = far ? { x: stage.mirror ? 0.09 : 0.91, y: 0.86, r: 0.2 } : { x: stage.mirror ? 1 - 118 / w : 118 / w, y: 0.875, r: 0.05 };
    return [{ kind, ...at, far: 8, rings: ringed ? [1.3, 2.1] : undefined, moons: far ? [[1.5, 0.08, 0.2]] : undefined }];
  };
  /** Flies to the place of this path; `secs` 0: is there. */
  const go = (path: string, secs: number) => {
    if (!card) return;
    where = path;
    const eye = door ? doorway() : placeOf(path);
    card.space.go(eye, secs);
    const old = secs ? worlds : [];
    worlds = [
      ...old.slice(-3),
      ...stand(path).map((v) => ({ ...v, at: card.space.place(eye, v.x * 2 - 1, 1 - v.y * 2, v.far), size: (v.r * h) / card.space.per(v.far), felt: 0, turn: 0 })),
    ];
    for (const v of worlds) card.planets.want(v.kind, v.r * h > 110 ? 1024 : v.r * h > 40 ? 512 : 256);
    if (worlds.some((v) => v.moons)) card.planets.want("moon", 128);
  };
  const dark = small ? DARK.tall : DARK.wide;
  const doorway = () => ({ ...placeOf("door"), ...aimed(dark.x, dark.y, 0.2, w, h) });
  const path = () => (door ? "door" : site ? `site/${location.pathname}` : voyage.path() || "me");
  const map = place === "map";
  const flown = () => {
    const at = map ? voyage.post() : null;
    if (at) {
      where = path();
      card?.space.stand(at);
      return stage.again();
    }
    if (path() === where) return;
    go(path(), SECS[place]);
    stage.again();
  };
  const quiet = place === "map" ? voyage.on(flown) : () => {};
  if (card && !asked) {
    asked = true;
    if (door) {
      // It begins further back, and flies in.
      const eye = doorway();
      card.space.go({ ...eye, x: eye.x + 2.5, z: eye.z + 13, roll: eye.roll + 0.12 }, 0);
      go("door", SECS.door);
    } else {
      go(path(), 0);
      const at = map && voyage.post();
      if (at) card.space.stand(at);
    }
  }

  /** Every planet that is in sight now, the farthest first. */
  const globes = (t: number, dt: number, hand: Point | null): Globe[] => {
    const all: (Globe & { far: number })[] = [];
    for (const v of worlds) {
      const at = card!.space.seen(v.at);
      if (!at) continue;
      const r = v.size * at.per;
      // So near that it would be all of the screen: we are past it.
      const alpha = ease(-r, -h * 1.5, -h * 0.55) * come;
      if (alpha <= 0) continue;
      const on = hand && Math.hypot(hand.x - at.x, hand.y - at.y) < r * 1.08 ? 1 : 0;
      v.felt += (on - v.felt) * Math.min(1, dt * 5);
      v.turn += dt * (0.022 + v.felt * 0.5);
      const seed = seedOf(v.kind);
      const lean = v.rings ? { pitch: 0.24, roll: -0.21 } : { pitch: 0.2 + seed * 0.3, roll: -0.5 + seed * 0.6 };
      const bright = (site ? 0.55 : 1) * (1 + v.felt * 0.22);
      all.push({ kind: v.kind, x: at.x, y: at.y, r, spin: seed * TURN + v.turn, ...lean, rings: v.rings, alpha, bright, far: at.per });
      for (const [out, size, pace] of v.moons ?? []) {
        const a = t * pace + seed * 9 + out, z = Math.sin(a);
        all.push({ kind: "moon", x: at.x + Math.cos(a) * r * out, y: at.y + (z * 0.28 + Math.cos(a) * -0.18) * r * out, r: r * size, spin: a, pitch: 0.2, roll: 0, alpha, bright, far: at.per + z * 1e-3 });
      }
    }
    return all.sort((a, b) => a.far - b.far);
  };

  const comet = (at?: Point) => {
    const down = 0.32 + rnd(next, 3) * 0.3, way = rnd(next, 5) > 0.5 ? 1 : -1, v = (620 + 500 * rnd(next, 8)) * (small ? 0.7 : 1);
    comets.push({ x: at?.x ?? w * (way > 0 ? -0.05 + 0.5 * rnd(next, 1) : 1.05 - 0.5 * rnd(next, 1)), y: at?.y ?? h * 0.45 * rnd(next, 2), vx: Math.cos(down) * v * way, vy: Math.sin(down) * v, age: 0, life: 0.9 + 0.6 * rnd(next, 4), size: at ? 1.25 : 0.7 + 0.5 * rnd(next, 6) });
  };
  const drawComets = (g: CanvasRenderingContext2D, dt: number) => {
    for (let i = comets.length - 1; i >= 0; i--) {
      const c = comets[i];
      c.age += dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.age > c.life) {
        comets.splice(i, 1);
        continue;
      }
      const a = ease(c.age, 0, 0.12) * ease(-c.age, -c.life, -c.life * 0.45) * strength.bright, long = Math.min(0.24, c.age) * c.size;
      const [x, y] = [c.x - c.vx * long, c.y - c.vy * long];
      const tail = g.createLinearGradient(c.x, c.y, x, y);
      tail.addColorStop(0, `rgb(235 243 255 / ${a})`);
      tail.addColorStop(0.15, `rgb(170 190 255 / ${a * 0.55})`);
      tail.addColorStop(1, "rgb(120 90 255 / 0)");
      const [nx, ny] = [-c.vy, c.vx].map((v) => (v / Math.hypot(c.vx, c.vy)) * 1.5 * c.size);
      g.fillStyle = tail;
      g.beginPath();
      g.moveTo(c.x + nx, c.y + ny);
      g.lineTo(x, y);
      g.lineTo(c.x - nx, c.y - ny);
      g.fill();
      const glow = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, 9 * c.size);
      glow.addColorStop(0, `rgb(255 255 255 / ${a})`);
      glow.addColorStop(0.2, `rgb(200 215 255 / ${a * 0.5})`);
      glow.addColorStop(1, "rgb(120 120 255 / 0)");
      disc(g, c.x, c.y, 9 * c.size, "transparent");
      g.fillStyle = glow;
      g.fill();
    }
  };

  return {
    back(g) {
      g.clearRect(0, 0, w, h);
      plainOn = g;
      simple = !card || card.broken();
      if (simple) plain(g, w, h, place);
    },
    measure() {
      if (site) flown();
    },
    front(g, t, dt) {
      drawComets(g, dt);
      if (dt && (next -= dt) < 0) {
        next = 7 + rnd(t, 2) * 11;
        comet();
      }
      if (!card) return void (busy = false);
      if (card.broken()) {
        if (!simple && plainOn) plain(plainOn, w, h, place);
        simple = true;
        return void (busy = false);
      }
      const more = card.planets.work(), hand = stage.hand();
      const drawn = card.space.draw(dt, { cam: map ? voyage.here() : null, sun: map, hole: map ? (voyage.here()?.hole ?? 0) : door ? dark.r : 0, bright: strength.bright * ease(come, 0, 1), sparks: strength.sparks * ease(come, 0.2, 1), hand });
      busy = !drawn || more || !card.space.settled();
      if (!drawn) return;
      come = dt ? Math.min(1, come + dt / 0.9) : 1;
      card.planets.draw(globes(t, dt, hand), { w, h, dots: card.dots() }, t);
    },
    press(at) {
      if (at) comet(at);
    },
    less() {
      strength.sparks *= 0.8;
    },
    busy: () => busy,
    end: quiet,
  };
}

/** The galaxy without a graphics card: still, but the same place. */
function plain(g: CanvasRenderingContext2D, w: number, h: number, place: Stage["place"]) {
  const u = Math.max(w, h) / 1400, faint = place === "site" ? 0.6 : 1;
  const sky = g.createLinearGradient(0, 0, w * 0.3, h);
  for (const [at, c] of [[0, "#04030c"], [0.5, "#0a0d22"], [1, "#120a34"]] as const) sky.addColorStop(at, c);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    g.globalAlpha = (0.15 + 0.75 * rnd(i, 3) ** 2) * faint;
    disc(g, rnd(i, 1) * w, rnd(i, 2) * h, 0.4 + rnd(i, 4) ** 6 * 1.4, rnd(i, 5) > 0.8 ? "#ffe3c4" : "#d5e2ff");
  }
  const cloud = (x: number, y: number, r: number, color: string, a: number) => {
    const c = g.createRadialGradient(x, y, 0, x, y, r);
    c.addColorStop(0, color);
    c.addColorStop(1, "transparent");
    g.globalAlpha = a * faint;
    g.fillStyle = c;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  // A bank that falls to the right, made of many soft lights and darks; and islands over it.
  for (let i = 0; i < 150; i++) {
    const x = rnd(i, 11) * w * 1.1 - w * 0.05, deep = rnd(i, 12), top = h * (0.55 + 0.22 * (x / w) + 0.05 * Math.sin(x / (90 * u)));
    const color = ["#5b2fd0", "#3a1fa0", "#8f6fe0", "#1a0f4a", "#2a5f8f", "#7a2f50"][Math.floor(rnd(i, 13) ** 1.6 * 6)];
    cloud(x, top + deep * h * 0.5, (50 + 150 * rnd(i, 14)) * u, color, 0.2 + 0.25 * rnd(i, 15));
  }
  for (let i = 0; i < 26; i++) cloud(w * (0.45 + 0.4 * rnd(i, 21)), h * 0.12 * rnd(i, 22), (40 + 90 * rnd(i, 23)) * u, i % 3 ? "#4a2cb0" : "#a08be8", 0.2);
  g.globalAlpha = 1;
  if (place !== "door") return;
  for (const v of w < h ? DOOR_SMALL : DOOR) ball(g, v.x * w, v.y * h, v.r * h, KINDS[v.kind].ground, !!v.rings);
}

/** A planet by the hand: light from the upper left, and its rings behind and before it. */
export function ball(g: CanvasRenderingContext2D, x: number, y: number, r: number, ground: readonly string[], ringed = false) {
  const half = (front: boolean) => {
    for (const [far, wide, color] of [[1.45, 0.22, "rgb(141 108 240 / 0.6)"], [1.62, 0.02, "rgb(232 241 255 / 0.9)"], [1.78, 0.12, "rgb(106 79 214 / 0.45)"], [2.05, 0.015, "rgb(191 224 255 / 0.6)"], [2.25, 0.012, "rgb(191 224 255 / 0.4)"]] as const) {
      g.strokeStyle = color;
      g.lineWidth = wide * r;
      g.beginPath();
      g.ellipse(x, y, far * r, far * r * 0.24, 0.21, front ? 0 : Math.PI, front ? Math.PI : TURN);
      g.stroke();
    }
  };
  if (ringed) half(false);
  const c = g.createRadialGradient(x - r * 0.42, y - r * 0.5, r * 0.05, x - r * 0.1, y - r * 0.15, r * between(1.2, 1, 2));
  for (const [at, color] of [[0, ground[4]], [0.3, ground[3]], [0.58, ground[2]], [0.84, ground[1]], [1, "#0a0622"]] as const) c.addColorStop(at, color);
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, TURN);
  g.fill();
  if (ringed) half(true);
}
