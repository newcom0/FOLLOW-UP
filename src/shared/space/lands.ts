// What it is like down on each planet (Yasser, 27 December 2026: "when I press on a planet take me inside it… make it
// realistic"): its ground, its air, how high its sun stands. land.ts makes it from these numbers, land-shaders.ts draws it.
import { back, unit, type M3, type V3 } from "./flight";
import { light, type KindKey } from "./kinds";
import { HOLE, SUNWARD } from "./voyage";

/** How a ground is formed. The number is the one its shader knows it by. */
export const FORMS = { peaks: 0, dunes: 1, mesas: 2, craters: 3, ice: 4, sea: 5, clouds: 6, lava: 7 } as const;
export type Form = keyof typeof FORMS;

export interface Land {
  form: Form;
  /** How high the highest of it is, in metres; and how high over the ground we stand. */
  high: number;
  eye: number;
  /** The sea reaches up to here (0 to 1 of `high`). */
  sea?: number;
  /** How much snow or dust lies on what is flat, and how clearly its rock shows its layers. */
  snow?: number;
  layers?: number;
  /** Its sky overhead and at the horizon, and the light of its sun, as on a screen. */
  zenith: string;
  low: string;
  sun: string;
  /** How strong that light is, and how much of it hangs in the air round the sun. */
  shine: number;
  haze: number;
  /** How much its air hides of space overhead (0: a black sky full of stars), and how quickly it gets thin above the horizon. */
  thick: number;
  thin: number;
  /** How far one sees, in metres; the mist in its valleys: how thick, and up to which height. */
  sees: number;
  mist: number;
  misty: number;
  /** Clouds in its sky (0 to 1). */
  veil: number;
  /** How high the sun and the black hole stand over the horizon (radians). */
  sunUp: number;
  holeUp: number;
  /** We are on a planet with rings: they go over the whole sky. */
  rings?: true;
  seed: number;
}

