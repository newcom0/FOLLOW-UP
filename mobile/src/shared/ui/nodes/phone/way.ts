// How the Nodes design is laid out on a phone: "line", its circles one under another on a line with their names beside
// them (phone-map.tsx), or "map", the free map of the website (node-map.tsx). The line is the usual one; the person can
// change it on the home page, and this device remembers it. The galaxy is a journey from planet to planet: there it is
// the map until they say otherwise.
import { useSyncExternalStore } from "react";
import { useLook, type Look } from "@/shared/lib/look";

export type Way = "line" | "map";
const KEY = "p3.app.way";
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const kept = () => localStorage.getItem(KEY);

export const wayOf = (kept: string | null, look: Look): Way => (kept === "line" || kept === "map" ? kept : look === "galaxy" ? "map" : "line");
export function useWay(): Way {
  const look = useLook();
  return wayOf(useSyncExternalStore(subscribe, kept), look);
}
export function setWay(way: Way) {
  localStorage.setItem(KEY, way);
  listeners.forEach((l) => l());
}
