import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { activeNavKey, inAccountMenu, navFor } from "@/shared/lib/access";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { takeMapFirst } from "@/shared/lib/map-first";
import { useUser } from "@/shared/lib/session";
import { featureOn, hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { GalaxySky, useGalaxyFlat } from "@/shared/ui";
import type { ProfileSlot } from "./account-menu";
import { galaxyTree } from "./galaxy-tree";
import { PhoneBar, SideMenu, useSmallMenu } from "./side-menu";
import { SiteNotices } from "./site-notices";
import { TopNav } from "./top-nav";
import { WelcomeSplash } from "./welcome-splash";

/**
 * The frame around every signed-in page. Two places (Yasser, 22 December 2026: "when I enter a page it doesn't feel
 * right… not practical… make them not confusing"): the galaxy map, where every page is a planet (right after signing
 * in, and from the menu's sun), and the pages, which all share one layout that never moves: the menu on the start side
 * (a bar along the bottom on a phone), the search and the account on top, and the page in the rest.
 * Also the welcome splash (unless the CEO switched it off), a "skip to content" link for keyboards, and the CEO's
 * banner and notices. `search` and `actions` (the notifications bell) are for the top, `profile` is the account menu's
 * profile window and `switches` more switches for it. `app/` passes them in, so this shared frame never imports a feature.
 */
export function AppFrame({
  children,
  search,
  actions,
  profile,
  switches,
  badge,
}: {
  children: React.ReactNode;
  search?: React.ReactNode;
  actions?: React.ReactNode;
  profile?: ProfileSlot;
  switches?: React.ReactNode;
  /** A small button on the avatar's corner (the special membership badge, TSK-1142). */
  badge?: React.ReactNode;
}) {
  const { tr } = useFmt();
  const user = useUser();
  const live = useSiteLive();
  const path = usePathname();
  // Right after signing in, the galaxy map is open (shared/lib/map-first.ts).
  const [map, setMap] = useState(takeMapFirst);
  const [flat, setFlat] = useGalaxyFlat();
  const [small, setSmall] = useSmallMenu();
  const openMap = useCallback((open: boolean) => setMap(open), []);
  // Going to another page always closes the map, however the person went (search, a notification, Back).
  const [at, setAt] = useState(path);
  if (at !== path) {
    setAt(path);
    setMap(false);
  }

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
    <div className="flex min-h-dvh flex-col print:p-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">
        {tr("تخطَّ إلى المحتوى", "Skip to content")}
      </a>
      {featureOn(live, "welcome", user.role) && <WelcomeSplash />}
      <div aria-hidden="true" className="page-night print:hidden" />
      <GalaxySky items={items} activeKey={active} map={map} onMap={openMap} label={tr("القائمة الرئيسية", "Main menu")} />
      {map ? (
        <div className="fixed bottom-6 start-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rtl:translate-x-1/2">
          {/* 3D planets or 2D circles with icons (Yasser, 19 December 2026); the choice stays on this device. */}
          <div role="group" aria-label={tr("شكل الخريطة", "Map style")} className="galaxy-dim">
            {([false, true] as const).map((on) => (
              <button key={String(on)} type="button" aria-pressed={flat === on} onClick={() => setFlat(on)} title={on ? tr("دوائر بأيقونات", "Circles with icons") : tr("كواكب مجسّمة", "Planets in 3D")}>
                {on ? "2D" : "3D"}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setMap(false)} className="galaxy-back">
            {tr("العودة إلى الصفحة", "Back to the page")}
          </button>
        </div>
      ) : (
        <>
          <SideMenu items={pages} active={active} onMap={() => setMap(true)} small={small} onSmall={setSmall} />
          <PhoneBar items={pages} active={active} onMap={() => setMap(true)} />
        </>
      )}
      <div data-menu={map ? "none" : small ? "small" : "wide"} className={cn("galaxy-panel relative z-10 flex min-h-dvh flex-col", map && "pointer-events-none")}>
        {/* The top bar stays on the map too (Yasser, 19 December 2026: "put the profile and search here too"). */}
        <TopNav user={user} search={search} actions={actions} profile={profile} switches={switches} badge={badge} map={map} onMap={() => setMap((m) => !m)} />
        <div className={cn("contents", map && "hidden")}>
          <SiteNotices user={user} />
        </div>
        <main id="main" className={cn("flex min-h-0 flex-1 flex-col px-4 pt-3 pb-10 sm:px-7", map && "hidden")}>
          <div key={part} className="page-in flex min-h-0 flex-1 flex-col">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
