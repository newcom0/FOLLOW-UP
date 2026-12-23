// The look of the site: a theme (its colours) and a mode (day or night), chosen apart (the client, 7 December 2026:
// "make Appearance a button to enter and find themes … the first is this one, and two more that suit a task manager,
// every one with light and dark"; the fourth, olive and sand, replaced indigo and lime on 8 December 2026).
// Both are saved in the browser. The mode follows the device's setting the first time. On <html>: the class "dark" for
// night, and data-theme for any theme but the first (styles.css swaps the colour tokens for each).
import { useSyncExternalStore } from "react";
import { PALETTE_KEY, THEME_KEY, TINT_KEY } from "./boot";

export type Theme = "light" | "dark";
export type Palette = "wine" | "amber" | "crimson" | "blueprint" | "dune" | "abyss" | "neon" | "onyx" | "aurora";

/** The keys saved before the full looks (19 December 2026): each old theme opens as the look that took its place. */
export const OLD_PALETTES: Record<string, Palette> = { teal: "blueprint", olive: "dune", sapphire: "abyss", amethyst: "onyx" };

/** The colours a theme's small preview is drawn with (the same values as its tokens in styles.css). */
interface Swatch {
  bg: string;
  card: string;
  chip: string;
  text: string;
  accent: string;
  onAccent: string;
}

/**
 * A full look's own shape, drawn in its small preview: the corners (px) and the backdrop laid between the sky and the
 * page (a CSS background).
 */
interface Look {
  radius: number;
  backdrop: string;
}

/**
 * "primary": the site's three own themes, colours only (Yasser, 19 December 2026: "those three keep them as primary").
 * "look": full looks that change the whole view, not only the colours: the corners, the surfaces, the type, and a
 * backdrop of their own over the sky ("I want whole different themes and view… make me like 4 different ones").
 * "special": the two themes of special members (shared/lib/special.ts), unchanged.
 */
export type PaletteGroup = "primary" | "look" | "special";

