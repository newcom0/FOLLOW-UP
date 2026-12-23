import { usePathname } from "next/navigation";
import { useEffect, useMemo } from "react";
import { activeNavKey, inAccountMenu, navFor } from "@/shared/lib/access";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { GalaxySky } from "@/shared/ui";
import type { FrameProps } from "./app-frame";
import { galaxyTree } from "./galaxy-tree";
import { MapButtons } from "./map-buttons";
import { PhoneBar, SideMenu, useSmallMenu } from "./side-menu";
import { SiteNotices } from "./site-notices";
import { TopNav } from "./top-nav";

/**
 * The dashboard design. Two places (Yasser, 22 December 2026: "when I enter a page it doesn't feel right… not
 * practical… make them not confusing"): the galaxy map, where every page is a planet (right after signing in, and from
 * the menu's sun), and the pages, which all share one layout that never moves: the menu on the start side (a bar along
 * the bottom on a phone), the search and the account on top, and the page in the rest.
 */
export function DashboardFrame({ children, search, actions, profile, switches, badge, map, setMap, invites }: FrameProps) {
  const { tr } = useFmt();
  const user = useUser();
  const live = useSiteLive();
  const path = usePathname();
  const [small, setSmall] = useSmallMenu();

  // The same pages as the old menu: a feature the CEO switched off leaves it, and the account menu's own pages and the
  // bugs (opened from inside a project) are not in it.
  const hidden = hiddenNavKeys(live, user).join(",");
  const active = activeNavKey(path);
  const pages = useMemo(() => {
    const off = hidden.split(",");
    return navFor(user.role).filter((n) => !off.includes(n.key) && !inAccountMenu(n, user.role) && !n.insideProjects);
  }, [user.role, hidden]);
  const items = useMemo(() => galaxyTree(pages, tr, BRAND), [pages, tr]);
  // The map covers the screen: the page under it keeps its place but does not scroll.
  useEffect(() => {
    if (map) window.scrollTo({ top: 0 });
  }, [map]);
  // Each part of the site comes in when you move to it; moving inside a part (one chat to another) keeps it.
  const part = path.split("/")[1] ?? "";

  return (
    <>
      <div aria-hidden="true" className="page-night print:hidden" />
      <GalaxySky items={items} activeKey={active} map={map} onMap={setMap} label={tr("القائمة الرئيسية", "Main menu")} />
      {map ? (
        <MapButtons onClose={() => setMap(false)} />
      ) : (
        <>
          <SideMenu items={pages} active={active} onMap={() => setMap(true)} small={small} onSmall={setSmall} />
          <PhoneBar items={pages} active={active} onMap={() => setMap(true)} />
        </>
      )}
      <div data-menu={map ? "none" : small ? "small" : "wide"} className={cn("galaxy-panel relative z-10 flex min-h-dvh flex-col", map && "pointer-events-none")}>
        {/* The top bar stays on the map too (Yasser, 19 December 2026: "put the profile and search here too"). */}
        <TopNav user={user} search={search} actions={actions} profile={profile} switches={switches} badge={badge} map={map} onMap={() => setMap(!map)} />
        <div className={cn("contents", map && "hidden")}>
          <SiteNotices user={user} />
        </div>
        <main id="main" className={cn("flex min-h-0 flex-1 flex-col px-4 pt-3 pb-10 sm:px-7", map && "hidden")}>
          <div key={part} className="page-in flex min-h-0 flex-1 flex-col">
            {invites}
            {children}
          </div>
        </main>
      </div>
    </>
  );
}
