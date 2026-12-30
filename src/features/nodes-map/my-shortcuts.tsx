// The third main circle of the map: the person's own shortcuts (Yasser, 30 December 2026: "when activating it, it should
// create a new main node, and what I put there it shows"). Plain functions (tests/unit/nodes-map-shortcuts.test.ts).
import { SlidersHorizontal } from "lucide-react";
import { TileIcon, tileName, type Tile } from "@/features/shortcuts";
import type { Fmt } from "@/shared/lib/format";
import { openTiles } from "@/shared/lib/own-shortcuts";
import type { MapNode } from "@/shared/ui";
import { SHORTCUTS } from "./place";

export const SHORTCUTS_HREF = `/?at=${SHORTCUTS}`;
/** So many stand round the circle at home; the others are one press further, behind "+3". */
export const AT_HOME = 7;

const tileNode = (t: Tile, f: Fmt): MapNode => ({
  // A circle's place on the map is written with "/" between the keys.
  key: t.href.replaceAll("/", "·"),
  label: tileName(t, f.lang),
  href: t.href,
  weight: 0.6,
  face: <TileIcon tile={t} />,
});

/** The person's shortcuts as circles, and the one that changes them. `most`: no more than these. */
export function shortcutNodes(tiles: Tile[], f: Fmt, most = Infinity): MapNode[] {
  const cut = tiles.length > most ? most - 1 : tiles.length, rest = tiles.length - cut;
  return [
    ...tiles.slice(0, cut).map((t) => tileNode(t, f)),
    ...(rest ? [{ key: "rest", label: f.tr("البقية", "The rest"), href: SHORTCUTS_HREF, weight: 0.4, look: "done" as const, face: `+${rest}` }] : []),
    { key: "edit", label: tiles.length ? f.tr("أضف أو عدّل", "Add or change") : f.tr("أضف أول اختصار", "Add the first one"), press: openTiles, weight: 0.3, look: "add", face: tiles.length ? <SlidersHorizontal /> : undefined, keep: true },
  ];
}
