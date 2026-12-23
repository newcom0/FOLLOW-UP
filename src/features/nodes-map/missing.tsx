"use client";

import { useMemo } from "react";
import { useLoad } from "@/shared/lib/use-load";
import type { MapLevel } from "@/shared/ui";
import { useLevels } from "./map-context";

/**
 * An address of something that is not in the list: a node that says so (`children`). The list is asked once more first
 * (`check`), as something made a moment ago is not in it yet. Give it `key={id}`.
 */
export function Missing({ depth = 2, id, label, check, children }: { depth?: number; id: string; label: string; check: () => Promise<unknown>; children: string }) {
  const load = useLoad(check, [id]);
  const levels = useMemo<MapLevel[]>(() => [{ node: { key: id, label, weight: 0.5 }, nodes: [], state: load.state.status, retry: load.reload, empty: children }], [id, label, load.state.status, load.reload, children]);
  useLevels(depth, levels);
  return null;
}
