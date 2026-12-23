import { usePathname, useRouter } from "next/navigation";
import { lazy, Suspense, useCallback, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useDesign, useDesignOnPage } from "@/shared/lib/design";
import { useFmt } from "@/shared/lib/i18n";
import { takeMapFirst } from "@/shared/lib/map-first";
import { useUser } from "@/shared/lib/session";
import { featureOn, useSiteLive } from "@/shared/lib/site";
import type { ProfileSlot } from "./account-menu";
import { DashboardFrame } from "./dashboard-frame";
import { DesignChoice } from "./design-choice";
import { WelcomeSplash } from "./welcome-splash";

export interface FrameProps {
  children: React.ReactNode;
  search?: React.ReactNode;
  actions?: React.ReactNode;
  profile?: ProfileSlot;
  switches?: React.ReactNode;
  /** A small button on the avatar's corner (the special membership badge, TSK-1142). */
  badge?: React.ReactNode;
  /** The galaxy map is open (Nodes: it opens on its home). */
  map: boolean;
  setMap: (open: boolean) => void;
  /** The invitations over the page (alerts, installing the app). */
  invites?: React.ReactNode;
  /** The Nodes design's map of the whole site (features/nodes-map). */
  nodesMap?: (o: NodesMapProps) => React.ReactNode;
}

export interface NodesMapProps {
  /** The site's page at this address. */
  page: React.ReactNode;
  /** Where the open path is written, in the top row. */
  row: HTMLElement | null;
  /** Open on its home now (right after signing in, or after changing to this design). */
  map: boolean;
  setMap: (open: boolean) => void;
}

// Each downloaded only by people who chose it.
const PlanetsFrame = lazy(() => import("./planets-frame").then((m) => ({ default: m.PlanetsFrame })));
const NodesFrame = lazy(() => import("./nodes-frame").then((m) => ({ default: m.NodesFrame })));

/** This tab was on the Nodes map: its history has addresses whose page was never asked for. */
const MAPPED = "p3.mapped";

/**
 * The frame around every signed-in page, in the design the person chose (shared/lib/design.tsx): the dashboard, the
 * planets or Nodes. Here is what they have in common: the galaxy map that opens after signing in, the welcome splash (unless the CEO
 * switched it off), a "skip to content" link for keyboards, and the one-time question which design to use.
 * `search` and `actions` (the notifications bell) are for the top, `profile` is the account menu's profile window and
 * `switches` more switches for it. `app/` passes them in, so this shared frame never imports a feature.
 */
export function AppFrame(props: Omit<FrameProps, "map" | "setMap">) {
  const { tr } = useFmt();
  const user = useUser();
  const live = useSiteLive();
  const path = usePathname();
  const design = useDesign();
  useDesignOnPage(design);
  // Right after signing in, the galaxy map is open (shared/lib/map-first.ts).
  const [map, setMapState] = useState(takeMapFirst);
  const setMap = useCallback((open: boolean) => setMapState(open), []);
  // Going to another page always closes the map, however the person went (search, a notification, Back).
  const [at, setAt] = useState(path);
  if (at !== path) {
    setAt(path);
    setMapState(false);
  }
  // So does changing to the dashboard: the map looks the same as the planets', so with it open nothing seemed to happen.
  // Changing to Nodes opens on its home: it is what the design is.
  const [drawn, setDrawn] = useState(design);
  if (drawn !== design) {
    setDrawn(design);
    if (design !== "planets") setMapState(design === "nodes");
  }
  // The Nodes map changes the address without asking for that address's page (it draws all of it itself). So on leaving
  // Nodes, and on going Back later to an address of that time, the page is asked for; until it is here the frame is empty.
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
  // Nodes says hello in its big circle instead of the splash.
  const splash = featureOn(live, "welcome", user.role) && design !== "nodes";
  const [splashGone, setSplashGone] = useState(false);
  const onSplashGone = useCallback(() => setSplashGone(true), []);
  const Frame = design === "planets" ? PlanetsFrame : design === "nodes" ? NodesFrame : DashboardFrame;

  return (
    <div className="flex min-h-dvh flex-col print:p-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2">
        {tr("تخطَّ إلى المحتوى", "Skip to content")}
      </a>
      {splash && <WelcomeSplash onGone={onSplashGone} />}
      <Suspense>
        <Frame {...props} map={map} setMap={setMap}>
          {turning ? null : props.children}
        </Frame>
      </Suspense>
      <DesignChoice ready={!splash || splashGone} />
    </div>
  );
}
