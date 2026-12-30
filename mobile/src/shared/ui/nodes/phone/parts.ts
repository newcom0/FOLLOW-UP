// What of an open circle goes where on a phone's page. Plain (scripts/phone.test.mjs).
import type { MapLevel, MapNode } from "@web/shared/ui/nodes/node-map";

export interface Parts {
  /** One under another on the line. */
  rows: MapNode[];
  /** What is always there beside them (its chat, its tools, the finished ones): a branch of the line. */
  side: MapNode[];
  /** What makes something new: the "+" in the corner. */
  adds: MapNode[];
  /** Its search: in the page's head. */
  find?: MapNode;
  /** The one that takes what is finished (a row pulled aside goes there). */
  takes?: string;
}
export function partsOf(nodes: MapNode[]): Parts {
  const adds = nodes.filter((n) => n.look === "add"), find = nodes.find((n) => n.key === "find" && n.press);
  const rest = nodes.filter((n) => n.look !== "add" && n !== find), rows = rest.filter((n) => !n.keep), side = rest.filter((n) => n.keep);
  // Nothing but the ones that are always there: then they are what the page is about.
  return { ...(rows.length ? { rows, side } : { rows: side, side: [] }), adds, find, takes: rest.find((n) => n.takes)?.key };
}

/** So many rows at first, and so many more with each press on "more". */
export const PAGE = 20;

/** The sections in the bar at the bottom: the four that matter most to this person. (Their own shortcuts have a bar at the top.) */
export const tabsOf = (sections: MapNode[]) =>
  sections
    .map((node, tone) => ({ node: { ...node, tone: node.tone ?? tone }, i: tone }))
    .filter(({ node }) => node.href && !node.left)
    .sort((a, b) => (b.node.weight ?? 0) - (a.node.weight ?? 0) || a.i - b.i)
    .slice(0, 4)
    .map(({ node }) => node);

/**
 * Which level of the open path the page under a window shows. A window is a page over the one it was opened from, so when it
 * goes, that one is there already.
 */
export const levelUnder = (levels: MapLevel[], window: boolean) => Math.max(0, levels.length - (window ? 2 : 1));
export const pathOf = (levels: MapLevel[], i: number) => levels.slice(0, i + 1).map((l) => l.node.key).join("/");

/**
 * What a window is asked for by: its level's circles go on one line at its top. The sub-tasks and the comments of a task are
 * parts of its window already.
 */
export const inWindow = (nodes: MapNode[]) => (nodes.every((n) => n.checked !== undefined || n.takes || n.key === "comments" || n.key === "new-step") ? [] : nodes.filter((n) => n.key !== "find"));