export const PALETTES: { key: Palette; group: PaletteGroup; ar: string; en: string; aboutAr: string; aboutEn: string; dark: Swatch; look?: Look; special?: true }[] = [
  {
    key: "wine",
    group: "primary",
    // The key stays "wine" (it is saved in each browser); since 17 December 2026 it is the galaxy.
    ar: "المجرّة",
    en: "Galaxy",
    aboutAr: "ألوان المنصة: ليل أزرق عميق، بنفسجي وأرجواني، وأزرق جليدي.",
    aboutEn: "The platform's own colours: a deep navy night, violet and magenta, and ice blue.",
    dark: { bg: "#05081a", card: "#0c0f27", chip: "#181b3c", text: "#eef0fb", accent: "#d98be8", onAccent: "#1a0524" },
  },
  {
    key: "amber",
    group: "primary",
    ar: "فحمي وكهرماني",
    en: "Graphite & amber",
    aboutAr: "رمادي محايد ولمسة كهرمانية تُبرز ما يحتاج انتباهك.",
    aboutEn: "Neutral graphite, with amber for what needs your attention.",
    dark: { bg: "#121214", card: "#1b1b1f", chip: "#26262b", text: "#f2f2f3", accent: "#f5b454", onAccent: "#2a1a00" },
  },
  {
    key: "crimson",
    group: "primary",
    ar: "قرمزي",
    en: "Crimson",
    aboutAr: "ليل داكن بلون النبيذ، ووهج أحمر قرمزي لما يحتاج انتباهك.",
    aboutEn: "A dark wine-black night, with a crimson glow for what needs you.",
    dark: { bg: "#10060a", card: "#1b0b11", chip: "#2b1219", text: "#f9ecee", accent: "#f2596d", onAccent: "#2a0309" },
  },
  {
    key: "blueprint",
    group: "look",
    ar: "مخطط هندسي",
    en: "Blueprint",
    aboutAr: "ورق المهندس: شبكة خطوط، زوايا حادة، وخطوط سماوية رفيعة بدل الظلال.",
    aboutEn: "An engineer's sheet: a grid, sharp corners, and thin sky-blue lines instead of shadows.",
    dark: { bg: "#071a33", card: "#0a2142", chip: "#11305a", text: "#e6f1ff", accent: "#8fd3ff", onAccent: "#04223f" },
    look: {
      radius: 3,
      backdrop:
        "linear-gradient(rgb(143 211 255/.16) 1px,transparent 1px) 0 0/12px 12px,linear-gradient(90deg,rgb(143 211 255/.16) 1px,transparent 1px) 0 0/12px 12px,#071a33",
    },
  },
  {
    key: "dune",
    group: "look",
    ar: "كثبان",
    en: "Dune",
    aboutAr: "ليل الصحراء: رمل ذهبي وطين دافئ، كثبان في الأفق، وزوايا ناعمة واسعة.",
    aboutEn: "A desert night: golden sand and warm clay, dunes on the horizon, wide soft corners.",
    dark: { bg: "#140d0a", card: "#21160f", chip: "#2f2017", text: "#f6ebdd", accent: "#f0b979", onAccent: "#2b1806" },
    look: {
      radius: 14,
      backdrop:
        "radial-gradient(120% 60% at 30% 110%,#5a3520 0 45%,transparent 46%),radial-gradient(120% 55% at 85% 115%,#3d2416 0 48%,transparent 49%),linear-gradient(#140d0a 40%,#3a2216)",
    },
  },
  {
    key: "abyss",
    group: "look",
    ar: "أعماق",
    en: "Abyss",
    aboutAr: "أعماق البحر: أزرق مخضرّ داكن، ضوء ينزل من فوق، ووهج حيّ كالكائنات المضيئة.",
    aboutEn: "The deep sea: dark blue-green, light falling from above, and a living glow.",
    dark: { bg: "#02111a", card: "#06202b", chip: "#0b2f3b", text: "#e2fbff", accent: "#3ff0d0", onAccent: "#013229" },
    look: {
      radius: 12,
      backdrop:
        "linear-gradient(100deg,transparent 30%,rgb(63 240 208/.12) 38%,transparent 46%,transparent 58%,rgb(43 183 224/.1) 64%,transparent 70%),linear-gradient(#0a3340,#02111a 70%)",
    },
  },
  {
    key: "neon",
    group: "look",
    ar: "نيون",
    en: "Neon",
    aboutAr: "ليل المدينة: وردي وسماوي مضيئان، شبكة في الأفق، وأزرار تتوهّج.",
    aboutEn: "A city night: glowing pink and cyan, a grid on the horizon, buttons that glow.",
    dark: { bg: "#0b0416", card: "#160a26", chip: "#241038", text: "#fbeaff", accent: "#ff4fb0", onAccent: "#2a0019" },
    look: {
      radius: 6,
      backdrop:
        "radial-gradient(40% 30% at 50% 62%,rgb(255 79 176/.55),transparent 70%),linear-gradient(transparent 62%,rgb(255 79 176/.5) 62% 63%,transparent 63%),repeating-linear-gradient(90deg,rgb(67 230 255/.28) 0 1px,transparent 1px 14px) 0 100%/100% 38% no-repeat,#0b0416",
    },
  },
  // The two themes of special members (shared/lib/special.ts, Yasser 14 December 2026).
  {
    key: "onyx",
    group: "special",
    ar: "أسود وذهب",
    en: "Onyx & gold",
    aboutAr: "أسود فاحم ولمسة ذهبية لامعة. للأعضاء المميّزين.",
    aboutEn: "Deep onyx black with a gleam of gold. For special members.",
    dark: { bg: "#0b0a08", card: "#15130f", chip: "#221e17", text: "#f4efe2", accent: "#e3bd5e", onAccent: "#1f1600" },
    special: true,
  },
  {
    key: "aurora",
    group: "special",
    ar: "شفق قطبي",
    en: "Aurora",
    aboutAr: "أزرق الليل ووهج أخضر كالشفق. للأعضاء المميّزين.",
    aboutEn: "Night blue with a green glow, like the northern lights. For special members.",
    dark: { bg: "#070d1a", card: "#0f1729", chip: "#18233b", text: "#e8f1ff", accent: "#5fe3c8", onAccent: "#04302a" },
    special: true,
  },
];

