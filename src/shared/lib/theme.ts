// Day, night, or fully dark (the client, 7 December 2026: "a fully dark mode, with the two we already have"). The choice
// is saved in the browser; the first time it follows the device's setting (day or night). "black" is a night mode too
// (the <html> gets "dark" and "black"), so every dark: style applies, and styles.css only swaps the colours for neutral
// blacks and greys.
import { useSyncExternalStore } from "react";
import { THEME_KEY } from "./boot";

export type Theme = "light" | "dark" | "black";

const listeners = new Set<() => void>();

function readTheme(): Theme {
  const c = document.documentElement.classList;
  return c.contains("black") ? "black" : c.contains("dark") ? "dark" : "light";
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
  document.documentElement.classList.toggle("dark", theme !== "light");
  document.documentElement.classList.toggle("black", theme === "black");
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, () => "light");
}
