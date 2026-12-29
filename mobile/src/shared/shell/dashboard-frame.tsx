// The dashboard on the phone: the top row, the page as a sheet, and the bar with the four pages this job opens most.
// The website's page slides inside its frame; here each page is a screen of its own (./screens.tsx).
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { Marked } from "@/html";
import { activeNavKey, inAccountMenu, navFor } from "@/shared/lib/access";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { LookScene } from "@/shared/scenes";
import type { Place } from "@/shared/phone/address";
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

export function DashboardFrame({ search, actions, profile, status, switches, badge, invites, home, children }: FrameProps) {
  const user = useUser(), live = useSiteLive(), path = usePathname();
  const hidden = hiddenNavKeys(live, user).join(",");
  const active = activeNavKey(path);
  const pages = useMemo(() => {
    const off = hidden.split(",");
    return navFor(user.role).filter((n) => !off.includes(n.key) && !inAccountMenu(n, user.role) && !n.insideProjects);
  }, [user.role, hidden]);
  const draw = (place: Place) =>
    OWN_SCROLL.test(place.path) ? (
      <Marked attrs={OPEN_CHAT.test(place.path) ? OPEN : LIST}>
        <main className="nb-sheet flex min-h-0 flex-1 flex-col">{children}</main>
      </Marked>
    ) : (
      <ScrollView style={styles.fill} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
        <main className="nb-sheet flex min-h-0 flex-1 flex-col">
          {place.path === home && invites}
          {children}
        </main>
      </ScrollView>
    );
  return (
    <div className="site-panel nb-panel relative flex flex-1 flex-col">
      <LookScene place="site" />
      <TopNav user={user} home={home} search={search} actions={actions} profile={profile} status={status} switches={switches} badge={badge} />
      <SiteNotices user={user} />
      <Screens draw={draw} />
      {!OPEN_CHAT.test(path) && <PhoneBar items={pages} active={active} />}
    </div>
  );
}
const styles = StyleSheet.create({ fill: { flex: 1 }, page: { flexGrow: 1 } });
