import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { activeNavKey, inAccountMenu, navFor } from "@/shared/lib/access";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { useMoons } from "@/shared/ui";
import { PlanetSky } from "@/shared/ui/galaxy/planet-sky";
import type { FrameProps } from "./app-frame";
import { MapButtons } from "./map-buttons";
import { PlanetsTop } from "./planets-top";
import { planetsTree } from "./planets-tree";
import { SiteNotices } from "./site-notices";

/** The pages whose small planets fill the screen when they have any, and the one whose planet is zoomed in above it. */
const FILL_PAGES = new Set(["projects", "my-tasks"]);
const HERO_PAGES = new Set(["ratings"]);

/**
 * The planets design (17 December 2026; a choice beside the dashboard since 22 December): the whole screen is the
 * galaxy, and its named planets are the pages (shared/ui/galaxy/planet-sky.tsx). The page you are on opens beside its
 * planet (under it on a phone), on a veil of the night so it reads easily; the sun opens the whole map.
 */
export function PlanetsFrame({ children, search, actions, profile, switches, badge, map, setMap, invites }: FrameProps) {
  const { tr } = useFmt();
  const user = useUser();
  const live = useSiteLive();
  const path = usePathname();
  // Each part of the site settles in when you move to it; moving inside a part (one chat to another) keeps it.
  const part = path.split("/")[1] ?? "";
  // The page the site opened on is there at once: the fly-in is for moving between planets, and on a fresh load it only
  // held the content back (Lighthouse counts the largest text when it shows). From the first move on, pages fly in.
  const [firstPart, setFirstPart] = useState<string | null>(part);
  if (firstPart !== null && part !== firstPart) setFirstPart(null);
  const landing = firstPart !== null;

  // The same pages as the old menu: a feature the CEO switched off leaves it, and the account menu's own pages and the
  // bugs (opened from inside a project) are not planets.
  const hidden = hiddenNavKeys(live, user).join(",");
  const active = activeNavKey(path);
  // Inside one project (its board, timeline, files…) the work needs the whole width: the planet sits above the page.
  const wideWork = /^\/projects\/[^/]+/.test(path);
  // A page whose small planets are the page itself (the projects, the teams…): the galaxy takes the whole screen.
  const moonsNow = useMoons();
  // Until the page has said it (its data is still loading), its usual layout is taken from the address, so the page
  // does not open lower and then jump up (Lighthouse: layout shift).
  // Inside one project the planets always sit above the page (Yasser, 21 December 2026: "put them on top"), even
  // though its menu key is still "projects".
  const fill = moonsNow ? !!moonsNow.fill : !wideWork && FILL_PAGES.has(active ?? "");
  const hero = moonsNow ? !!moonsNow.hero : HERO_PAGES.has(active ?? "");
  const items = useMemo(() => {
    const off = hidden.split(",");
    const tree = planetsTree(navFor(user.role).filter((n) => !off.includes(n.key) && !inAccountMenu(n, user.role) && !n.insideProjects), tr, BRAND);
    const own = fill ? ("free" as const) : wideWork || hero ? ("top" as const) : null;
    return own ? tree.map((i) => (i.key === active ? { ...i, stage: own } : i)) : tree;
  }, [user.role, hidden, tr, wideWork, active, fill, hero]);
  // The page sits where its planet leaves room: each planet has its own place (galaxy-tree.ts).
  const stage = items.find((i) => i.key === active)?.stage ?? "start";

  return (
    <>
      <PlanetSky items={items} activeKey={active} map={map} onMap={setMap} label={tr("القائمة الرئيسية", "Main menu")} />
      {map && <MapButtons onClose={() => setMap(false)} />}
      <div data-stage={stage} data-hero={hero || undefined} className={cn("galaxy-panel relative z-10 flex min-h-dvh flex-col", map && "pointer-events-none")}>
        {/* The top bar stays on the whole map too (Yasser, 19 December 2026: "put the profile and search here too"); its
            page button then closes the map. Only the page under it steps away. */}
        <PlanetsTop user={user} search={search} actions={actions} profile={profile} switches={switches} badge={badge} onMap={() => setMap(!map)} />
        <div className={cn("contents", map && "hidden")}>
          <SiteNotices user={user} />
        </div>
        <main id="main" className={cn("flex min-h-0 flex-1 flex-col px-3 pt-4 pb-8 sm:px-7", map && "hidden")}>
          <div key={part} className={cn("galaxy-arrive flex min-h-0 flex-1 flex-col", landing && "is-landing")}>
            {invites}
            {children}
          </div>
        </main>
      </div>
    </>
  );
}
