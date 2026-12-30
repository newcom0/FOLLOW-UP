// Which part of the map an address is on. The address always says what is open, so a link, Back, the search and a
// notification all lead there. Pure, tested in tests/unit/nodes-map.test.ts.
import { activeNavKey } from "@/shared/lib/access";

/** Home: only the person and the site's sections. */
export const HOME = "home";
export const HOME_HREF = `/?at=${HOME}`;
/** The site's own tools (accounts, the log, settings, permissions) are together under one node when there are several. */
export const MANAGE = "manage";
/** The second main circle: who is online, who works on what (overview.tsx). */
export const OVERVIEW = "overview";
/** The third: the person's own shortcuts (my-shortcuts.tsx). */
export const SHORTCUTS = "shortcuts";
export const MANAGE_KEYS = ["admin", "audit", "users", "advanced", "permissions"];
/** What the monitoring officer works with is together too. */
export const MONITOR_KEYS = ["monitoring", "request-tracking", "quick-actions"];

/** In an address: the site's own page at it is open in the wide window (whole.tsx). */
export const WHOLE = "full";

export interface Here {
  path: string;
  query: URLSearchParams;
}

export const addressOf = (path: string, query: URLSearchParams | string) => {
  const q = query.toString();
  return q ? `${path}?${q}` : path;
};

export function hereOf(address: string): Here {
  const at = address.indexOf("?");
  return { path: at < 0 ? address : address.slice(0, at), query: new URLSearchParams(at < 0 ? "" : address.slice(at + 1).split("#")[0]) };
}

/** The section of the map an address is in; null at home. */
export function sectionOf({ path, query }: Here): string | null {
  const at = query.get("at");
  if (at === HOME) return null;
  if (at === MANAGE || at === SHORTCUTS) return at;
  if (path.startsWith("/tasks/") && query.get("in") === "my-tasks") return "my-tasks";
  const key = activeNavKey(path) ?? path.split("/")[1];
  if (MANAGE_KEYS.includes(key)) return MANAGE;
  if (MONITOR_KEYS.includes(key)) return "monitoring";
  return key;
}

/** The same address with one part of its query changed (null takes it out). */
export function withQuery(here: Here, change: Record<string, string | number | null>): string {
  const q = new URLSearchParams(here.query);
  for (const [k, v] of Object.entries(change)) {
    if (v === null) q.delete(k);
    else q.set(k, String(v));
  }
  return addressOf(here.path, q);
}
