import { usePathname } from "next/navigation";
import { Suspense, useLayoutEffect, useMemo } from "react";
import { activeNavKey, inAccountMenu, navFor } from "@/shared/lib/access";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { LookScene } from "@/shared/scenes";
import type { FrameProps } from "./app-frame";
import { PhoneBar, SideMenu, useSmallMenu } from "./side-menu";
import { SiteNotices } from "./site-notices";
import { TopNav } from "./top-nav";

/**
 * The Nodes dashboard (Yasser, 26 December 2026: "the node will have a separate design we can choose and it's a
 * dashboard"). Every page shares one layout that never moves: the menu's nodes at the side (a bar along the bottom on a
 * phone), the search and the account on top, and the page as a white sheet, tied to its node like a window of the map.
 */
export function DashboardFrame({ children, search, actions, profile, status, switches, badge, invites, home }: FrameProps) {
  const user = useUser();
  const live = useSiteLive();
  const path = usePathname();
  const [small, setSmall] = useSmallMenu();
  // How wide the menu is, for all that stands beside it (app/nodes-dashboard.css).
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.menu = small ? "small" : "wide";
    return () => void delete root.dataset.menu;
  }, [small]);

  // A feature the CEO switched off leaves the menu; the account menu's own pages and the bugs (opened from inside a
  // project) are not in it.
  const hidden = hiddenNavKeys(live, user).join(",");
  const active = activeNavKey(path);
  const pages = useMemo(() => {
    const off = hidden.split(",");
    return navFor(user.role).filter((n) => !off.includes(n.key) && !inAccountMenu(n, user.role) && !n.insideProjects);
  }, [user.role, hidden]);
  // Each part of the site comes in when you move to it; moving inside a part (one chat to another) keeps it.
  const part = path.split("/")[1] ?? "";

  return (
    <>
      <LookScene place="site" />
      <SideMenu items={pages} active={active} home={home} small={small} onSmall={setSmall} />
      <PhoneBar items={pages} active={active} />
      <div data-menu={small ? "small" : "wide"} className="site-panel nb-panel relative flex min-h-dvh flex-col">
        <TopNav user={user} home={home} search={search} actions={actions} profile={profile} status={status} switches={switches} badge={badge} />
        <SiteNotices user={user} />
        <main id="main" className="nb-sheet flex min-h-0 flex-1 flex-col">
          {/* One wait round all of them: the page that is open stays until the next one is here. */}
          <Suspense>
            <div key={part} className="page-in flex min-h-0 flex-1 flex-col">
              {invites}
              {children}
            </div>
          </Suspense>
          {/* What the theme draws over the page while it comes in (app/page-in.css). */}
          <span key={`${part}-over`} aria-hidden="true" className="page-over">
            <i />
          </span>
        </main>
      </div>
    </>
  );
}
