// The two forms of the signed-in site, both in the Nodes look (white, black, circles). "nodes": one map with no pages
// (features/nodes-map, shared/shell/nodes-frame.tsx). "dashboard" (26 December 2026: "delete these designs… the node will
// have a separate design we can choose and it's a dashboard"): a menu at the side and full pages, each page a white sheet
// tied to its node in the menu (shared/shell/dashboard-frame.tsx). The rules, the data and the colours are the same; the
// styles are in app/nodes.css (both) and app/nodes-dashboard.css. The galaxy's two looks (planets, the dark dashboard)
// were deleted that day; they are kept on the branch design/galaxy-saved.
// Saved in this browser for each person, so two people on one computer each keep their own. A person who has not chosen
// yet is asked once after signing in (shared/shell/design-choice.tsx) and sees the map until then.
// A theme that is only a dashboard (isBoard, ./look.ts) is always the dashboard; the choice waits for the other themes.
import { useLayoutEffect, useSyncExternalStore } from "react";
import { DESIGN_KEY } from "./boot";
import { getSessionUser, useSession } from "./session";
import { byHand, isBoard, lookNow, useBoard, wearLook } from "./look";

export type Design = "nodes" | "dashboard";
export const DESIGN_KEYS: readonly Design[] = ["nodes", "dashboard"];
/** The one we suggest: first in the list, with a mark (Yasser, 23 December 2026), and the one drawn until they choose. */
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
  byHand();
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

/** The same outside React, for the signed-in person; null when nobody is. */
export function designNow(): Design | null {
  const user = getSessionUser();
  return user && (isBoard(lookNow()) ? "dashboard" : (chosenDesign(user.id) ?? RECOMMENDED));
}

/** The design to draw: the dashboard in a theme that is only that; else the person's choice, or the one we suggest. */
export function useDesign(): Design {
  const chosen = useChosenDesign();
  return useBoard() ? "dashboard" : (chosen ?? RECOMMENDED);
}

/** Keeps <html data-design> on the design being drawn (the start-up script sets it first, shared/lib/boot.ts). */
export function useDesignOnPage(design: Design) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-design", design);
    wearLook();
    // Signed out: the sign-in page has the Nodes look without a menu, whichever the person uses.
    return () => root.setAttribute("data-design", RECOMMENDED);
  }, [design]);
}
