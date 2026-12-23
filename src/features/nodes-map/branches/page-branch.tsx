"use client";

import { useMemo } from "react";
import { useFmt } from "@/shared/lib/i18n";
import type { MapLevel } from "@/shared/ui";
import { useLevels, type BranchProps } from "../map-context";
import { HOME_HREF } from "../place";
import { PageWindow } from "../page-window";

/** A section whose tool is a whole page: its node, and the page in the wide window beside it. */
export function PageBranch({ node }: BranchProps) {
  const { tr } = useFmt();
  const named = useMemo(() => (node.label ? node : { ...node, label: node.key === "notifications" ? tr("الإشعارات", "Notifications") : tr("صفحة", "Page"), href: undefined }), [node, tr]);
  const levels = useMemo<MapLevel[]>(() => [{ node: named, nodes: [], state: "ready" }], [named]);
  useLevels(1, levels);
  return <PageWindow title={named.label} back={HOME_HREF} />;
}
