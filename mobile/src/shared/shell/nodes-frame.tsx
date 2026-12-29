// The frame of the Nodes design: one row with the way home, the open path and the round buttons, and under it the one map
// that never goes away (nodes-frame.tsx on the website).
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { RoomBox, useRoomBox } from "@/html";
import { useFmt } from "@/shared/lib/i18n";
import { useLook } from "@/shared/lib/look";
import { useUser } from "@/shared/lib/session";
import { LookScene } from "@/shared/scenes";
import { NodesMark } from "@/shared/ui";
import { useBarCovered } from "@/shared/ui/nodes/map-window";
import { AccountMenu } from "./account-menu";
import type { FrameProps } from "./app-frame";
import { DesignButton } from "./design-switch";
import { SiteNotices } from "./site-notices";
import { ThemesButton } from "./themes-button";

export const NODES_HOME = "/?at=home";

export function NodesFrame({ children, search, actions, profile, status, switches, badge, map, setMap, nodesMap, invites }: FrameProps) {
  const { tr } = useFmt();
  const user = useUser();
  // The galaxy's map draws space itself, behind the whole screen (galaxy-map.tsx).
  const space = useLook() === "galaxy";
  const path = usePathname();
  const home = useSearchParams().get("at") === "home";
  const { el: row, box } = useRoomBox();
  return (
    <div data-home={home || undefined} className="site-panel nodes-panel relative flex flex-1 flex-col">
      {!space && <LookScene place="map" />}
      <TopBar>
        <a href={NODES_HOME} data-nodes-home aria-current={home && path === "/" ? "page" : undefined} aria-label={tr("البداية: كل الأقسام", "Home: all sections")} className="nd-home">
          <NodesMark size={46} />
        </a>
        <RoomBox box={box} className="nd-row" />
        <div className="nd-controls">
          {search}
          <ThemesButton />
          <DesignButton />
          {actions}
          <AccountMenu user={user} profile={profile} status={status} switches={switches} badge={badge} />
        </div>
      </TopBar>
      <SiteNotices user={user} />
      {row && nodesMap?.({ page: children, row, map, setMap })}
      {invites && <div className="nd-invites">{invites}</div>}
    </div>
  );
}

/** Away while a window of the map is as high as the screen (src/html/phone.css). */
function TopBar({ children }: { children: ReactNode }) {
  const covered = useBarCovered() || undefined;
  return (
    <header className="nd-top" data-covered={covered} aria-hidden={covered}>
      {children}
    </header>
  );
}
