import { usePathname, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useAuto } from "@/shared/lib/auto-look";
import { type Design, RECOMMENDED, useChosenDesign, useDesign, useDesignOnPage } from "@/shared/lib/design";
import { useFmt } from "@/shared/lib/i18n";
import { cameAlone, isBoard, lookNow, useBoard } from "@/shared/lib/look";
import { type LazyPart, lazyPart } from "@/shared/lib/lazy-part";
import { onMapPart, useFirstPage } from "@/shared/lib/main-page";
import { takeMapFirst } from "@/shared/lib/map-first";
import { useUser } from "@/shared/lib/session";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import type { ProfileSlot, StatusSlot } from "./account-menu";
import { DesignChoice } from "./design-choice";
import { StartScreen } from "./start-screen";
import { closeLooks } from "./themes-button";
import { WelcomeSplash } from "./welcome-splash";

export interface FrameProps {
  children: React.ReactNode;
  search?: React.ReactNode;
  actions?: React.ReactNode;
  profile?: ProfileSlot;
  /** The person's own shortcuts, a strip under the top row (features/shortcuts). */
  panel?: React.ReactNode;
  /** My own status, in the account menu. */
  status?: StatusSlot;
  switches?: React.ReactNode;
  /** A small button on the avatar's corner (the special membership badge, TSK-1142). */
  badge?: React.ReactNode;
  /** The map opens on its home now (right after signing in, or after changing to it). */
  map: boolean;
  setMap: (open: boolean) => void;
  /** The dashboard's first page for this person. */
  home: string;
  /** The invitations over the page (alerts, installing the app). */
  invites?: React.ReactNode;
  /** The map of the whole site (features/nodes-map). */
  nodesMap?: (o: NodesMapProps) => React.ReactNode;
}

export interface NodesMapProps {
  /** The site's page at this address. */
  page: React.ReactNode;
  /** Where the open path is written, in the top row. */
  row: HTMLElement;
  /** Open on its home now (right after signing in, or after changing to this design). */
  map: boolean;
  setMap: (open: boolean) => void;
}

// Each downloaded only by people who chose it.
const FRAMES: Record<Design, LazyPart<FrameProps>> = {
  dashboard: lazyPart(() => import("./dashboard-frame").then((m) => m.DashboardFrame)),
  nodes: lazyPart(() => import("./nodes-frame").then((m) => m.NodesFrame)),
};
/** A theme that is only a dashboard has its own (shared/lib/look.ts). */
const BOARD = lazyPart<FrameProps>(() => import("./board-frame").then((m) => m.BoardFrame));
/** Downloads a design's frame before it is drawn. */
export const warmFrame = (design: Design) => (isBoard(lookNow()) ? BOARD : FRAMES[design]).warm();

/** This tab was on the map: its history has addresses whose page was never asked for. */
const MAPPED = "p3.mapped";

/**
 * The frame around every signed-in page, in the design the person chose (shared/lib/design.tsx): the map or the
 * dashboard. Here is what they have in common: opening on the main page after signing in, the welcome (unless the CEO
 * switched it off), a "skip to content" link for keyboards, and the one-time question which design to use.
 * `search` and `actions` (the notifications bell) are for the top, `profile` is the account menu's profile window and
 * `switches` more switches for it. `app/` passes them in, so this shared frame never imports a feature.
 */
export function AppFrame(props: Omit<FrameProps, "map" | "setMap" | "home">) {
  const { tr } = useFmt();
  const user = useUser();
  const live = useSiteLive();
  const path = usePathname();
  const design = useDesign();
  useDesignOnPage(design);
  useEffect(() => closeLooks, []);
  const board = useBoard();
  const home = useFirstPage();
  // Right after signing in, the main page opens (shared/lib/map-first.ts): the map's home, or the dashboard page.
  const [map, setMapState] = useState(takeMapFirst);
  const setMap = useCallback((open: boolean) => setMapState(open), []);
  // Changing to the map opens it on its home: it is what the design is. The same for a theme that is only a dashboard,
  // and on leaving that one from its page, when it is not a page of this person's in the others.
  const frame = board ? "board" : design;
  const [drawn, setDrawn] = useState(frame);
  const [splashGone, setSplashGone] = useState(false);
  if (drawn !== frame) {
    setDrawn(frame);
    // A theme that came by itself (shared/lib/auto-look.ts) takes nobody away from the page they are on: only a main page
    // becomes the other's main page.
    const main = drawn === "nodes" ? map || onMapPart() : path === "/dashboard" && (frame === "nodes" || home !== path);
    // Nor does it say hello again: nobody came in.
    if (cameAlone()) setSplashGone(true);
    setMapState(cameAlone() ? main : frame !== "dashboard" || (path === "/dashboard" && home !== path));
  }
  // The map changes the address without asking for that address's page (it draws all of it itself). So on leaving
  // it, and on going Back later to an address of that time, the page is asked for; until it is here the frame is empty.
  const router = useRouter();
  const [turning, turn] = useTransition();
  const was = useRef(design);
  useLayoutEffect(() => {
    const left = was.current === "nodes" && design !== "nodes";
    was.current = design;
    const ask = () => turn(() => router.replace(location.pathname + location.search, { scroll: false }));
    if (left) {
      sessionStorage.setItem(MAPPED, "1");
      ask();
    }
    if (design === "nodes" || !sessionStorage.getItem(MAPPED)) return;
    window.addEventListener("popstate", ask);
    return () => window.removeEventListener("popstate", ask);
  }, [design, router]);
  // The theme that comes next by itself has another frame: it is here before its time.
  const next = useAuto().next, chosen = useChosenDesign() ?? RECOMMENDED;
  useEffect(() => {
    if (next && isBoard(next) !== board) (isBoard(next) ? BOARD : FRAMES[chosen]).warm();
  }, [next, board, chosen]);
  // The dashboard after signing in: its first page, whatever page the sign-in was for (Yasser, 21 December 2026: "always
  // when sign in make it show the main page"). That page is one step Back.
  const arriving = map && design === "dashboard";
  if (arriving && path === home) setMapState(false);
  const askedFrom = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!arriving || path === home) {
      askedFrom.current = null;
      return;
    }
    // A link was pressed before the first page was here: that is the page to show, and nobody is brought back from it.
    if (askedFrom.current !== null && askedFrom.current !== path) {
      setMapState(false);
      return;
    }
    askedFrom.current = path;
    if (path === "/") router.replace(home);
    else router.push(home);
  }, [arriving, path, home, router]);
  // The map says hello in its big circle instead of the welcome.
  const splash = featureOn(live, "welcome", user.role) && design !== "nodes";
  const onSplashGone = useCallback(() => setSplashGone(true), []);
  const Frame = board ? BOARD : FRAMES[design];

  return (
    <div className="flex min-h-dvh flex-col print:p-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">
        {tr("تخطَّ إلى المحتوى", "Skip to content")}
      </a>
      {splash && !splashGone && <WelcomeSplash onGone={onSplashGone} />}
      <Suspense fallback={<StartScreen />}>
        <Frame {...props} home={home} map={map} setMap={setMap}>
          {turning || (arriving && path !== home) ? null : props.children}
        </Frame>
      </Suspense>
      <DesignChoice home={home} ready={!splash || splashGone} />
    </div>
  );
}
