import { usePathname } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { activeNavKey, navFor } from "@/shared/lib/access";
import { BRAND } from "@/shared/lib/brand";
import { useFmt } from "@/shared/lib/i18n";
import { useUser } from "@/shared/lib/session";
import { featureOn, hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { cn } from "@/shared/lib/utils";
import { GalaxySky, useGalaxyFlat, useMoons } from "@/shared/ui";
import type { ProfileSlot } from "./account-menu";
import { galaxyTree } from "./galaxy-tree";
import { SiteNotices } from "./site-notices";
import { TopNav } from "./top-nav";
import { takeMapFirst } from "@/shared/lib/map-first";
import { WelcomeSplash } from "./welcome-splash";

/**
 * The frame around every signed-in page (the galaxy design, 17 December 2026): the whole screen is the galaxy, and its
 * named planets are the pages (shared/ui/galaxy). The page you are on opens beside its planet (under it on a phone),
 * on a veil of the night so it reads easily; the sun opens the whole map. Also the welcome splash (unless the CEO
 * switched it off), a "skip to content" link for keyboards, the top controls and the CEO's banner and notices.
 * `actions` are extra buttons for the top (the notifications bell), `profile` the account menu's profile window and
 * `switches` more switches for it. `app/` passes them in, so this shared frame never imports a feature.
 */
/** The pages whose small planets fill the screen when they have any, and the one whose planet is zoomed in above it. */
const FILL_PAGES = new Set(["projects", "my-tasks"]);
const HERO_PAGES = new Set(["ratings"]);

export function AppFrame({
  children,
  actions,
  profile,
  switches,
  badge,
}: {
  children: React.ReactNode;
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
  const openMap = useCallback((open: boolean) => setMap(open), []);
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
    const tree = galaxyTree(navFor(user.role).filter((n) => !off.includes(n.key) && !n.inAccountMenu && !n.insideProjects), tr, BRAND);
    const own = fill ? ("free" as const) : wideWork || hero ? ("top" as const) : null;
    return own ? tree.map((i) => (i.key === active ? { ...i, stage: own } : i)) : tree;
  }, [user.role, hidden, tr, wideWork, active, fill, hero]);
  // The page sits where its planet leaves room: each planet has its own place (galaxy-tree.ts).
  const stage = items.find((i) => i.key === active)?.stage ?? "start";

  return (
    <div className="flex min-h-dvh flex-col print:p-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">
        {tr("تخطَّ إلى المحتوى", "Skip to content")}
      </a>
      {featureOn(live, "welcome", user.role) && <WelcomeSplash />}
      <GalaxySky items={items} activeKey={active} map={map} onMap={openMap} label={tr("القائمة الرئيسية", "Main menu")} />
      {map && (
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
      )}
      <div data-stage={stage} data-hero={hero || undefined} className={cn("galaxy-panel relative z-10 flex min-h-dvh flex-col", map && "pointer-events-none")}>
        {/* The top bar stays on the whole map too (Yasser, 19 December 2026: "put the profile and search here too"); its
            page button then closes the map. Only the page under it steps away. */}
        <TopNav user={user} actions={actions} profile={profile} switches={switches} badge={badge} onMap={() => setMap((m) => !m)} />
        <div className={cn("contents", map && "hidden")}>
          <SiteNotices role={user.role} />
        </div>
        <main id="main" className={cn("flex min-h-0 flex-1 flex-col px-3 pt-4 pb-8 sm:px-7", map && "hidden")}>
          <div key={part} className={cn("galaxy-arrive flex min-h-0 flex-1 flex-col", landing && "is-landing")}>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
