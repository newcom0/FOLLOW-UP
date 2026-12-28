import { usePathname, useSearchParams } from "next/navigation";
import { startTransition, useCallback, useState } from "react";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { MusicButton } from "@/shared/music";
import { LookScene } from "@/shared/scenes";
import { NodesMark } from "@/shared/ui";
import { AccountMenu } from "./account-menu";
import type { FrameProps } from "./app-frame";
import { DesignButton } from "./design-switch";
import { HistoryButtons } from "./history-buttons";
import { SiteNotices } from "./site-notices";
import { ThemesButton } from "./themes-button";

/** The address of the Nodes design's home: only the person and the site's sections. */
export const NODES_HOME = "/?at=home";

/**
 * The Nodes design's frame (Yasser, 23 December 2026: "no pages or dashboard in this design… all nodes here"): one row
 * with the way home, the open path and the round buttons, and under it one map that never goes away. The map itself is a
 * feature (features/nodes-map, passed in by app/), because it holds every other feature; the site's page at this address
 * is handed to it, and only a node whose tool is a whole page shows it, in a window.
 */
export function NodesFrame({ children, search, actions, profile, status, switches, badge, map, setMap, nodesMap, invites }: FrameProps) {
  const { tr } = useFmt();
  const user = useUser();
  const path = usePathname();
  const home = useSearchParams().get("at") === "home";
  const [row, setRow] = useState<HTMLElement | null>(null);
  // First this row, then the map, which writes the open path in it: on a phone together they are one long step.
  const keepRow = useCallback((el: HTMLElement | null) => startTransition(() => setRow(el)), []);

  return (
    <div data-home={home || undefined} className="site-panel nodes-panel relative flex flex-col">
      <LookScene place="map" />
      <header className="nd-top print:hidden">
        {/* A plain link for the keyboard and a new tab; the map takes the press (nodes-map.tsx). */}
        <a href={NODES_HOME} data-nodes-home aria-current={home && path === "/" ? "page" : undefined} className="nd-home" title={tr("البداية", "Home")}>
          <NodesMark size={46} />
          <span className="sr-only">{tr("البداية: كل الأقسام", "Home: all sections")}</span>
        </a>
        <div ref={keepRow} className="nd-row" />
        <div className="nd-controls">
          <HistoryButtons className="hidden md:flex" />
          {search}
          <MusicButton press />
          <ThemesButton />
          <DesignButton />
          {actions}
          <AccountMenu user={user} profile={profile} status={status} switches={switches} badge={badge} />
        </div>
      </header>
      <SiteNotices user={user} />
      {row && nodesMap?.({ page: children, row, map, setMap })}
      {invites && <div className="nd-invites empty:hidden">{invites}</div>}
    </div>
  );
}
