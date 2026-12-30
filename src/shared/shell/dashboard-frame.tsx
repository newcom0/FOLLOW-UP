import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";
import { activeNavKey } from "@/shared/lib/access";
import { useUser } from "@/shared/lib/session";
import { LookScene } from "@/shared/scenes";
import type { FrameProps } from "./app-frame";
import { PageSheet, useMenuPages } from "./frame-parts";
import { PhoneBar, SideMenu, useSmallMenu } from "./side-menu";
import { SiteNotices } from "./site-notices";
import { TopNav } from "./top-nav";

/**
 * The Nodes dashboard (Yasser, 26 December 2026: "the node will have a separate design we can choose and it's a
 * dashboard"). Every page shares one layout that never moves: the menu's nodes at the side (a bar along the bottom on a
 * phone), the search and the account on top, and the page as a white sheet, tied to its node like a window of the map.
 */
export function DashboardFrame({ children, search, actions, panel, profile, status, switches, badge, invites, home }: FrameProps) {
  const user = useUser();
  const active = activeNavKey(usePathname());
  const { pages } = useMenuPages();
  const [small, setSmall] = useSmallMenu();
  // How wide the menu is, for all that stands beside it (app/nodes-dashboard.css).
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.menu = small ? "small" : "wide";
    return () => void delete root.dataset.menu;
  }, [small]);

  return (
    <>
      <LookScene place="site" />
      <SideMenu items={pages} active={active} home={home} small={small} onSmall={setSmall} />
      <PhoneBar items={pages} active={active} />
      <div data-menu={small ? "small" : "wide"} className="site-panel nb-panel relative flex min-h-dvh flex-col">
        <TopNav user={user} home={home} search={search} actions={actions} profile={profile} status={status} switches={switches} badge={badge} />
        {panel}
        <SiteNotices user={user} />
        <PageSheet invites={invites}>{children}</PageSheet>
      </div>
    </>
  );
}
