// The theme that is on: its colours and corners, for everything the app draws. The themes themselves are the website's
// (shared/lib/look.ts), and their numbers are read from the website's style files (scripts/make-looks.mjs → looks.json).
//
// A theme with a scene has two papers: the page, straight on its scene, and the window, a sheet of its own. What is inside
// <Paper on="window"> is drawn with the window's colours; the parts of the app do that for you (Dialog, the pages).
import { createContext, useContext, useMemo, type PropsWithChildren } from "react";
import type { StatusTone } from "@/shared/api/types";
import { glowColour, hexOf, tinted, useGlowColour } from "@/shared/lib/glow-colour";
import { useLook, type Look } from "@/shared/lib/look";
import looks from "./looks.json";

export interface Pair {
  bg: string;
  ink: string;
}
export interface Colors {
  bg: string;
  card: string;
  card2: string;
  pop: string;
  text: string;
  muted: string;
  faint: string;
  chip: string;
  line: string;
  lineStrong: string;
  accent: string;
  onAccent: string;
  accentHover: string;
  accentSoft: string;
  accentInk: string;
  onAccentSoft: string;
  danger: string;
  dangerSoft: string;
  success: string;
  successSoft: string;
  /** The map's lines: strong, and soft for what is finished. */
  ndInk: string;
  ndSoft: string;
  star: string;
  st: Record<StatusTone, Pair>;
  av: Pair[];
  /** A world's six colours, worn in turn by the circles of the map; empty in a theme that is only a colour. */
  tones: Pair[];
  radius: { md: number; lg: number; xl: number; "2xl": number; "3xl": number };
}
export interface Theme {
  look: Look;
  dark: boolean;
  /** It has a scene and circles of its own. */
  world: boolean;
  on: "page" | "window";
  c: Colors;
  /** The edge of its windows. */
  frame: { width: number; color: string; radius: number };
}

/** The glowing dashboard's numbers are its green's: in another colour each is turned to it. What warns stays red, and the night behind it all stays the night. */
const STAYS = new Set(["bg", "danger", "dangerSoft", "blocked"]);
function inColour<T>(of: T): T {
  if (typeof of === "string") return (/^#[0-9a-f]{6}$/.test(of) ? hexOf(tinted([1, 3, 5].map((i) => parseInt(of.slice(i, i + 2), 16) / 255) as unknown as Parameters<typeof tinted>[0])) : of) as T;
  if (Array.isArray(of)) return of.map((v) => (typeof v === "object" ? pairIn(v) : v)) as T;
  if (typeof of !== "object" || !of) return of;
  return Object.fromEntries(Object.entries(of).map(([k, v]) => [k, STAYS.has(k) ? v : k === "st" ? Object.fromEntries(Object.entries(v as object).map(([s, p]) => [s, STAYS.has(s) ? p : pairIn(p)])) : inColour(v)])) as T;
}
const pairIn = (p: Pair): Pair => ({ bg: inColour(p.bg), ink: inColour(p.ink) });

const made = new Map<string, Theme>();
export function themeOf(look: Look, on: Theme["on"]): Theme {
  const colour = look === "glow" ? glowColour() : null, key = `${look}/${on}/${colour ? `${colour.hue},${colour.strength}` : ""}`;
  let theme = made.get(key);
  if (!theme) {
    // One that the app has not (the planets) is the usual one.
    const l = (look in looks ? looks[look as keyof typeof looks] : looks.ink) as unknown as { dark: boolean; world: boolean; page: Colors; window: Colors; frame: Theme["frame"] };
    const { c, frame } = colour ? inColour({ c: l[on], frame: l.frame }) : { c: l[on], frame: l.frame };
    made.set(key, (theme = { look, dark: l.dark, world: l.world, on, c, frame }));
  }
  return theme;
}

const PaperContext = createContext<Theme["on"]>("page");
/** What is inside is drawn on this paper. */
export const Paper = ({ on, children }: PropsWithChildren<{ on: Theme["on"] }>) => <PaperContext.Provider value={on}>{children}</PaperContext.Provider>;

/** The theme here, on the paper that this part stands on. The same object as long as nothing changed. */
export function useTheme(): Theme {
  return useThemeOn(useContext(PaperContext));
}
/** The theme on one of its two papers, whatever this part stands on: drawn again with another theme, and with another colour of the glowing dashboard. */
export function useThemeOn(on: Theme["on"]): Theme {
  const look = useLook();
  useGlowColour();
  return themeOf(look, on);
}

/** Styles made from the theme once, and then kept: `const s = useStyles(make)` with `make` outside the component. */
const styles = new WeakMap<(t: Theme) => unknown, Map<Theme, unknown>>();
export function useStyles<T>(make: (t: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => {
    let mine = styles.get(make);
    if (!mine) styles.set(make, (mine = new Map()));
    if (!mine.has(theme)) mine.set(theme, make(theme));
    return mine.get(theme) as T;
  }, [make, theme]);
}

/** A colour that can be seen through: `alpha` from 0 to 1. Takes "#rrggbb" and "rgba(…)". */
export function fade(color: string, alpha: number): string {
  if (color[0] === "#") {
    const n = parseInt(color.length === 4 ? color.slice(1).replace(/./g, "$&$&") : color.slice(1, 7), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
  }
  const m = /rgba?\(([^)]+)\)/.exec(color);
  if (!m) return color;
  const [r, g, b, a = "1"] = m[1].split(",");
  return `rgba(${r},${g},${b},${+(Number(a) * alpha).toFixed(3)})`;
}
/** `part` of `a` laid over `b`, as one solid colour. */
export function mix(a: string, b: string, part: number): string {
  const read = (c: string) => (c[0] === "#" ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : /\(([^)]+)\)/.exec(c)![1].split(",").slice(0, 3).map(Number));
  const x = read(a), y = read(b);
  return `#${x.map((v, i) => Math.round(v * part + y[i] * (1 - part)).toString(16).padStart(2, "0")).join("")}`;
}
