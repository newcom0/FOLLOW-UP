// A person's own shortcuts: the places they open many times a day, one press away (the CEO, 30 December 2026, TSK-1558:
// "a shortcut for the chat with team x, a shortcut for the inbox… fast access, without a sequence of clicks every time").
// Kept per person on this device, like the keys (shared/keys/store.ts); the server has no call for it yet
// (docs/backend.md section 18.2).
import { useMemo, useSyncExternalStore } from "react";
import type { RowKind } from "@/features/search";
import { activeNavKey, NAV } from "@/shared/lib/access";
import { getSessionUser } from "@/shared/lib/session";

export interface Tile {
  /** Where it goes: also what it is known by, so nothing is there twice. */
  href: string;
  kind: RowKind;
  title: string;
  title_en?: string;
  /** What the person calls it. */
  name?: string;
}
/** More than these is a menu again. */
export const MOST = 20;

const KINDS_OF: RowKind[] = ["page", "project", "task", "bug", "announcement", "person", "team", "chat"];
const isTile = (t: unknown): t is Tile => {
  const x = t as Partial<Tile> | null;
  // Only addresses of this site: what is kept in a browser is not trusted with a press.
  return !!x && typeof x === "object" && typeof x.href === "string" && /^\/(?!\/)/.test(x.href) && typeof x.title === "string" && KINDS_OF.includes(x.kind!) && [x.title_en, x.name].every((s) => s === undefined || typeof s === "string");
};
export function readTiles(text: string): Tile[] {
  try {
    const all: unknown = JSON.parse(text || "[]");
    return Array.isArray(all) ? all.filter(isTile).slice(0, MOST) : [];
  } catch {
    return [];
  }
}

export const withTile = (tiles: Tile[], tile: Tile) => (tiles.length >= MOST || tiles.some((t) => t.href === tile.href) ? tiles : [...tiles, tile]);
export const withoutTile = (tiles: Tile[], href: string) => tiles.filter((t) => t.href !== href);
export const renamed = (tiles: Tile[], href: string, name: string) => tiles.map((t) => (t.href === href ? { ...t, name: name.trim().slice(0, 40) || undefined } : t));
/** One tile to the place of another; the ones between move over. */
export function moved(tiles: Tile[], href: string, to: number): Tile[] {
  const from = tiles.findIndex((t) => t.href === href);
  if (from < 0) return tiles;
  const rest = tiles.filter((_, i) => i !== from);
  const at = Math.max(0, Math.min(rest.length, to));
  return [...rest.slice(0, at), tiles[from], ...rest.slice(at)];
}
/** Its name on the panel: the person's own, or the thing's in the language of the page. */
export const tileName = (t: Tile, lang: "ar" | "en") => t.name || (lang === "en" && t.title_en) || t.title;

/**
 * Is the person there now? "at": this is its place. "in": further inside it (a chat of the chats, another track of the
 * project), so a press goes to the place itself first.
 */
export function standsAt(tile: Tile, path: string, query: URLSearchParams): "at" | "in" | null {
  const [own, asked = ""] = tile.href.split("?"), wants = new URLSearchParams(asked), part = query.get("at");
  // The map's home and its own parts are the projects' address with a word more: they are not the projects.
  if (part && wants.get("at") !== part) return null;
  if (own === path) return [...wants].every(([k, v]) => query.get(k) === v) ? "at" : "in";
  const page = activeNavKey(path);
  return tile.kind === "page" && !!page && NAV.find((n) => n.key === page)?.href === tile.href ? "in" : null;
}

const place = () => `p3.tiles.${getSessionUser()?.id ?? 0}`;
const CHANGED = "p3:tiles";
const raw = () => (typeof window === "undefined" ? "" : (window.localStorage.getItem(place()) ?? ""));
export const tilesNow = () => readTiles(raw());
/**
 * Changes the panel, from what is on it at this moment: adding a person's chat waits for the server, and what was put on
 * the panel meanwhile stays.
 */
export function changeTiles(how: (now: Tile[]) => Tile[]) {
  const tiles = how(tilesNow());
  if (tiles.length) window.localStorage.setItem(place(), JSON.stringify(tiles));
  else window.localStorage.removeItem(place());
  window.dispatchEvent(new Event(CHANGED));
}
function listen(tell: () => void) {
  window.addEventListener(CHANGED, tell);
  window.addEventListener("storage", tell);
  return () => {
    window.removeEventListener(CHANGED, tell);
    window.removeEventListener("storage", tell);
  };
}
export function useTiles() {
  const text = useSyncExternalStore(listen, raw, () => "");
  return useMemo(() => readTiles(text), [text]);
}
