import type { NavItem } from "@/shared/lib/access";
import type { GalaxyItem, GalaxyStage } from "@/shared/ui";

/**
 * Which page hangs from which on the galaxy map: pages that belong together share a branch (the tasks with the
 * projects, the announcements and the notes with the chat, the reports and the requests with the dashboard, the
 * performance and the ratings with the teams, the log with the administration). A page whose parent is not in this
 * person's menu hangs from the sun.
 */
const PARENT: Record<string, string> = {
  "my-tasks": "projects",
  announcements: "chat",
  inbox: "chat",
  reports: "dashboard",
  monitoring: "dashboard",
  "quick-actions": "dashboard",
  requests: "dashboard",
  performance: "teams",
  ratings: "teams",
  audit: "admin",
};

/**
 * Where each planet sits while its page is open, so the page moves round the screen as you travel: on the start side,
 * on the end side, or on top. A planet's children take the next places along, so a branch never repeats a place.
 */
const STAGES: GalaxyStage[] = ["start", "end", "top"];
// Pages that need the screen's full height keep their planet at the side (the chat's sky of stars).
const SIDE: Record<string, GalaxyStage> = { chat: "free" };

/** The galaxy map of one menu: the sun (the company: it opens the whole map) first, then each branch, parents first. */
export function galaxyTree(items: NavItem[], tr: (ar: string, en: string) => string, sun: { ar: string; en: string }): GalaxyItem[] {
  const keys = new Set(items.map((i) => i.key));
  const parentOf = (key: string) => (PARENT[key] && keys.has(PARENT[key]) ? PARENT[key] : "sun");
  const top = items.filter((i) => parentOf(i.key) === "sun");
  const out: GalaxyItem[] = [{ key: "sun", label: tr(sun.ar, sun.en), href: null, parent: null }];
  let n = 0;
  const stage = (key: string) => SIDE[key] ?? STAGES[n++ % STAGES.length];
  for (const t of top) {
    out.push({ key: t.key, label: tr(t.ar, t.en), href: t.href, parent: "sun", stage: stage(t.key) });
    for (const c of items.filter((i) => parentOf(i.key) === t.key)) out.push({ key: c.key, label: tr(c.ar, c.en), href: c.href, parent: t.key, stage: stage(c.key) });
  }
  return out;
}
