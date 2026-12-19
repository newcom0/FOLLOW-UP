// The look of the site: a theme (its colours) and a mode (day or night), chosen apart (the client, 7 December 2026:
// "make Appearance a button to enter and find themes … the first is this one, and two more that suit a task manager,
// every one with light and dark"; the fourth, olive and sand, replaced indigo and lime on 8 December 2026).
// Both are saved in the browser. The mode follows the device's setting the first time. On <html>: the class "dark" for
// night, and data-theme for any theme but the first (styles.css swaps the colour tokens for each).
import { useSyncExternalStore } from "react";
import { PALETTE_KEY, THEME_KEY } from "./boot";

export type Theme = "light" | "dark";
export type Palette = "wine" | "teal" | "amber" | "olive" | "crimson" | "sapphire" | "onyx" | "aurora";

/** The colours a theme's small preview is drawn with (the same values as its tokens in styles.css). */
interface Swatch {
  bg: string;
  card: string;
  chip: string;
  text: string;
  accent: string;
  onAccent: string;
}

export const PALETTES: { key: Palette; ar: string; en: string; aboutAr: string; aboutEn: string; light?: Swatch; dark: Swatch; special?: true }[] = [
  {
    key: "wine",
    // The key stays "wine" (it is saved in each browser); since 17 December 2026 it is the galaxy.
    ar: "المجرّة",
    en: "Galaxy",
    aboutAr: "ألوان المنصة: ليل أزرق عميق، بنفسجي وأرجواني، وأزرق جليدي.",
    aboutEn: "The platform's own colours: a deep navy night, violet and magenta, and ice blue.",
    light: { bg: "#f4f3fa", card: "#ffffff", chip: "#ebe7f6", text: "#140f26", accent: "#690e6f", onAccent: "#ffffff" },
    dark: { bg: "#05081a", card: "#0c0f27", chip: "#181b3c", text: "#eef0fb", accent: "#d98be8", onAccent: "#1a0524" },
  },
  {
    key: "teal",
    ar: "فيروزي",
    en: "Teal",
    aboutAr: "هادئ ومريح للعين في يوم عمل طويل.",
    aboutEn: "Calm and easy on the eyes through a long working day.",
    light: { bg: "#f5f8f8", card: "#ffffff", chip: "#d9eeee", text: "#10292d", accent: "#0e5f66", onAccent: "#ffffff" },
    dark: { bg: "#0b1517", card: "#122023", chip: "#1b2e31", text: "#e8f4f4", accent: "#7fd3cf", onAccent: "#06302f" },
  },
  {
    key: "amber",
    ar: "فحمي وكهرماني",
    en: "Graphite & amber",
    aboutAr: "رمادي محايد ولمسة كهرمانية تُبرز ما يحتاج انتباهك.",
    aboutEn: "Neutral graphite, with amber for what needs your attention.",
    light: { bg: "#f7f7f5", card: "#ffffff", chip: "#f1eadb", text: "#1f1f23", accent: "#9a4d00", onAccent: "#ffffff" },
    dark: { bg: "#121214", card: "#1b1b1f", chip: "#26262b", text: "#f2f2f3", accent: "#f5b454", onAccent: "#2a1a00" },
  },
  {
    key: "olive",
    ar: "زيتوني ورملي",
    en: "Olive & sand",
    aboutAr: "أخضر زيتوني هادئ، ولمسة رملية دافئة.",
    aboutEn: "A quiet olive green, with a warm touch of sand.",
    light: { bg: "#f7f7f2", card: "#ffffff", chip: "#e6ecd8", text: "#1c2416", accent: "#3f5f2a", onAccent: "#ffffff" },
    dark: { bg: "#0f130c", card: "#171d13", chip: "#222a1c", text: "#eef1e6", accent: "#b5cf86", onAccent: "#1a260f" },
  },
  // Two more (Yasser, 19 December 2026: "add two more themes, make one of them red"): night only, like the whole site.
  {
    key: "crimson",
    ar: "قرمزي",
    en: "Crimson",
    aboutAr: "ليل داكن بلون النبيذ، ووهج أحمر قرمزي لما يحتاج انتباهك.",
    aboutEn: "A dark wine-black night, with a crimson glow for what needs you.",
    dark: { bg: "#10060a", card: "#1b0b11", chip: "#2b1219", text: "#f9ecee", accent: "#f2596d", onAccent: "#2a0309" },
  },
  {
    key: "sapphire",
    ar: "ياقوت أزرق",
    en: "Sapphire",
    aboutAr: "أزرق المحيط العميق ولمسة سماوية صافية.",
    aboutEn: "Deep ocean blue with a clear sky-blue touch.",
    dark: { bg: "#050b18", card: "#0b1426", chip: "#142138", text: "#eaf2ff", accent: "#6cb4ff", onAccent: "#04172f" },
  },
  // The two themes of special members (shared/lib/special.ts, Yasser 14 December 2026).
  {
    // Was "Amethyst & gold" (violet) until Yasser asked for new colours, 14 December 2026; boot.ts moves the old key.
    key: "onyx",
    ar: "أسود وذهب",
    en: "Onyx & gold",
    aboutAr: "أسود فاحم ولمسة ذهبية لامعة. للأعضاء المميّزين.",
    aboutEn: "Deep onyx black with a gleam of gold. For special members.",
    light: { bg: "#f7f6f3", card: "#ffffff", chip: "#ece7da", text: "#17150f", accent: "#7a5c12", onAccent: "#ffffff" },
    dark: { bg: "#0b0a08", card: "#15130f", chip: "#221e17", text: "#f4efe2", accent: "#e3bd5e", onAccent: "#1f1600" },
    special: true,
  },
  {
    key: "aurora",
    ar: "شفق قطبي",
    en: "Aurora",
    aboutAr: "أزرق الليل ووهج أخضر كالشفق. للأعضاء المميّزين.",
    aboutEn: "Night blue with a green glow, like the northern lights. For special members.",
    light: { bg: "#f4f7fc", card: "#ffffff", chip: "#dce6fa", text: "#0f1a2e", accent: "#1d4fb3", onAccent: "#ffffff" },
    dark: { bg: "#070d1a", card: "#0f1729", chip: "#18233b", text: "#e8f1ff", accent: "#5fe3c8", onAccent: "#04302a" },
    special: true,
  },
];

/** A special member's theme (shared/lib/special.ts): others see it locked. */
export const isSpecialPalette = (p: Palette) => PALETTES.some((x) => x.key === p && x.special);

const listeners = new Set<() => void>();

function readTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function readPalette(): Palette {
  const p = document.documentElement.dataset.theme;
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

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, () => "light");
}

export function usePalette(): Palette {
  return useSyncExternalStore(subscribe, readPalette, () => "wine");
}
