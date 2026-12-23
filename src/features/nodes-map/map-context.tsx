"use client";

import { createContext, useContext, useId, useLayoutEffect } from "react";
import type { MapLevel } from "@/shared/ui";
import type { Here } from "./place";

export interface MapState {
  /** What the address says is open (at once on a press, before the browser is there). */
  here: Here;
  /** Opens an address on the map. */
  go: (href: string) => void;
  /** The site's page at this address, for a node whose tool is a whole page; null while the browser is on its way there. */
  page: React.ReactNode;
  put: (owner: string, depth: number, levels: MapLevel[] | null) => void;
}

export const MapStateContext = createContext<MapState | null>(null);

export function useMap(): MapState {
  const map = useContext(MapStateContext);
  if (!map) throw new Error("useMap() is for the parts of the map only.");
  return map;
}

/**
 * Puts open nodes on the map: `levels[0]` at `depth` (1: a section of the site, 2: a node of it…), the next ones after
 * it, each a node of the one before. Give a memoized list: a new list redraws the map.
 */
export function useLevels(depth: number, levels: MapLevel[]) {
  const { put } = useMap();
  const owner = useId();
  // Before the browser paints, so the old and the new never show together.
  useLayoutEffect(() => put(owner, depth, levels), [put, owner, depth, levels]);
  useLayoutEffect(() => () => put(owner, 0, null), [put, owner]);
}

/** What every branch of the map gets: its own node, already on the map at depth 1. */
export interface BranchProps {
  node: import("@/shared/ui").MapNode;
}
