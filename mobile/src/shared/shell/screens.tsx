// The pages of the dashboard design as the phone's own screens: a page opened from another slides over it, and a pull
// from the edge (or Back) slides it away with the page under it already there, as it was left. The bar at the bottom goes
// to another part of the app, without a slide. Each screen has its own place (shared/phone/address.ts), so the page in it
// reads its own address whatever is open above it.
import { useMemo, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import { Screen, ScreenStack } from "react-native-screens";
import { Safe } from "./safe";
import { useBody, colorOf } from "@/html";
import { back, PlaceContext, useTrail, type Place } from "@/shared/phone/address";
import { useCalm } from "@/shared/phone/calm";

/** A tab or a filter changes the address, but it is the same page: steps with one path are one screen. */
function pagesOf(trail: Place[]) {
  const out: { id: number; place: Place; how: Place["how"] }[] = [];
  for (const p of trail) {
    const last = out[out.length - 1];
    if (last && last.place.path === p.path && p.how !== "root") last.place = p;
    else out.push({ id: p.id, place: p, how: p.how });
  }
  return out;
}
/** So many pages under the open one stay as they were; those further down are drawn again when one comes back to them. */
const KEPT = 4;

/** `clear`: the pages are glass over the theme's own light, so they have no paper; one that slid would lie over the other's words. */
export function Screens({ draw, clear }: { draw: (place: Place) => ReactNode; clear?: boolean }) {
  const trail = useTrail();
  const pages = useMemo(() => pagesOf(trail).slice(-KEPT), [trail]);
  const calm = useCalm(), body = useBody(calm), paper = (!clear && colorOf(body, "var(--bg)")) || "transparent";
  return (
    <ScreenStack style={styles.fill}>
      {pages.map((p, i) => (
        <Screen
          key={p.id}
          style={[StyleSheet.absoluteFill, { backgroundColor: paper }]}
          activityState={2}
          // The one right under is seen while the open one is pulled away; those further down rest.
          freezeOnBlur
          shouldFreeze={i < pages.length - 2}
          stackAnimation={calm ? "none" : clear || p.how === "root" || i === 0 ? "fade" : body.dir === "rtl" ? "slide_from_left" : "slide_from_right"}
          transitionDuration={260}
          gestureEnabled={i > 0}
          onDismissed={() => back()}
        >
          <PlaceContext value={p.place}>
            <Safe>{draw(p.place)}</Safe>
          </PlaceContext>
        </Screen>
      ))}
    </ScreenStack>
  );
}
const styles = StyleSheet.create({ fill: { flex: 1 } });
