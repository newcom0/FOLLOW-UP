import type { NavItem } from "@/shared/lib/access";
import type { PlanetItem, PlanetStage } from "@/shared/ui/galaxy/planet-sky";

/**
 * Where each planet sits while its page is open, so the page moves round the screen as you travel: on the start side,
 * on the end side, or on top. The planets take the places in turn round the circle.
 */
const STAGES: PlanetStage[] = ["start", "end", "top"];
// Pages that need the screen's full height keep their planet at the side (the chat's sky of stars).
const SIDE: Record<string, PlanetStage> = { chat: "free" };

/**
 * The galaxy map of one menu: the sun (the company: it opens the whole map) in the middle and every page a planet on
 * the one circle round it (Yasser, 17 December 2026: "make them in the main circle, not an addition to other
 * planets"). What is inside a page shows round its planet as small planets when you open it (moons.ts).
 */
export function planetsTree(items: NavItem[], tr: (ar: string, en: string) => string, sun: { ar: string; en: string }): PlanetItem[] {
  let n = 0;
  const stage = (key: string) => SIDE[key] ?? STAGES[n++ % STAGES.length];
  return [
    { key: "sun", label: tr(sun.ar, sun.en), href: null, parent: null },
    ...items.map((t) => ({ key: t.key, label: tr(t.ar, t.en), href: t.href, parent: "sun", stage: stage(t.key) })),
  ];
}
