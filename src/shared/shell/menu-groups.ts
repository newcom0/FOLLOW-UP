// The menu's three parts, in the order people need them: the daily work, how it is going, and the office's own pages.
import type { NavItem } from "@/shared/lib/access";

// A page not named here (a new one) joins the last part.
const GROUPS: { key: string; ar: string; en: string; pages: string[] }[] = [
  { key: "work", ar: "العمل", en: "Work", pages: ["dashboard", "my-tasks", "projects", "chat", "quick-actions", "announcements"] },
  { key: "people", ar: "الأداء والفرق", en: "People and results", pages: ["overview", "performance", "teams", "ratings", "reports", "monitoring", "request-tracking"] },
  { key: "office", ar: "الإدارة", en: "Office", pages: [] },
];
export function inGroups(items: NavItem[]) {
  const named = new Set(GROUPS.flatMap((g) => g.pages));
  return GROUPS.map((g) => ({ ...g, items: items.filter((i) => (g.pages.length ? g.pages.includes(i.key) : !named.has(i.key))) })).filter((g) => g.items.length);
}

// Where only some pages have room (a phone's bar, the board's pill): what people open many times a day, in this order.
const OFTEN = ["dashboard", "my-tasks", "projects", "chat", "announcements", "overview", "performance", "reports", "requests", "admin", "audit"];
const often = (items: NavItem[]) => OFTEN.flatMap((k) => items.find((i) => i.key === k) ?? []);
/** The four on a phone's bar. */
export const forPhone = (items: NavItem[]) => often(items).slice(0, 4);
/** All of them, those first. */
export const oftenFirst = (items: NavItem[]) => [...often(items), ...items.filter((i) => !OFTEN.includes(i.key))];
