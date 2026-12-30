// The mafia theme (30 December 2026): the back room after midnight. The room is a picture for each of its lights, made
// once by following the light through it (scripts/scenes/trace.mjs, mafia.glsl), and here the lights are mixed anew for
// every picture: the green lamp on the desk, the street through the blinds with a car that passes now and then, the red
// sign across the road, and the ember of the cigar with its smoke. The room stands still for the mouse: the ember glows
// under a hand, a press on the lamp puts it out or lights it, and a press elsewhere is a ring of smoke.
import { grain, type Pane } from "./pane";
import { between, disc, ease, rnd, type Box, type Painter, type Point, type Stage } from "./stage";

/** Where the eye stood for each picture, as in scripts/scenes/scenes.mjs: from it follows where on the screen a thing is. */
const VIEWS = {
  wide: { eye: [0, 0.62, -1.62], aim: [0, 0.4, 0.6], zoom: 2.9, w: 1920, h: 1080 },
  tall: { eye: [0.5, 0.68, -1.75], aim: [0.5, 0.5, 0.6], zoom: 2.05, w: 900, h: 1600 },
} as const;
type Shape = keyof typeof VIEWS;
/** lamp and street in their colours; rest: the red sign, the ember and the lit air of the room, one in each colour; air: how far things are, and where the window's glass is. */
const PARTS = ["lamp", "street", "rest", "air"] as const;
type Part = (typeof PARTS)[number];
type V3 = readonly number[];

const EMBER: V3 = [0.163, 0.056, 0.163], SHADE: V3 = [0.8, 0.39, 0.2];

const less = (a: V3, b: V3) => a.map((v, i) => v - b[i]);
const dot = (a: V3, b: V3) => a.reduce((n, v, i) => n + v * b[i], 0);
const cross = (a: V3, b: V3) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3) => a.map((v) => v / Math.hypot(...a));
/** Where a place of the room is in its picture, 0 to 1 from the top left. */
function inPicture(p: V3, shape: Shape): Point {
  const { eye, aim, zoom, w, h } = VIEWS[shape];
  const z = unit(less(aim, eye)), x = unit(cross([0, 1, 0], z)), y = cross(z, x), d = less(p, eye), far = dot(d, z);
  return { x: 0.5 + ((dot(d, x) / far) * zoom * h) / w / 2, y: 0.5 - ((dot(d, y) / far) * zoom) / 2 };
}

const pictures = new Map<Shape, Promise<Record<Part, HTMLCanvasElement>>>();
/** The pictures of one shape, fetched once. */
function load(shape: Shape) {
  const known = pictures.get(shape);
  if (known) return known;
  const all = Promise.all(
    PARTS.map(async (part) => {
      const image = new Image();
      image.src = `/scenes/mafia-${shape}-${part}.webp`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.naturalWidth, height: image.naturalHeight });
      canvas.getContext("2d")?.drawImage(image, 0, 0);
      return [part, canvas] as const;
    }),
  ).then((list) => Object.fromEntries(list) as Record<Part, HTMLCanvasElement>);
  pictures.set(shape, all);
  // Offline for a moment: the next page asks again.
  all.catch(() => pictures.delete(shape));
  return all;
}

