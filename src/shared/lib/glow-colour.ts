// The colour of the theme that is only a dashboard (Yasser, 31 December 2026: "I want here a colour circle for the only
// dashboard theme, and it should have all colours, and I choose the colour of the dashboard theme"). It came in green, and
// everything that is green in it is written with three numbers (app/world-glow.css): its hue, how strong it is, and how
// light it is against that green. A place on the wheel gives the three; they are put on <html>, before the first drawing
// too (./boot.ts), and kept in this browser, as the theme is. The light behind the page asks for its own (`lightNow`).
import { useSyncExternalStore } from "react";
import { GLOW_KEY } from "./boot";

/** A place on the wheel: its hue (0–360, red is at the top, then yellow, green…), and from the middle (0: white) to the edge (1). */
export interface Place {
  hue: number;
  strength: number;
}
/** Where the green stands that the theme came in. */
export const GREEN: Place = { hue: 125, strength: 0.54 };

type Three = readonly [number, number, number];

/* ── Oklab: a colour space where the same number is equally light to the eye in every hue ── */
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** Red, green and blue (0–1) → lightness, strength and hue. */
export function toLch([r, g, b]: Three): Three {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, C = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, C), ((Math.atan2(C, A) * 180) / Math.PI + 360) % 360];
}
/** …and back, also outside what a screen can show (below 0 or above 1). */
function raw(L: number, c: number, h: number): Three {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
export const fromLch = (L: number, c: number, h: number): Three => raw(L, c, h).map((v) => Math.min(1, Math.max(0, v || 0))) as unknown as Three;
/** The strongest that a screen can show of this hue at this lightness. */
function most(L: number, h: number) {
  let low = 0, high = 0.4;
  for (let i = 0; i < 14; i++) {
    const c = (low + high) / 2;
    if (raw(L, c, h).every((v) => v > -0.002 && v < 1.002)) low = c;
    else high = c;
  }
  return low;
}

/** A wheel's colour: its hue, and white mixed in towards the middle. */
export function wheelColour({ hue, strength }: Place): Three {
  const f = (n: number) => {
    const k = (n + hue / 60) % 6;
    return 1 - strength * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}
export const hexOf = (c: Three) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")}`;

/** The theme's three numbers: the hue, how strong, and how light against the green (1: as it is). */
export interface Shades {
  h: number;
  c: number;
  k: number;
}
/** Of the green it came in: #5ecb68 is 0.76 light and 0.17 strong. */
export const AS_IT_CAME: Shades = { h: 146, c: 1, k: 1 };
const LIGHT = 0.758, STRONG = 0.17;
export function shadesOf(place: Place): Shades {
  const [full, , h] = toLch(wheelColour({ hue: place.hue, strength: 1 }));
  // Yellow is at its strongest when it is light, blue when it is dark: each hue is worn near that, but never so dark that
  // it is lost on the night behind it. What is nearly white is as light as the green was.
  const own = 0.36 + 0.46 * full, light = LIGHT + (own - LIGHT) * Math.min(1, place.strength * 1.6);
  const c = (Math.sqrt(place.strength) * most(own, h)) / STRONG;
  return { h: Math.round(h), c: Math.round(Math.min(1.5, c) * 100) / 100, k: Math.round((light / LIGHT) * 100) / 100 };
}

/* ── What was chosen: kept in this browser as "hue,strength,h,c,k" ── */
const KEPT = /^\d+(\.\d+)?(,\d+(\.\d+)?){4}$/;
let place: Place | null | undefined;
let shades: Shades = AS_IT_CAME;
function take(next: Place | null) {
  place = next;
  shades = next ? shadesOf(next) : AS_IT_CAME;
}
function now(): Place | null {
  if (place !== undefined) return place;
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(GLOW_KEY);
  } catch {
    // Storage turned off: the green one.
  }
  if (kept && KEPT.test(kept)) {
    const [hue, strength] = kept.split(",").map(Number);
    take({ hue: hue % 360, strength: Math.min(1, strength) });
  } else take(null);
  return place!;
}

const listeners = new Set<() => void>();
export const onGlowColour = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};

const NAMES = [["--gh", "h"], ["--gc", "c"], ["--gk", "k"]] as const;
/** Puts the three on the page. The start-up script did it already; this is for a change, and for what it could not read. */
export function wearGlowColour() {
  const { style } = document.documentElement, on = now();
  for (const [name, of] of NAMES) {
    if (on) style.setProperty(name, String(shades[of]));
    else style.removeProperty(name);
  }
}

/** So near the middle of the wheel means white: nobody hits the middle itself. */
export const WHITE = 0.08;
/** Another colour; null: the green it came in. */
export function setGlowColour(next: Place | null) {
  take(next && { hue: Math.round(next.hue) % 360, strength: next.strength < WHITE ? 0 : Math.round(Math.min(1, next.strength) * 100) / 100 });
  try {
    if (place) localStorage.setItem(GLOW_KEY, [place.hue, place.strength, shades.h, shades.c, shades.k].join());
    else localStorage.removeItem(GLOW_KEY);
  } catch {
    // Storage turned off: it holds until the page is closed.
  }
  wearGlowColour();
  listeners.forEach((l) => l());
}

/** The chosen place on the wheel, or null for the green it came in. */
export const glowColour = (): Place | null => now();
export const useGlowColour = (): Place | null => useSyncExternalStore(onGlowColour, now, () => null);

/** One of the green theme's colours, as it is in the chosen one. What is nearly white stays as light as it is. */
export function tinted(colour: Three): Three {
  now();
  if (shades === AS_IT_CAME) return colour;
  const [L, c, h] = toLch(colour);
  return fromLch(L < 0.88 ? L * shades.k : L, c * shades.c, h + shades.h - AS_IT_CAME.h);
}

/** What turns a picture of the green theme into the chosen colour. A filter turns hues in its own way, so the turn that comes nearest is looked for. */
export function pictureFilter(): string {
  now();
  const green: Three = [0.255, 0.64, 0.29], [L, , h] = toLch(tinted(green));
  let best = 0, off = 360;
  for (let turn = 0; turn < 360; turn += 4) {
    const far = Math.abs(((toLch(turned(green, turn))[2] - h + 540) % 360) - 180);
    if (far < off) [best, off] = [turn, far];
  }
  const light = L / toLch(turned(green, best))[0];
  return `hue-rotate(${best}deg) saturate(${(shades.c * 1.25).toFixed(2)}) brightness(${Math.min(1.15, light).toFixed(2)})`;
}
/** hue-rotate() as the browsers do it. */
function turned([r, g, b]: Three, deg: number): Three {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  const all = [
    (0.213 + c * 0.787 - s * 0.213) * r + (0.715 - c * 0.715 - s * 0.715) * g + (0.072 - c * 0.072 + s * 0.928) * b,
    (0.213 - c * 0.213 + s * 0.143) * r + (0.715 + c * 0.285 + s * 0.14) * g + (0.072 - c * 0.072 - s * 0.283) * b,
    (0.213 - c * 0.213 - s * 0.787) * r + (0.715 - c * 0.715 + s * 0.715) * g + (0.072 + c * 0.928 + s * 0.072) * b,
  ];
  return all.map((v) => Math.min(1, Math.max(0, v))) as unknown as Three;
}