const OF = {
  /** The overview: violet mountains under the bow of its rings. */
  crown: { form: "peaks", high: 1500, eye: 90, snow: 0.55, zenith: "#1b1740", low: "#a07fb0", sun: "#ffd2a6", shine: 5.2, haze: 0.5, thick: 0.5, thin: 5.5, sees: 21000, mist: 0.5, misty: 130, veil: 0.35, sunUp: 0.2, holeUp: 0.2, rings: true, seed: 3 },
  regent: { form: "peaks", high: 1500, eye: 90, snow: 0.5, zenith: "#101a3c", low: "#8d8fa8", sun: "#ffd9a8", shine: 5, haze: 0.5, thick: 0.5, thin: 5.5, sees: 21000, mist: 0.5, misty: 130, veil: 0.3, sunUp: 0.22, holeUp: 0.2, rings: true, seed: 17 },
  lilac: { form: "craters", high: 620, eye: 60, zenith: "#0c0a1e", low: "#57456e", sun: "#fff0dc", shine: 5, haze: 0.2, thick: 0.25, thin: 9, sees: 30000, mist: 0.12, misty: 60, veil: 0, sunUp: 0.24, holeUp: 0.2, seed: 8 },
  slate: { form: "clouds", high: 1250, eye: 330, zenith: "#0c1a3a", low: "#7c97bd", sun: "#ffe0bd", shine: 4.6, haze: 0.7, thick: 0.5, thin: 5, sees: 24000, mist: 0.9, misty: 260, veil: 0.25, sunUp: 0.17, holeUp: 0.2, rings: true, seed: 21 },
  ice: { form: "ice", high: 1150, eye: 70, snow: 1, zenith: "#14304a", low: "#a9c3cf", sun: "#ffe3c2", shine: 4.4, haze: 0.45, thick: 0.62, thin: 4.6, sees: 17000, mist: 0.7, misty: 110, veil: 0.5, sunUp: 0.19, holeUp: 0.2, seed: 5 },
  /** Shallow water to the horizon, and there a wave as high as a mountain. */
  azure: { form: "sea", high: 420, eye: 34, sea: 0.4, zenith: "#12283c", low: "#8ca3ad", sun: "#ffdfb4", shine: 4.6, haze: 0.6, thick: 0.66, thin: 4.2, sees: 15000, mist: 0.35, misty: 60, veil: 0.8, sunUp: 0.2, holeUp: 0.2, seed: 12 },
  ochre: { form: "dunes", high: 420, eye: 60, zenith: "#2b2a3a", low: "#c79a66", sun: "#ffdca6", shine: 5.2, haze: 0.6, thick: 0.6, thin: 4.6, sees: 16000, mist: 0.35, misty: 70, veil: 0.12, sunUp: 0.2, holeUp: 0.2, seed: 2 },
  giant: { form: "clouds", high: 1500, eye: 380, zenith: "#2a2038", low: "#d3a273", sun: "#ffd29a", shine: 4.8, haze: 0.8, thick: 0.55, thin: 4.6, sees: 24000, mist: 0.9, misty: 300, veil: 0.2, sunUp: 0.15, holeUp: 0.2, rings: true, seed: 31 },
  rose: { form: "mesas", high: 900, eye: 80, layers: 1, zenith: "#241c30", low: "#c08360", sun: "#ffd3a2", shine: 5.2, haze: 0.5, thick: 0.56, thin: 5, sees: 19000, mist: 0.35, misty: 80, veil: 0.2, sunUp: 0.21, holeUp: 0.2, seed: 9 },
  copper: { form: "mesas", high: 1250, eye: 100, layers: 0.7, zenith: "#1c1a2e", low: "#a87a5c", sun: "#ffcf98", shine: 5, haze: 0.5, thick: 0.55, thin: 5, sees: 17000, mist: 0.6, misty: 120, veil: 0.35, sunUp: 0.17, holeUp: 0.2, seed: 14 },
  emerald: { form: "peaks", high: 1700, eye: 90, snow: 0.25, zenith: "#0f2430", low: "#7f9f9b", sun: "#ffe2b2", shine: 4.6, haze: 0.6, thick: 0.62, thin: 4.6, sees: 14000, mist: 1, misty: 190, veil: 0.55, sunUp: 0.2, holeUp: 0.2, seed: 6 },
  moss: { form: "peaks", high: 1300, eye: 60, sea: 0.17, snow: 0.1, zenith: "#10283a", low: "#90a99d", sun: "#ffe0ae", shine: 4.6, haze: 0.6, thick: 0.62, thin: 4.6, sees: 15000, mist: 0.8, misty: 90, veil: 0.55, sunUp: 0.19, holeUp: 0.2, seed: 25 },
  turquoise: { form: "peaks", high: 1500, eye: 60, sea: 0.2, snow: 0.7, zenith: "#0f2c42", low: "#93b6c0", sun: "#ffe4bd", shine: 4.7, haze: 0.5, thick: 0.6, thin: 4.6, sees: 18000, mist: 0.5, misty: 80, veil: 0.4, sunUp: 0.22, holeUp: 0.2, seed: 11 },
  umber: { form: "lava", high: 1000, eye: 60, zenith: "#231823", low: "#a35a3c", sun: "#ffc79a", shine: 5.6, haze: 0.8, thick: 0.6, thin: 4, sees: 14000, mist: 0.8, misty: 120, veil: 0.6, sunUp: 0.15, holeUp: 0.2, seed: 19 },
  moon: { form: "craters", high: 700, eye: 60, zenith: "#000000", low: "#07070c", sun: "#fff6ea", shine: 5.4, haze: 0, thick: 0, thin: 12, sees: 400000, mist: 0, misty: 60, veil: 0, sunUp: 0.2, holeUp: 0.2, seed: 40 },
} as const satisfies Record<Exclude<KindKey, "home">, Land>;
/** One's own blue world is only looked down on; whoever asks for its ground gets the green one's. */
export const LANDS: Record<KindKey, Land> = { ...OF, home: OF.moss };

