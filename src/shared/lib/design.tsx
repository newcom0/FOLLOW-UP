// The two designs of the signed-in site (Yasser, 22 December 2026: "I want a button to use the old one (planets) or this
// new (dashboard)"). "dashboard": the side menu and clear pages. "planets": every page beside its own planet, what is
// inside it round it as small planets. The pages, rules and data are the same; only the frame and the way about a dozen
// pages show their lists differ (each feature's planets/ folder), and the styles in app/planets.css.
// Saved in this browser for each person, so two people on one computer each keep their own. A person who has not chosen
// yet is asked once after signing in (shared/shell/design-choice.tsx) and sees the dashboard until then.
import { type ComponentType, lazy, Suspense, useLayoutEffect, useSyncExternalStore } from "react";
import { DESIGN_KEY } from "./boot";
import { useSession } from "./session";

export type Design = "dashboard" | "planets";

const listeners = new Set<() => void>();
/** What was chosen while the browser refuses to store anything: kept until the page is closed. */
const unsaved = new Map<number, Design>();

/** The design this person chose; null when they have not been asked yet. */
export function chosenDesign(userId: number): Design | null {
  try {
    const v = localStorage.getItem(DESIGN_KEY + userId);
    if (v === "planets" || v === "dashboard") return v;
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
    if (design === "planets") root.setAttribute("data-design", "planets");
    else root.removeAttribute("data-design");
    return () => root.removeAttribute("data-design");
  }, [design]);
}

/** A page with a version for each design. The planets one is downloaded only by people who use it. */
export function byDesign<P extends object>(Dashboard: ComponentType<P>, planets: () => Promise<ComponentType<NoInfer<P>>>): ComponentType<P> {
  const Planets = lazy(async () => ({ default: (await planets()) as ComponentType<object> })) as unknown as ComponentType<P>;
  return function PageByDesign(props: P) {
    return useDesign() === "planets" ? (
      <Suspense>
        <Planets {...props} />
      </Suspense>
    ) : (
      <Dashboard {...props} />
    );
  };
}
