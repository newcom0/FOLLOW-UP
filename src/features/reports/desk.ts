// The CEO's quick management (the client, 7 December 2026: "make the CEO account administrative … something to scroll
// and choose the pages he needs", after a Team Productivity design): one folder card per page he runs, with its live
// numbers. Which pages he keeps, and in what order, is his choice (kept in this browser). Pure, tested in
// tests/unit/desk.test.ts.

/** The pages a folder card can open. */
export type DeskKey = "projects" | "inbox" | "reports" | "teams" | "performance" | "announcements" | "bugs" | "chat" | "completed" | "admin" | "audit" | "advanced";

export const DESK_KEYS: DeskKey[] = ["projects", "inbox", "reports", "teams", "performance", "announcements", "bugs", "chat", "completed", "admin", "audit", "advanced"];

/** The cards a new desk starts with: the daily ones first; the rest can be added. */
export const DESK_DEFAULT: DeskKey[] = ["projects", "inbox", "reports", "teams", "performance", "announcements", "bugs", "completed"];

/**
 * The saved choice, cleaned: known pages only, each once, in the saved order. Anything unreadable gives the default,
 * and an empty choice too (the desk is never empty).
 */
export function deskChoice(saved: unknown): DeskKey[] {
  if (!Array.isArray(saved)) return DESK_DEFAULT;
  const keys = [...new Set(saved.filter((k): k is DeskKey => DESK_KEYS.includes(k as DeskKey)))];
  return keys.length ? keys : DESK_DEFAULT;
}

/** Moves a card one place earlier (-1) or later (+1) in the order; at an end it stays. */
export function moveKey(keys: DeskKey[], key: DeskKey, by: -1 | 1): DeskKey[] {
  const i = keys.indexOf(key);
  const j = i + by;
  if (i < 0 || j < 0 || j >= keys.length) return keys;
  const next = [...keys];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** The card nearest the middle of the strip: the one that is "in front". `centers` are the cards' middles. */
export function nearestTo(middle: number, centers: number[]) {
  let best = 0;
  centers.forEach((c, i) => {
    if (Math.abs(c - middle) < Math.abs(centers[best] - middle)) best = i;
  });
  return best;
}
