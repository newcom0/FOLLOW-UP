// How the Nodes design is laid out on a phone: "line", its circles one under another on a line with their names beside
// them (phone-map.tsx), or "map", the free map of the website (node-map.tsx). The line is the usual one; the person can
// change it in the window of the designs (shared/shell/design-choice.tsx), and this device remembers it.
import { useSyncExternalStore } from "react";

export type Way = "line" | "map";
const KEY = "p3.app.way";
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const kept = () => localStorage.getItem(KEY);

export const useWay = (): Way => (useSyncExternalStore(subscribe, kept) === "map" ? "map" : "line");
export function setWay(way: Way) {
  localStorage.setItem(KEY, way);
  listeners.forEach((l) => l());
}
