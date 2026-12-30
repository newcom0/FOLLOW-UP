// The frame of the Nodes design: one row with the way home, the open path and the round buttons, and under it the one map
// that never goes away (nodes-frame.tsx on the website).
import { List } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { View } from "react-native";
import { RoomBox, useRoomBox } from "@/html";
import { useFmt } from "@/shared/lib/i18n";
import { MAP_HOME } from "@/shared/lib/main-page";
import { useUser } from "@/shared/lib/session";
import { LookScene } from "@/shared/scenes";
import { NodesMark } from "@/shared/ui";
import { useBarCovered } from "@/shared/ui/nodes/map-window";
import { tellOverMap } from "@/shared/ui/nodes/over-map";
import { type PhoneBits, PhoneBitsContext } from "@/shared/ui/nodes/phone/open-level";
import { setWay, useWay } from "@/shared/ui/nodes/phone/way";
import { AccountMenu } from "./account-menu";
import type { FrameProps } from "./app-frame";
import { SiteNotices } from "./site-notices";
import { ThemesButton } from "./themes-button";

export function NodesFrame({ children, search, actions, panel, profile, status, switches, badge, map, setMap, nodesMap, invites }: FrameProps) {
  const { tr } = useFmt();
  const user = useUser();
  const path = usePathname();
  const home = useSearchParams().get("at") === "home";
  const { el: row, box } = useRoomBox();
  const line = useWay() === "line";
  const account = <AccountMenu user={user} profile={profile} status={status} switches={switches} badge={badge} />;
  // As pages: the head of each page is its own (ui/nodes/phone), and what stands in it comes from here. The design is in
  // the account's menu; so are the themes, whose window belongs to their button (@web/shared/shell/themes-button.tsx).
  const bits: PhoneBits = { controls: <div className="nd-controls">{search}<ThemesButton />{actions}{account}</div>, notices: <>{panel}<SiteNotices user={user} /></>, invites };
  if (line)
    return (
      <PhoneBitsContext value={bits}>
        <div data-home={home || undefined} data-pages="" className="site-panel nodes-panel relative flex flex-1 flex-col">
          <LookScene place="map" />
          <div className="nd-nowhere">
            <RoomBox box={box} className="nd-row" />
          </div>
          {row && nodesMap?.({ page: children, row, map, setMap })}
        </div>
      </PhoneBitsContext>
    );
  return (
    <div data-home={home || undefined} className="site-panel nodes-panel relative flex flex-1 flex-col">
      <LookScene place="map" />
      <TopBar>
        <a href={MAP_HOME} data-nodes-home aria-current={home && path === "/" ? "page" : undefined} aria-label={tr("البداية: كل الأقسام", "Home: all sections")} className="nd-home">
          <NodesMark size={46} />
        </a>
        <RoomBox box={box} className="nd-row" />
        <div className="nd-controls">
          {search}
          <ThemesButton />
          <button type="button" onClick={() => setWay("line")} aria-label={tr("اعرضها كصفحات", "Show it as pages")} className="relative flex size-10 flex-none items-center justify-center rounded-full text-muted">
            <List size={18} aria-hidden="true" />
          </button>
          {actions}
          {account}
        </div>
      </TopBar>
      <OverMap>
        {panel}
        <SiteNotices user={user} />
      </OverMap>
      {row && nodesMap?.({ page: children, row, map, setMap })}
      {invites && <div className="nd-invites">{invites}</div>}
    </div>
  );
}

/** The shortcuts and the notices: over the map, which has the whole screen and would take every press on them. */
function OverMap({ children }: { children: ReactNode }) {
  const covered = useBarCovered();
  useEffect(() => () => tellOverMap(0), []);
  return (
    <View pointerEvents={covered ? "none" : "box-none"} aria-hidden={covered} onLayout={({ nativeEvent: { layout } }) => tellOverMap(layout.height && layout.y + layout.height)} style={{ zIndex: 23, opacity: covered ? 0 : 1 }}>
      {children}
    </View>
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
