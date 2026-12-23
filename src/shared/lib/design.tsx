// The three designs of the signed-in site (Yasser, 22 December 2026: "I want a button to use the old one (planets) or this
// new (dashboard)"). "dashboard": the side menu and clear pages. "planets": every page beside its own planet, what is
// inside it round it as small planets. "nodes" (23 December 2026: "I want it separate, like we have planets and
// dashboard… very dynamic circles in a whitish space, all circles", then dribbble.com/shots/2234864: "make it like this
// and rename it to Nodes"): black circles that shoot out of a big one on a light page (shared/shell/nodes-frame.tsx,
// app/nodes.css). The pages, rules and data are the same; only the frame and the way about a dozen
// pages show their lists differ (each feature's planets/ folder), and the styles in app/planets.css.
// Saved in this browser for each person, so two people on one computer each keep their own. A person who has not chosen
// yet is asked once after signing in (shared/shell/design-choice.tsx) and sees the dashboard until then.
import { type ComponentType, lazy, Suspense, useLayoutEffect, useSyncExternalStore } from "react";
import { DESIGN_KEY } from "./boot";
import { useSession } from "./session";
import { wearNight } from "./theme";

export type Design = "dashboard" | "planets" | "nodes";
export const DESIGN_KEYS: readonly Design[] = ["nodes", "planets", "dashboard"];
/** The one we suggest: first in the list, with a mark (Yasser, 23 December 2026). */
export const RECOMMENDED: Design = "nodes";

const listeners = new Set<() => void>();
/** What was chosen while the browser refuses to store anything: kept until the page is closed. */
const unsaved = new Map<number, Design>();

/** The design this person chose; null when they have not been asked yet. */
export function chosenDesign(userId: number): Design | null {
  try {
    const v = localStorage.getItem(DESIGN_KEY + userId);
    if (DESIGN_KEYS.includes(v as Design)) return v as Design;
  } catch {
    // Storage turned off.
  }
  return unsaved.get(userId) ?? null;
}

export function setDesign(userId: number, design: Design) {
  unsaved.set(userId, design);
  try {
    localStorage.setItem(DESIGN_KEY + userId, design);
  } catch {
    // Storage turned off: it holds until the page is closed.
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  // Changed in another tab: this one follows.
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(DESIGN_KEY)) l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** The signed-in person's choice; null: not asked yet (or nobody is signed in). */
export function useChosenDesign(): Design | null {
  const id = useSession()?.user.id;
  return useSyncExternalStore(
    subscribe,
    () => (id === undefined ? null : chosenDesign(id)),
    () => null,
  );
}

/** The design to draw: the person's choice, else the dashboard. */
export function useDesign(): Design {
  return useChosenDesign() ?? "dashboard";
}

/** Keeps <html data-design> on the design being drawn (the start-up script sets it first, shared/lib/boot.ts). */
export function useDesignOnPage(design: Design) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (design === "dashboard") root.removeAttribute("data-design");
    else root.setAttribute("data-design", design);
    // Nodes is a light page with colours of its own; the other two are the night and the person's theme.
    wearNight(design !== "nodes");
    return () => {
      root.removeAttribute("data-design");
      wearNight(true);
    };
  }, [design]);
}

/**
 * A page with a version for each design. The planets one is downloaded only by people who use it. Nodes
 * draws the dashboard's version, or (`nodes: "planets"`) the planets' one for a page whose things are nodes: the
 * Nodes frame draws them.
 */
export function byDesign<P extends object>(
  Dashboard: ComponentType<P>,
  planets: () => Promise<ComponentType<NoInfer<P>>>,
  { nodes = "dashboard" }: { nodes?: "dashboard" | "planets" } = {},
): ComponentType<P> {
  const Planets = lazy(async () => ({ default: (await planets()) as ComponentType<object> })) as unknown as ComponentType<P>;
  return function PageByDesign(props: P) {
    const design = useDesign();
    return design === "planets" || (design === "nodes" && nodes === "planets") ? (
      <Suspense>
        <Planets {...props} />
      </Suspense>
    ) : (
      <Dashboard {...props} />
    );
  };
}