/** A place on the ground where one stands, in metres, and which way one looks (0: towards the black hole; to the left it grows). */
export interface Spot {
  x: number;
  z: number;
  yaw: number;
}
/** So far it is over the ground from one stop to the next. */
const LEG = 1100;
/** The places of the stops: from each one goes on the way one looks. */
export function spotsOf(own: number, yaws: readonly number[]): Spot[] {
  let x = own * 7919, z = own * 4177;
  return yaws.map((yaw, i) => {
    const way = i ? (yaws[i - 1] + yaw) / 2 : yaw;
    if (i) [x, z] = [x - Math.sin(way) * LEG, z - Math.cos(way) * LEG];
    return { x, z, yaw };
  });
}
/** Where the camera is over the ground at this moment: between two places, and `lift` metres over the way there. */
export interface Down {
  kind: KindKey;
  turn: M3;
  from: Spot;
  to: Spot;
  part: number;
  lift: number;
  /** It is never quite still: so many metres to the right, up and back. */
  sway: V3;
  /** 0 to 1: how much of it is there. */
  show: number;
  /** The words are on this side (1: right; 0: under the middle): it is a little darker there. */
  words: 1 | 0 | -1;
}

/** How a land lies in space, so that the sun and the black hole stand as high in its sky as they should: its right, up and back. Straight ahead is the black hole. */
export function frameOf({ sunUp, holeUp }: Pick<Land, "sunUp" | "holeUp">): number[] {
  const cross = (a: V3, b: V3) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const [s, t, c] = [Math.sin(holeUp), Math.sin(sunUp), dot(HOLE, SUNWARD)], k = 1 / (1 - c * c), a = (s - c * t) * k, b = (t - c * s) * k;
  const flat = HOLE.map((v, i) => v * a + SUNWARD[i] * b), side = cross(HOLE, SUNWARD), rest = Math.sqrt(Math.max(0, 1 - dot(flat, flat)) / dot(side, side));
  // Of the two ways to stand like that, the one that is upright in space.
  const up = unit(flat.map((v, i) => v + side[i] * rest * (side[1] < 0 ? -1 : 1))), behind = unit(HOLE.map((v, i) => -(v - up[i] * s)));
  return [...cross(up, behind), ...up, ...behind];
}

/** The numbers of its air as its shaders and the planets in its sky need them. */
export function airOf(land: Land, frame: M3) {
  return { sun: back(frame, SUNWARD), hole: back(frame, HOLE), zenith: light(land.zenith), low: light(land.low), shine: light(land.sun).map((v) => v * land.shine) };
}
/** How bright the air is in this direction (as `airLight` in land-shaders.ts), and how much of what is behind it it hides. */
export function airAt(land: Land, air: ReturnType<typeof airOf>, way: V3): [number, number, number, number] {
  const [x, y, z] = unit(way), low = Math.exp(-Math.max(0, y) * land.thin), out = Math.hypot(x, z) || 1, sunOut = Math.hypot(air.sun[0], air.sun[2]) || 1;
  const side = 0.5 + (0.5 * (x * air.sun[0] + z * air.sun[2])) / (out * sunOut), s = Math.max(0, x * air.sun[0] + y * air.sun[1] + z * air.sun[2]);
  const glow = (0.03 * s ** 5 + 0.1 * s ** 40) * (0.35 + 0.65 * low) * land.haze;
  const [r, g, b] = [0, 1, 2].map((i) => (air.zenith[i] + (air.low[i] - air.zenith[i]) * low) * (0.45 + 0.75 * side * side) + air.shine[i] * glow);
  return [r, g, b, land.thick + (1 - land.thick) * low * (land.thick ? 1 : 0.3)];
}
