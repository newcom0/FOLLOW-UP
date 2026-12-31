import { useEffect, type RefObject } from "react";

const CARD = '.look-pick[aria-checked="true"]', WHEEL = ".glow-wheel";
/** When a theme was last chosen in the list, and with what: its card, or the wheel of colours. */
let chosen = { at: 0, by: CARD };
export const choseHere = () => void (chosen = { at: Date.now(), by: document.activeElement?.matches?.(WHEEL) ? WHEEL : CARD });

/**
 * A theme with another frame (the map, or only a dashboard) brings a window of its own, and with it a new list. That one
 * goes on where the last one was: at the theme that was just chosen, not at its top, and the keyboard is there too.
 */
export function useSamePlace(list: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (Date.now() - chosen.at > 4000) return;
    // Once its window is open: a closed one has no place to scroll to.
    const wait = setTimeout(() => {
      const all = list.current;
      all?.querySelector(CARD)?.scrollIntoView({ block: "center" });
      all?.querySelector<HTMLElement>(chosen.by)?.focus?.({ preventScroll: true });
    }, 60);
    return () => clearTimeout(wait);
  }, [list]);
}
