import type { NavItem } from "@/shared/lib/access";
import type { GalaxyItem } from "@/shared/ui";

/**
 * The galaxy map of one menu: the sun (the company: it takes you back to your page) in the middle and every page a
 * planet on the one circle round it (Yasser, 17 December 2026: "make them in the main circle, not an addition to other
 * planets").
 */
export function galaxyTree(items: NavItem[], tr: (ar: string, en: string) => string, sun: { ar: string; en: string }): GalaxyItem[] {
  return [{ key: "sun", label: tr(sun.ar, sun.en), href: null, parent: null }, ...items.map((t) => ({ key: t.key, label: tr(t.ar, t.en), href: t.href, parent: "sun" }))];
}
