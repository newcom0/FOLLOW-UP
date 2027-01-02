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

export interface Place {
  /** One number for each step, so that a list of places has keys. */
  id: number;
  path: string;
  /** "" or "?tab=people". */
  search: string;
  /** "" or "#comments": a part of the page. It is not a step of its own. */
  hash: string;
  /** How it came: from the page before it ("push"), or as a part of the app of its own (the bar at the bottom). */
  how: "push" | "root";
}

/** The website's own address: a link to it written in a message opens here (app/root.tsx has the ones that come from outside). */
const SITES = ["https://follow.newcom0.dev", "https://follow.ama8.uk", "followup://"];
const ORIGIN = "https://app.local";

let count = 0;
let places: Place[] = [{ id: count++, path: "/", search: "", hash: "", how: "root" }];
let at = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

function placeOf(href: string | URL, how: Place["how"] = "push"): Place {
  const url = new URL(String(href), ORIGIN + hrefOf(here()));
  return { id: count++, path: url.pathname.length > 1 ? url.pathname.replace(/\/$/, "") : url.pathname, search: url.search, hash: url.hash, how };
}
export const here = (): Place => places[at];
export const hrefOf = (p: Place) => p.path + p.search;

/** Brings the part of the page that an address ends in into sight, once the page has it. */
let looking: ReturnType<typeof setTimeout> | undefined;
function showPart(hash: string, tries = 14) {
  clearTimeout(looking);
  const id = hash.slice(1);
  if (!id || !tries) return;
  looking = setTimeout(() => {
    const part = document.getElementById?.(id);
    if (part) part.scrollIntoView({ block: "start" });
    else showPart(hash, tries - 1);
  }, 180);
}

/** One step on. The same address again is no step, but it may ask for a part of the page. */
export function push(href: string | URL) {
  const next = placeOf(href);
  showPart(next.hash);
  if (hrefOf(next) === hrefOf(here())) {
    if (next.hash) {
      places = places.map((p, i) => (i === at ? { ...p, hash: next.hash } : p));
      tell();
      window.dispatchEvent({ type: "hashchange" } as Event);
    }
    return;
  }
  // A long visit doesn't grow for ever.
  places = [...places.slice(Math.max(0, at - 60), at + 1), next];
  at = places.length - 1;
  tell();
}
/** The same step with another address. */
export function replace(href: string | URL) {
  const now = here(), next = { ...placeOf(href, now.how), id: now.id };
  if (hrefOf(next) === hrefOf(now) && next.hash === now.hash) return;
  places = places.map((p, i) => (i === at ? next : p));
  tell();
}
/**
 * Another part of the app (the bar at the bottom): Back leads from there to `home`, and from `home` out of the app. A part
 * that is still there under the open page comes back as it was left, and pressing the open one changes nothing.
 */
export function root(href: string, home: string) {
  const next = placeOf(href, "root"), kept = (to: string) => places.slice(0, at + 1).find((p) => p.how === "root" && hrefOf(p) === to);
  const first = kept(home) ?? placeOf(home, "root"), to = hrefOf(next) === home ? first : (kept(hrefOf(next)) ?? next);
  if (to === here()) return;
  places = to === first ? [first] : [first, to];
  at = places.length - 1;
  tell();
}
/** Signed in or out: nothing of before stays. */
export function restart(href: string) {
  places = [placeOf(href, "root")];
  at = 0;
  tell();
}
/** The main page that a theme brought, not the person: the window they chose it in stays open over it (shared/ui/sheet.tsx). */
let brought = -1;
export function bring(step: (href: string) => void, href: string) {
  brought = count;
  step(href);
}
export const wasBrought = (p: Place) => p.id === brought;
/** The app starts again in a moment, with new code (../pwa/new-version.tsx): the person stays on the same page. */
const AGAIN = "p3.app.again";
export const startHereAgain = () => localStorage.setItem(AGAIN, JSON.stringify({ href: hrefOf(here()), at: Date.now() }));
export function wasHere(): string | null {
  const kept = localStorage.getItem(AGAIN);
  localStorage.removeItem(AGAIN);
  const { href, at: when } = JSON.parse(kept ?? "{}") as { href?: string; at?: number };
  return href && Date.now() - when! < 60_000 ? href : null;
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

/** Whether this screen is the one the person sees. A page under another one is still there, but asks for nothing and says nothing. */
export function useOnTop(): boolean {
  const mine = useContext(PlaceContext);
  return useSyncExternalStore(subscribe, () => !mine || here().path === mine.path);
}

/**
 * Follows a link as a press on the website does: a person's opens their profile over the page, another site's opens in the
 * phone's browser, and the rest is a step in the app.
 */
export function follow(href: string) {
  const site = SITES.find((s) => href.startsWith(s));
  const own = site ? `/${href.slice(site.length).replace(/^\/+/, "")}` : href;
  if (/^[a-z][a-z\d+.-]*:/i.test(own)) return void Linking.openURL(own).catch(() => {});
  const who = Number(/^\/people\/(\d+)\/?(?:[?#]|$)/.exec(own)?.[1]);
  if (who) return openProfile(who);
  // A link to the page one came from is the way back (the arrow at the top of a chat).
  const before = places[at - 1];
  if (before && hrefOf(before) === hrefOf(placeOf(own))) return showPart(placeOf(own).hash), void back();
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
