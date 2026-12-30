// The dashboard on the phone: the top row, the page as a sheet, and the bar with the four pages this job opens most.
// The website's page slides inside its frame; here each page is a screen of its own (./screens.tsx).
import { usePathname } from "next/navigation";
import { useMemo, useRef, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { Marked, Sticks } from "@/html";
import { activeNavKey, inAccountMenu, menuOf, NAV } from "@/shared/lib/access";
import { useBoard } from "@/shared/lib/look";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { LookScene } from "@/shared/scenes";
import type { Place } from "@/shared/phone/address";
import { useKeyboard } from "@/shared/phone/keyboard";
import { GROUND, topLayer } from "@/shared/phone/layers";
import type { FrameProps } from "./app-frame";
import { Screens } from "./screens";
import { PhoneBar } from "./side-menu";
import { SiteNotices } from "./site-notices";
import { TopNav } from "./top-nav";

/** These scroll by themselves: the page only gives them its room. */
const OWN_SCROLL = /^\/chat(\/|$)/;
/** A chat needs the whole screen: its message box is where the bar would be. ("s-3" is a server: a list.) */
const OPEN_CHAT = /^\/chat\/(?!s-)[^/]+$/;
const LIST = { "data-chat": "list" }, OPEN = { "data-chat": "open" };

const DASHBOARD = NAV.find((n) => n.key === "dashboard")!;

/** One page, which scrolls as a whole; its headings and its "Save" may stay in sight. */
function Page({ children }: { children: ReactNode }) {
  const view = useRef<ScrollViewInstance>(null);
  return (
    <ScrollView ref={view} style={styles.fill} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
      <Sticks of={() => view.current}>{children}</Sticks>
    </ScrollView>
  );
}

export function DashboardFrame({ search, actions, panel, profile, status, switches, badge, invites, home, children }: FrameProps) {
  const user = useUser(), live = useSiteLive(), path = usePathname();
  const hidden = hiddenNavKeys(live, user).join(",");
  const active = activeNavKey(path);
  const board = useBoard();
  const keys = useKeyboard(() => topLayer() === GROUND);
  const pages = useMemo(() => {
    const off = hidden.split(",");
    const menu = menuOf(user).filter((n) => !off.includes(n.key) && !inAccountMenu(n, user.role) && !n.insideProjects);
    // In a theme that is only a dashboard the day's page is everybody's, also of those whose job has none.
    return board && !off.includes(DASHBOARD.key) && !menu.includes(DASHBOARD) ? [DASHBOARD, ...menu] : menu;
  }, [user, hidden, board]);
  const draw = (place: Place) =>
    OWN_SCROLL.test(place.path) ? (
      <Marked attrs={OPEN_CHAT.test(place.path) ? OPEN : LIST}>
        <main className="nb-sheet flex min-h-0 flex-1 flex-col">{children}</main>
      </Marked>
    ) : (
      <Page>
        <main className="nb-sheet flex min-h-0 flex-1 flex-col">
          {place.path === home && invites}
          {children}
        </main>
      </Page>
    );
  // An open chat has the whole screen: its own head says what it is and goes back.
  const chat = OPEN_CHAT.test(path);
  return (
    <div className="site-panel nb-panel relative flex flex-1 flex-col">
      <LookScene place="site" />
      {!chat && (
        <>
          <TopNav user={user} home={home} search={search} actions={actions} profile={profile} status={status} switches={switches} badge={badge} />
          {panel}
          <SiteNotices user={user} />
        </>
      )}
      {/* The page ends where the keyboard begins, so what is being written is in sight. */}
      <View style={[styles.fill, keys > 0 && { paddingBottom: keys }]}>
        <Screens draw={draw} />
      </View>
      {!keys && !chat && <PhoneBar items={pages} active={active} />}
    </div>
  );
}
const styles = StyleSheet.create({ fill: { flex: 1 }, page: { flexGrow: 1 } });
