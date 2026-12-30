"use client";

import { useMemo } from "react";
import { useTiles } from "@/features/shortcuts";
import { useFmt } from "@/shared/lib/i18n";
import type { MapLevel } from "@/shared/ui";
import { useLevels, type BranchProps } from "../map-context";
import { SHORTCUTS_HREF, shortcutNodes } from "../my-shortcuts";

/** The person's own shortcuts, all of them, each a circle that opens its place. */
export function ShortcutsBranch({ node }: BranchProps) {
  const f = useFmt();
  const tiles = useTiles();
  const levels = useMemo<MapLevel[]>(() => [{ node: { ...node, href: SHORTCUTS_HREF }, nodes: shortcutNodes(tiles, f), state: "ready", empty: f.tr("لا اختصارات بعد. أضف ما تفتحه كل يوم.", "No shortcuts yet. Add what you open every day.") }], [node, tiles, f]);
  useLevels(1, levels);
  return null;
}
