// The app's colours: the web app's first theme («عنّابي», wine), with the same values as its tokens in the web's
// src/app/styles.css, in day and night. Every colour on a screen comes from here. The other web themes (teal, amber,
// olive…) are added the same way later. The mode follows the phone until the person picks one.
import { useColorScheme } from "react-native";
import type { StatusTone } from "@/shared/api/types";
import { saved } from "./store";

export interface Colors {
  bg: string;
  card: string;
  card2: string;
  chip: string;
  text: string;
  muted: string;
  faint: string;
  line: string;
  lineStrong: string;
  accent: string;
  accentSoft: string;
  accentInk: string;
  onAccent: string;
  danger: string;
  dangerSoft: string;
  /** Task-status families: soft background + readable text. */
  st: Record<StatusTone, { bg: string; ink: string }>;
  /** Avatars: one pair per person, picked by their id. */
  av: { bg: string; ink: string }[];
  /** The pages bar (the web's .rail): a dark pill in the theme's deep colour, top to bottom, in day and night. */
  rail: { top: string; mid: string; bottom: string; icon: string };
  /** The glossy ball under the page you are on (the web's .rail-ball), and the icon on it. */
  ball: { tint: string; mid: string; edge: string; ink: string };
}

const light: Colors = {
  bg: "#f9f7f4",
  card: "#ffffff",
  card2: "#faf8f6",
  chip: "#f2dace",
  text: "#2a1620",
  muted: "#6b5560",
  faint: "#7a6470",
  line: "#e9e3de",
  lineStrong: "#d49a9a",
  accent: "#7c0e44",
  accentSoft: "#f2dace",
  accentInk: "#7c0e44",
  onAccent: "#ffffff",
  danger: "#a3261b",
  dangerSoft: "#fbe7e5",
  st: {
    new: { bg: "#e9e8e3", ink: "#45484f" },
    todo: { bg: "#ece6f8", ink: "#55399e" },
    progress: { bg: "#f2dace", ink: "#7c0e44" },
    review: { bg: "#fcefd9", ink: "#7a4500" },
    testing: { bg: "#dcedf8", ink: "#165f86" },
    done: { bg: "#dcf2e6", ink: "#1b6b43" },
    blocked: { bg: "#fbe7e5", ink: "#a3261b" },
    cancelled: { bg: "#ecebe9", ink: "#6b6763" },
  },
  av: [
    { bg: "#f2dace", ink: "#7c0e44" },
    { bg: "#dcf2e6", ink: "#1b6b43" },
    { bg: "#fcefd9", ink: "#7a4500" },
    { bg: "#fbe3ec", ink: "#8e1f4c" },
    { bg: "#dcedf8", ink: "#165f86" },
  ],
  rail: { top: "#4a1730", mid: "#2a0d1b", bottom: "#1a0811", icon: "rgba(255,255,255,0.62)" },
  ball: { tint: "#f2dace", mid: "#d49a9a", edge: "#aa5e7a", ink: "#3b0720" },
};

const dark: Colors = {
  bg: "#170d12",
  card: "#22141b",
  card2: "#1c1016",
  chip: "#33202a",
  text: "#f6ebef",
  muted: "#c4a9b4",
  faint: "#ad929e",
  line: "#3a2530",
  lineStrong: "#aa5e7a",
  accent: "#d49a9a",
  accentSoft: "#4a1830",
  accentInk: "#f2dace",
  onAccent: "#3b0720",
  danger: "#ffaaa2",
  dangerSoft: "#3a1d1d",
  st: {
    new: { bg: "#2a2e35", ink: "#c4c8cf" },
    todo: { bg: "#2e2547", ink: "#cdb9ff" },
    progress: { bg: "#4a1830", ink: "#f2dace" },
    review: { bg: "#3a2a12", ink: "#f6c681" },
    testing: { bg: "#14324a", ink: "#9fd3ff" },
    done: { bg: "#143a2a", ink: "#86dcae" },
    blocked: { bg: "#3a1d1d", ink: "#ffaaa2" },
    cancelled: { bg: "#2a2827", ink: "#a9a49f" },
  },
  av: [
    { bg: "#4a1830", ink: "#f2dace" },
    { bg: "#143a2a", ink: "#86dcae" },
    { bg: "#3a2a12", ink: "#f6c681" },
    { bg: "#3a1d2a", ink: "#ffb3cf" },
    { bg: "#14324a", ink: "#9fd3ff" },
  ],
  rail: { top: "#4a1730", mid: "#2a0d1b", bottom: "#1a0811", icon: "rgba(255,255,255,0.62)" },
  ball: { tint: "#f2dace", mid: "#9b5470", edge: "#c98aa3", ink: "#3b0720" },
};

export type Mode = "system" | "light" | "dark";

const mode = saved<Mode>("p3.mode", "system");
export const setMode = (m: Mode) => mode.set(m);
export const useMode = mode.use;

/** The colours to draw with now, and whether it is night. */
export function useTheme(): { c: Colors; dark: boolean } {
  const chosen = mode.use();
  const system = useColorScheme();
  const isDark = chosen === "dark" || (chosen === "system" && system === "dark");
  return isDark ? DARK : LIGHT;
}

// The same objects every time, so memoized cards don't redraw when nothing changed.
const LIGHT = { c: light, dark: false };
const DARK = { c: dark, dark: true };

/** The one font of the app (as on the web): Readex Pro, loaded in the root layout. */
export const FONT = {
  regular: "ReadexPro_400Regular",
  medium: "ReadexPro_500Medium",
  semibold: "ReadexPro_600SemiBold",
} as const;
