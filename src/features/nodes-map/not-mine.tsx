"use client";

import { useMemo } from "react";
import type { MapLevel, MapNode } from "@/shared/ui";
import { useLevels, type BranchProps } from "./map-context";

/** A section opened from its address by someone it is not for: its node says whose it is (`children`), and leads to theirs. */
export function NotMine({ node, to, children }: BranchProps & { to?: MapNode; children: string }) {
  const levels = useMemo<MapLevel[]>(() => [{ node, nodes: to ? [{ ...to, keep: true }] : [], state: "ready", empty: children }], [node, to, children]);
  useLevels(1, levels);
  return null;
}
