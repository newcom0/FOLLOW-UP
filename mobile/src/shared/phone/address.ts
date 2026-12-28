// Where the person is in the app, as an address like the website's ("/projects/5?tab=people"), with its history. The
// website's code asks for it through next/navigation and window.history (src/stand-ins, ./browser.ts), so a map node, a
// tab, a filter and a link mean the same here as there, and the phone's Back goes back through them.
//
// In the Nodes design one screen, the map, reads the address. In the dashboard design each page of the history is a
// screen of its own (shared/shell/screens.tsx): it is given its own place (PlaceContext), so a page underneath stays what
// it was. A tab or a filter changes the address but not the page: it stays on the same screen.
import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { Linking } from "react-native";
import { openProfile } from "@/shared/lib/people";
import { paramAfter } from "@/shared/lib/route-param";

export interface Place {
  /** One number for each step, so that a list of places has keys. */
  id: number;
  path: string;
  /** "" or "?tab=people". */
  search: string;
  /** How it came: from the page before it ("push"), or as a part of the app of its own (the bar at the bottom). */
  how: "push" | "root";
}

/** The website's own address: a link to it written in a message opens here (app/root.tsx has the ones that come from outside). */
const SITES = ["https://stage-d9p.pages.dev", "https://follow2.newcom0.dev", "followup://"];
const ORIGIN = "https://app.local";

let count = 0;
let places: Place[] = [{ id: count++, path: "/", search: "", how: "root" }];
let at = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

function placeOf(href: string | URL, how: Place["how"] = "push"): Place {
  const url = new URL(String(href), ORIGIN + here().path);
  return { id: count++, path: url.pathname.length > 1 ? url.pathname.replace(/\/$/, "") : url.pathname, search: url.search, how };
}
export const here = (): Place => places[at];
export const hrefOf = (p: Place) => p.path + p.search;

/** One step on. The same address again is no step. */
export function push(href: string | URL) {
  const next = placeOf(href);
  if (hrefOf(next) === hrefOf(here())) return;
  // A long visit doesn't grow for ever.
  places = [...places.slice(Math.max(0, at - 60), at + 1), next];
  at = places.length - 1;
  tell();
}
/** The same step with another address. */
export function replace(href: string | URL) {
  const now = here(), next = { ...placeOf(href, now.how), id: now.id };
  if (hrefOf(next) === hrefOf(now)) return;
  places = places.map((p, i) => (i === at ? next : p));
  tell();
}
/** Another part of the app (the bar at the bottom): Back leads from there to `home`, and from `home` out of the app. */
export function root(href: string, home: string) {
  const next = placeOf(href, "root");
  places = hrefOf(next) === home ? [next] : [placeOf(home, "root"), next];
  at = places.length - 1;
  tell();
}
/** Signed in or out: nothing of before stays. */
export function restart(href: string) {
  places = [placeOf(href, "root")];
  at = 0;
  tell();
}
export const canGoBack = () => at > 0;
export const canGoForward = () => at < places.length - 1;
/** Steps back (minus) or forward; false when there is none. */
export function go(by: number): boolean {
  const to = Math.min(places.length - 1, Math.max(0, at + by));
  if (to === at) return false;
  at = to;
  tell();
  return true;
}
export const back = () => go(-1);
export const forward = () => go(1);

/** The steps up to now, for the dashboard's screens. The list is the same one while nothing changed. */
let trail: Place[] = [];
export const useTrail = () =>
  useSyncExternalStore(subscribe, () => {
    if (trail.length !== at + 1 || trail.some((p, i) => p !== places[i])) trail = places.slice(0, at + 1);
    return trail;
  });

export const PlaceContext = createContext<Place | null>(null);
/** The place of this screen; the one the person is at, for what belongs to no screen. */
export function usePlace(): Place {
  const now = useSyncExternalStore(subscribe, here);
  return useContext(PlaceContext) ?? now;
}
export function useSearch() {
  const { search } = usePlace();
  return useMemo(() => new URLSearchParams(search), [search]);
}

/**
 * Follows a link as a press on the website does: a person's opens their profile over the page, another site's opens in the
 * phone's browser, and the rest is a step in the app.
 */
export function follow(href: string) {
  const site = SITES.find((s) => href.startsWith(s));
  const own = site ? `/${href.slice(site.length).replace(/^\/+/, "")}` : href;
  if (/^[a-z][a-z\d+.-]*:/i.test(own)) return void Linking.openURL(own).catch(() => {});
  const who = Number(paramAfter(own.split("?")[0], "people"));
  if (who) return openProfile(who);
  push(own);
}

/** What is open over the page, the last one on top: Back (./back.ts) closes it before it moves the page. */
const over: (() => boolean | void)[] = [];
/** `close` answers false when there was nothing to close. Returns the way to stop. */
export function onBack(close: () => boolean | void) {
  over.push(close);
  return () => {
    const i = over.lastIndexOf(close);
    if (i >= 0) over.splice(i, 1);
  };
}
export function closeOver(): boolean {
  for (let i = over.length - 1; i >= 0; i--) if (over[i]() !== false) return true;
  return false;
}