/**
 * The colours a full look can wear (Yasser, 21 December 2026: "choose the full looks, then pick a colour of ours, not
 * just one"): the accents of our own themes. The look keeps its shape and backdrop; styles.css html[data-tint] gives
 * it the colour. "own" (no data-tint): the look's own colour. The boot script (./boot.ts) knows the same keys.
 */
export type Tint = "own" | "orchid" | "amber" | "crimson" | "sky" | "sand" | "sea" | "pink";
export const TINTS: { key: Tint; ar: string; en: string; hex?: string }[] = [
  { key: "own", ar: "لونه الأصلي", en: "Its own" },
  { key: "orchid", ar: "أوركيدي", en: "Orchid", hex: "#d98be8" },
  { key: "amber", ar: "كهرماني", en: "Amber", hex: "#f5b454" },
  { key: "crimson", ar: "قرمزي", en: "Crimson", hex: "#f2596d" },
  { key: "sky", ar: "سماوي", en: "Sky", hex: "#8fd3ff" },
  { key: "sand", ar: "رملي", en: "Sand", hex: "#f0b979" },
  { key: "sea", ar: "بحري", en: "Sea", hex: "#3ff0d0" },
  { key: "pink", ar: "وردي", en: "Pink", hex: "#ff4fb0" },
];

/** Whether this theme is a full look (it may wear any of TINTS). */
export const isLook = (p: Palette) => PALETTES.some((x) => x.key === p && x.group === "look");

/** A special member's theme (shared/lib/special.ts): others see it locked. */
export const isSpecialPalette = (p: Palette) => PALETTES.some((x) => x.key === p && x.special);

const listeners = new Set<() => void>();

function readTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/**
 * The night and the person's theme on the page (true), or off it (false): the Nodes design has a light page of its own
 * (shared/lib/design.tsx). The saved choice stays, so it is back with the other two designs.
 */
export function wearNight(on: boolean) {
  const root = document.documentElement;
  root.classList.toggle("dark", on);
  let palette: string | null = null;
  let tint: string | null = null;
  try {
    palette = localStorage.getItem(PALETTE_KEY);
    tint = localStorage.getItem(TINT_KEY);
  } catch {}
  if (on && palette && palette !== "wine" && PALETTES.some((x) => x.key === palette)) root.dataset.theme = palette;
  else delete root.dataset.theme;
  if (on && tint && tint !== "own" && TINTS.some((x) => x.key === tint)) root.dataset.tint = tint;
  else delete root.dataset.tint;
  listeners.forEach((l) => l());
}

function readPalette(): Palette {
  const p = document.documentElement.dataset.theme;
  if (p && OLD_PALETTES[p]) return OLD_PALETTES[p];
  return PALETTES.some((x) => x.key === p) ? (p as Palette) : "wine";
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {}
  document.documentElement.classList.toggle("dark", theme === "dark");
  listeners.forEach((l) => l());
}

export function setPalette(palette: Palette) {
  try {
    localStorage.setItem(PALETTE_KEY, palette);
  } catch {}
  if (palette === "wine") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = palette;
  listeners.forEach((l) => l());
}

export function setTint(tint: Tint) {
  try {
    if (tint === "own") localStorage.removeItem(TINT_KEY);
    else localStorage.setItem(TINT_KEY, tint);
  } catch {}
  if (tint === "own") delete document.documentElement.dataset.tint;
  else document.documentElement.dataset.tint = tint;
  listeners.forEach((l) => l());
}

function readTint(): Tint {
  const t = document.documentElement.dataset.tint;
  return TINTS.some((x) => x.key === t) ? (t as Tint) : "own";
}

export function useTint(): Tint {
  return useSyncExternalStore(subscribe, readTint, () => "own");
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, () => "light");
}

export function usePalette(): Palette {
  return useSyncExternalStore(subscribe, readPalette, () => "wine");
}