const SHADER = `
uniform sampler2D uLamp, uStreet, uRest, uAir, uGrain;
uniform vec4 uWords, uFit, uRing;
uniform vec2 uEmber;
uniform float uCome, uLit, uGlow, uSign, uCar, uCarOn, uSmoke, uHush, uPlace;
vec3 light(sampler2D from, vec2 uv) { return pow(texture(from, uv).rgb, vec3(2.2)); }
float cloud(vec2 p) {
  vec3 a = texture(uGrain, p * 0.21).rgb, b = texture(uGrain, p * 0.47 + 0.37).rgb;
  return a.b * 0.5 + a.g * 0.25 + b.g * 0.17 + b.r * 0.08;
}
/** The smoke of the cigar at p: x and y up from the ember, in heights of the screen. Two threads that turn round each other, straight at first and torn higher up. */
float smoke(vec2 p) {
  if (p.y < 0.0 || p.y > 0.75) return 0.0;
  float up = p.y, loose = smoothstep(0.02, 0.34, up);
  float bend = (cloud(vec2(up * 1.7 - uTime * 0.085, 0.3)) - 0.5) * 0.42 * loose + (cloud(vec2(up * 5.0 - uTime * 0.23, 4.1)) - 0.5) * 0.085 * loose + up * 0.10;
  float all = 0.0;
  for (int k = 0; k < 2; k++) {
    float s = float(k) * 2.0 - 1.0, turn = s * sin(up * 26.0 - uTime * 1.5 + s) * 0.011 * loose + s * 0.0014;
    float wide = 0.0016 + 0.046 * loose * loose;
    float x = (p.x - bend * loose - turn - s * 0.020 * loose * loose) / wide;
    all += exp(-x * x) * (0.0026 / (wide + 0.0010));
  }
  float torn = smoothstep(0.26, 0.74, cloud(vec2(p.x * 5.0 + loose, up * 3.4 - uTime * 0.17)) + 0.24 * (1.0 - loose));
  return all * mix(1.0, torn, loose) * smoothstep(0.75, 0.28, up) * smoothstep(0.0, 0.012, up);
}
void main() {
  vec2 px = at;
  vec2 uv = (px - uFit.xy) / uFit.zw;
  vec4 air = texture(uAir, uv);
  float glass = smoothstep(0.6, 0.95, air.b);
  // Rain runs down the window: the lights of the town bend in it.
  vec2 bent = uv;
  float shine = 0.0;
  if (glass > 0.01) {
    vec2 lane = vec2(uSize.y / 62.0, uSize.y / 3.0), r = px / lane;
    float n = floor(r.x), fall = r.y - uTime * (0.07 + 0.30 * hash(vec2(n, 2.0))) - hash(vec2(n, 7.0)) * 9.0, id = hash(vec2(n, floor(fall)));
    // A round drop, and the wet line it leaves above it.
    vec2 q = vec2(fract(r.x) - 0.5 + (id - 0.5) * 0.4, fract(fall) - 0.93) * lane;
    float drop = smoothstep(4.2, 2.0, length(q * vec2(1.0, 0.8))) * step(0.42, id), line = smoothstep(1.8, 0.4, abs(q.x)) * smoothstep(-90.0, 0.0, q.y) * step(q.y, 0.0) * step(0.42, id);
    bent += (-q * vec2(1.0, 1.4) * 5.0 * drop + vec2(q.x * 3.0, 0.0) * line) * glass / uSize.y;
    shine = (drop * smoothstep(1.6, 0.0, length(q + vec2(1.1, 1.5))) + line * 0.10) * glass;
  }
  vec3 rest = light(uRest, bent);
  vec3 lamp = light(uLamp, uv) * uLit;
  // Deeper in its colours: bright things lose them on the way to the screen.
  lamp = max(vec3(0.0), mix(vec3(dot(lamp, vec3(0.3, 0.5, 0.2))), lamp, 1.2));
  // Its glass is a deep green, not a light one.
  lamp *= 1.0 - 0.62 * smoothstep(0.02, 0.10, lamp.g - max(lamp.r, lamp.b));
  // The car: its lights wander over the wall from one side to the other.
  float beam = exp(-pow((uv.x - uCar - uv.y * 0.12) / 0.13, 2.0)) * uCarOn;
  vec3 street = light(uStreet, bent) * (vec3(1.0) + vec3(2.6, 2.1, 1.3) * beam);
  vec3 c = lamp * 1.55 + street * 1.15 + vec3(0.10, 0.13, 0.19) * shine + vec3(1.0, 0.035, 0.028) * rest.r * uSign + vec3(1.0, 0.30, 0.055) * rest.g * uGlow;
  // The air of the room: smoke that hangs in the light of the street, in slow clouds.
  float hang = cloud(vec2(px.x / uSize.y * 1.5 + uTime * 0.010, px.y / uSize.y * 2.1 - uTime * 0.006));
  c += vec3(0.20, 0.30, 0.48) * rest.b * (0.10 + 0.95 * smoothstep(0.34, 0.72, hang)) * (0.34 + beam * 1.5) * uSmoke;
  // The smoke of the cigar, lit by the lamp on its side, and by the street above.
  vec2 e = vec2(px.x - uEmber.x, uEmber.y - px.y) / uSize.y;
  float s = smoke(e) * uSmoke;
  vec3 on = vec3(0.62, 0.42, 0.24) * uLit * exp(-e.y * 2.4) + vec3(0.18, 0.25, 0.38) * (0.5 + e.y) + vec3(1.0, 0.25, 0.05) * uGlow * exp(-e.y * 34.0) * 0.7;
  c = c * (1.0 - min(0.55, s * 0.32)) + on * s * 0.21;
  // Somebody pressed: a ring of smoke that opens and is gone.
  if (uRing.z > 0.0) {
    vec2 d = (px - uRing.xy) / uSize.y;
    d.y += uRing.w * 0.045;
    float far = length(d * vec2(1.0, 1.25)), big = 0.012 + 0.082 * (1.0 - exp(-uRing.w * 2.3)), thick = 0.004 + 0.015 * uRing.w;
    float puff = exp(-pow((far - big) / thick, 2.0)) * (0.5 + cloud(d * 9.0 + uRing.w * 0.3)) * uRing.z;
    c += vec3(0.33, 0.30, 0.28) * puff * 0.55;
  }
  // Quieter under the words of a page.
  vec2 from = max(uWords.xy - px, px - uWords.zw);
  c *= mix(uHush, 1.0, smoothstep(0.0, 260.0, length(max(from, 0.0)))) * uPlace;
  vec2 v = px / uSize - 0.5;
  c *= 1.0 - dot(v, v) * 0.72;
  // As film sees it: soft in the bright parts, warm in the dark ones.
  c *= 2.6;
  c = c * (1.0 + c / 7.0) / (1.0 + c);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  c += (hash(px + fract(uTime) * 91.0) - 0.5) * (0.030 - 0.014 * c.g);
  color = vec4(c * uCome, 1.0);
}`;

