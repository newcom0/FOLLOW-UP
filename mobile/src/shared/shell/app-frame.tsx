// The frame round every signed-in page, in the design the person chose, as on the website (app-frame.tsx there). What is
// not here is what only a browser needs: downloading the page of an address, the link for the keyboard.
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { NAV, navFor } from "@/shared/lib/access";
import { type Design, useDesign, useDesignOnPage } from "@/shared/lib/design";
import { type LazyPart, lazyPart } from "@/shared/lib/lazy-part";
import { cameAlone, useBoard } from "@/shared/lib/look";
import { onMapPart } from "@/shared/lib/main-page";
import { takeMapFirst } from "@/shared/lib/map-first";
import { useUser } from "@/shared/lib/session";
import { featureOn, hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { bring, push, restart } from "@/shared/phone/address";
import { closeLooks } from "@/shared/shell/themes-button";
import type { FrameProps, NodesMapProps } from "@web/shared/shell/app-frame";
import { DesignChoice } from "./design-choice";
import { WelcomeSplash } from "./welcome-splash";

export type { FrameProps, NodesMapProps };

const FRAMES: Record<Design, LazyPart<FrameProps>> = {
  dashboard: lazyPart(() => import("./dashboard-frame").then((m) => m.DashboardFrame)),
  nodes: lazyPart(() => import("./nodes-frame").then((m) => m.NodesFrame)),
};
export const warmFrame = (design: Design) => FRAMES[design].warm();

/** The first page of the person who is signed in, for the bar at the bottom. */
let first = "/";
export const homeNow = () => first;

export function AppFrame(props: Omit<FrameProps, "map" | "setMap" | "home">) {
  const user = useUser(), live = useSiteLive(), path = usePathname(), design = useDesign();
  useDesignOnPage(design);
  useEffect(() => closeLooks, []);
  const board = useBoard();
  // The dashboard page, for those who have one; else the projects. A theme that is only a dashboard has one for everybody.
  const home = hiddenNavKeys(live, user).includes("dashboard") ? "/" : ((board ? NAV : navFor(user.role)).find((n) => n.key === "dashboard")?.href ?? "/");
  useLayoutEffect(() => void (first = home), [home]);
  // Right after signing in, and after changing to the map, the main page opens.
  const [map, setMapState] = useState(takeMapFirst);
  const setMap = useCallback((open: boolean) => setMapState(open), []);
  // The same for a theme that is only a dashboard, and on leaving its page when it is not one of this person's in the others.
  const frame = board ? "board" : design;
  const [drawn, setDrawn] = useState(frame);
  const [splashGone, setSplashGone] = useState(false);
  if (drawn !== frame) {
    setDrawn(frame);
    // A theme that came by itself takes nobody away from the page they are on: only a main page becomes the other's main
    // page. Nor does it say hello again: nobody came in.
    const alone = cameAlone(), main = drawn === "nodes" ? map || onMapPart() : path === "/dashboard" && (frame === "nodes" || home !== path);
    if (alone) setSplashGone(true);
    setMapState(alone ? main : frame !== "dashboard" || (path === "/dashboard" && home !== path));
  }
  const arriving = map && design === "dashboard";
  if (arriving && path === home) setMapState(false);
  useLayoutEffect(() => {
    // A page that was asked for before signing in stays one step back.
    if (arriving && path !== home) bring(path === "/" ? restart : push, home);
  }, [arriving, path, home]);
  // The map says hello in its big circle instead of the welcome.
  const splash = featureOn(live, "welcome", user.role) && design !== "nodes";
  const onSplashGone = useCallback(() => setSplashGone(true), []);
  const Frame = FRAMES[design];
  return (
    <div className="flex flex-1 flex-col">
      <Frame {...props} home={home} map={map} setMap={setMap}>
        {arriving && path !== home ? null : props.children}
      </Frame>
      {splash && !splashGone && <WelcomeSplash onGone={onSplashGone} />}
      <DesignChoice home={home} ready={!splash || splashGone} />
    </div>
  );
}
