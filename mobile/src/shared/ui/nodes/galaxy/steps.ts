// What is open on the map, as planets: the same rules as in the website's node-map.tsx (a page of them at a time, the
// ones always there, the small ones round another), without its elements.
import type { MapLevel, MapNode } from "@web/shared/ui/nodes/node-map";
import type { Role, Scene, Twig } from "@web/shared/ui/nodes/engine";
import type { Room } from "../free-map";

/** How many stand along one way at a time, and fewer when small ones go round them; how many of those one shows. */
const FULL = { wide: 13, small: 7 }, FULL_KIN = 6, KIN = { most: 7, least: 4, rows: 20, small: 4 };
/** How many colours they take in turn (engine.ts). */
const TONES = 6;
/** Narrower and higher than this it is a phone held upright: the words are under the planet. */
const SHEET = { w: 860, h: 480 };
/** What a window that is let down still takes of the bottom. */
export const LOW = 76;

export interface Step {
  /** The keys from the root on, joined with "/". */
  path: string;
  level: MapLevel;
  nodes: MapNode[];
}
type Tr = (ar: string, en: string) => string;

function inSight(level: MapLevel, openKey: string | undefined, page: number, most: number, open: MapNode | undefined) {
  const all = level.nodes.filter((n) => !n.keep), kept = level.nodes.filter((n) => n.keep);
  const full = Math.max(3, most - Math.max(1, kept.length));
  // One more than a page is shown too: "more" would take its place.
  const cut = all.length > full + 1, pages = cut ? Math.ceil(all.length / full) : 1;
  const at = openKey ? all.findIndex((n) => n.key === openKey) : -1, p = at >= 0 && cut ? Math.floor(at / full) : Math.min(page, pages - 1);
  const nodes = cut ? all.slice(p * full, p * full + full) : all;
  // Opened from its address before the list is here, or not one of the list: it is still on the way.
  const lost = open && at < 0 && !kept.some((n) => n.key === openKey);
  return { nodes: [...nodes, ...(lost ? [open] : []), ...kept], from: p * full + 1, to: p * full + nodes.length, all: all.length, page: p, pages };
}
/** The more planets have small ones round them, the fewer each. */
function kinOf(nodes: MapNode[], wide: boolean) {
  const rows = (most: number) => nodes.reduce((sum, n) => sum + Math.max(KIN.least, Math.min(most, n.kids?.length ?? 0)), 0);
  let most = wide ? KIN.most : KIN.small;
  while (wide && most > KIN.least && rows(most) > KIN.rows) most--;
  return most;
}

/** The open path, and what is in sight at each of its nodes. `turn`: another page of a level was asked for. */
export function stepsOf(levels: MapLevel[], pages: Record<string, number>, wide: boolean, turn: (path: string, page: number) => void, tr: Tr): Step[] {
  return levels.map((level, i) => {
    const next = levels[i + 1]?.node, path = levels.slice(0, i + 1).map((l) => l.node.key).join("/");
    const kin = i > 0 && level.nodes.some((n) => n.kids?.length), full = kin ? FULL_KIN : wide ? FULL.wide : FULL.small;
    const seen = i === 0 ? { nodes: !next || level.nodes.some((n) => n.key === next.key) ? level.nodes : [...level.nodes, next], from: 1, to: level.nodes.length, all: level.nodes.length, page: 0, pages: 1 } : inSight(level, next?.key, pages[path] ?? 0, full, next);
    const other = (key: string, label: string, by: number, face: string): MapNode => ({ key, label, note: tr(`تراها ${seen.from}–${seen.to} من ${seen.all}`, `Showing ${seen.from}–${seen.to} of ${seen.all}`), weight: 0.3, look: "add", face, press: () => turn(path, seen.page + by) });
    const more = next ? [] : [...(seen.page > 0 ? [other("~before", tr("السابق", "Previous"), -1, "‹")] : []), ...(seen.page < seen.pages - 1 ? [other("~more", tr("المزيد", "More"), 1, "…")] : [])];
    const nodes = next ? seen.nodes.filter((n) => n.look !== "add" || n.key === next.key) : seen.nodes, most = kin && !next ? kinOf(nodes, wide) : 0;
    const few = (n: MapNode): MapNode => {
      if (!n.kids?.length) return n;
      if (!most) return { ...n, kids: undefined };
      return n.kids.length <= most ? n : { ...n, kids: [...n.kids.slice(0, most - 1), { key: "~rest", label: tr("البقية", "The rest"), href: n.href, look: "done", face: `+${n.kids.length - most + 1}` }] };
    };
    return { path, level, nodes: [...nodes.map(few), ...more] };
  });
}

/** The same as the journey knows them. */
export function twigsOf(steps: Step[], panel: Scene["panel"]): Twig[] {
  const all: Twig[] = [], last = steps.length - 1;
  steps.forEach((s, i) => {
    const role: Role = i === last ? "hub" : "past", { node } = s.level;
    // The open one keeps its place among the others beside it, and its colour.
    const at = all.findIndex((t) => t.path === s.path);
    const own: Twig = { path: s.path, parent: i ? steps[i - 1].path : null, role, weight: node.weight ?? 0.5, arm: "ink", done: node.look === "done", tone: at >= 0 ? all[at].tone : i ? 0 : undefined, second: !!node.second, left: node.left };
    if (at >= 0) all[at] = own;
    else all.push(own);
    s.nodes.forEach((n, k) => all.push({ tone: k % TONES, path: `${s.path}/${n.key}`, parent: s.path, role: i === last ? "leaf" : "dot", weight: n.weight ?? 0.5, arm: n.look === "add" ? "dash" : n.look === "done" ? "soft" : "ink", done: n.look === "done", second: !!n.second, left: n.left, ...(i === last && { goes: !!n.finish, takes: n.takes }) }));
    if (i && i === last) for (const n of s.nodes) n.kids?.forEach((x, k) => all.push({ tone: k % TONES, path: `${s.path}/${n.key}/${x.key}`, parent: `${s.path}/${n.key}`, role: "leaf", weight: 0.2, arm: x.look === "done" ? "soft" : "ink", done: x.look === "done", kid: true }));
  });
  // A page over the map hides what its node holds.
  return panel === "page" ? all.filter((t) => t.role !== "leaf") : all;
}

/** The place the journey has: the map's own size, where it is on the screen, and what a window takes of it. Here every window comes from the bottom (map-window.tsx). */
export function roomOf(twigs: Twig[], { w, h, screen, mirror, panel, low, floor }: { w: number; h: number; screen: Room["screen"]; mirror: boolean; panel: Scene["panel"]; low: boolean; floor: number }): Room {
  const home = twigs.find((t) => t.parent === null)!, held = twigs.filter((t) => t.parent === home.path), open = twigs.find((t) => t.parent === home.path && (t.role === "hub" || t.role === "past"));
  // The planet stands at the side where its own stood at home.
  const first = open ? held.filter((t) => t.arm !== "dash").findIndex((t) => t === open) : 0;
  const side = open?.second ? (open.left ? -1 : 1) : (first < (held.length || 1) / 2 ? 1 : -1) * (mirror ? -1 : 1);
  return { w, h, screen, tall: w < SHEET.w && h >= SHEET.h, side: side > 0 ? 1 : -1, mirror, lane: 0, floor, over: !!panel && !low } as Room;
}