/** The sign across the road: on, with a stutter now and then. */
function neon(t: number) {
  const round = t % 11;
  if (round > 8.6 && round < 9.5) return Math.sin(t * 61) + Math.sin(t * 23) > 0.2 ? 1 : 0.12;
  return 0.93 + 0.07 * Math.sin(t * 5.1);
}
/** A car passes about three times a minute: where its light is, and how strong. */
function car(t: number) {
  const n = Math.floor(t / 19), u = (t - n * 19 - 4 - rnd(n, 31) * 6) / 4.2, way = rnd(n, 32) > 0.5;
  if (u <= 0 || u >= 1) return { x: 0, on: 0 };
  return { x: way ? -0.15 + u * 1.3 : 1.15 - u * 1.3, on: Math.sin(u * Math.PI) };
}

export function mafia(stage: Stage): Painter {
  const { w, h, small } = stage;
  const door = stage.place === "door", site = stage.place === "site";
  const shape: Shape = w / h < 0.9 ? "tall" : "wide";
  const view = VIEWS[shape];
  // The picture covers the screen; on a low wide one its foot stays, where the desk is.
  const size = Math.max(w / view.w, h / view.h), fit: Box = { w: view.w * size, h: view.h * size, x: (w - view.w * size) / 2, y: (h - view.h * size) * 0.72 };
  const on = (p: V3): Point => {
    const at = inPicture(p, shape);
    return { x: fit.x + at.x * fit.w, y: fit.y + at.y * fit.h };
  };
  const ember = on(EMBER), shade = on(SHADE);
  const near = (at: Point | null, to: Point, far: number) => (at ? ease(far * h - Math.hypot(at.x - to.x, at.y - to.y), 0, far * h * 0.6) : 0);
  let pane: Pane | null = null, here = false, gone = false;
  let middle: Box | null = null;
  let lamp = 1, wanted = 1, glow = 0.5, smoke = 1;
  let ring: (Point & { age: number }) | null = null;
  const motes = Array.from({ length: small ? 10 : 26 }, (_, i) => ({ x: rnd(i, 1), y: rnd(i, 2), v: 0.3 + rnd(i, 3), r: 0.5 + rnd(i, 4) * 0.9 }));

  return {
    back(g) {
      pane = stage.pane(SHADER);
      if (!pane) {
        g.fillStyle = "#0b0706";
        g.fillRect(0, 0, w, h);
      }
      pane?.picture("uGrain", grain(), true);
      load(shape).then(
        (all) => {
          if (gone) return;
          here = true;
          if (pane) for (const part of PARTS) pane.picture(`u${part[0].toUpperCase()}${part.slice(1)}`, all[part]);
          else {
            // Without a graphics card: the two great lights of the room, one over the other, standing still.
            g.globalAlpha = site ? 0.55 : 0.9;
            g.drawImage(all.lamp, fit.x, fit.y, fit.w, fit.h);
            g.globalCompositeOperation = "lighter";
            g.drawImage(all.street, fit.x, fit.y, fit.w, fit.h);
            g.globalCompositeOperation = "source-over";
            g.globalAlpha = 1;
          }
          stage.again();
        },
        // No pictures: the dark room, and the page is all there.
        () => {
          here = true;
          pane = null;
        },
      );
    },
    busy: () => !here,
    end: () => void (gone = true),
    measure() {
      if (door) middle = stage.find('[data-dry="middle"]')[0] ?? null;
    },
    front(g, t, dt) {
      const hand = stage.hand();
      // Lit by a pull on its chain: a stutter, then steady.
      lamp += (wanted - lamp) * Math.min(1, dt * (wanted ? 9 : 16));
      const drawn = near(hand, ember, 0.075);
      // Somebody draws on it every few seconds.
      const breath = 0.42 + 0.5 * ease(Math.sin(t * 0.62) + Math.sin(t * 0.23) * 0.5, 0.35, 1.3) + 0.06 * Math.sin(t * 9.1) * Math.sin(t * 3.7);
      glow += (Math.max(breath, drawn * 1.5) - glow) * Math.min(1, dt * 3);
      if (ring && (ring.age += dt) > 2.4) ring = null;
      if (pane && !here) return;
      if (pane) {
        const m = door && middle ? middle : null, c = car(t);
        const words = m ? [m.x + (small ? 0 : 30), m.y, m.x + m.w - (small ? 0 : 30), m.y + m.h - 10] : [w * 0.22, h * 0.12, w * 0.78, h * 0.86];
        const flicker = lamp > 0.9 && Math.sin(t * 0.37) > 0.995 ? 0.72 + 0.28 * Math.sin(t * 47) : 1;
        pane.draw({
          uTime: t % 900, uFit: [fit.x, fit.y, fit.w, fit.h], uEmber: [ember.x, ember.y], uLit: lamp * flicker, uGlow: glow, uSign: neon(t), uCar: c.x, uCarOn: c.on, uSmoke: smoke,
          uRing: ring ? [ring.x, ring.y, ease(2.4 - ring.age, 0, 1.7), ring.age] : [0, 0, 0, 0], uCome: ease(t, 0, 1.4), uWords: words,
          uHush: stage.place === "map" ? 0.72 : door ? 0.42 : 0.34, uPlace: door ? 1 : site ? 0.5 : 0.8,
        });
      }
      // Dust in the light under the lamp.
      const reach = 0.17 * h * (VIEWS.wide.zoom / 2.9);
      for (const [i, p] of motes.entries()) {
        const x = ((p.x + Math.sin(t * 0.11 * p.v + i) * 0.12 + 1) % 1) * 2 - 1, y = (p.y + t * 0.011 * p.v) % 1;
        const there = (1 - Math.abs(x)) * Math.sin(y * Math.PI) * lamp * (0.5 + 0.5 * Math.sin(t * 0.7 * p.v + i * 2.4));
        if (there < 0.06) continue;
        g.globalAlpha = there * (site ? 0.28 : 0.55);
        disc(g, shade.x + x * reach * (0.6 + y), shade.y + 0.02 * h + y * reach * 1.25, p.r, "#ffdca6");
      }
      g.globalAlpha = 1;
    },
    press(at) {
      if (!at) return;
      if (Math.hypot(at.x - shade.x, (at.y - shade.y) * 1.3) < between(0.105 * h, 40, 120)) {
        wanted = wanted ? 0 : 1;
        return;
      }
      ring = { ...at, age: 0 };
    },
    less() {
      smoke = 0.7;
      motes.length = Math.min(motes.length, 8);
    },
  };
}
