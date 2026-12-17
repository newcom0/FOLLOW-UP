// A box that fills the screen from where it starts down to the page's own bottom room (the chat, TSK-1138,
// 17 December 2026). Measured, not guessed: a fixed "100dvh minus 10.75rem" missed on phones with a bigger text size,
// a notch or a notice above the page, so the page scrolled, the box's top slid under the top bar, and its list ended
// halfway down the screen with an empty gap above the bottom menu.
import { useEffect, useState, type RefObject } from "react";

/** Where `el` starts on the page, from the top of the page. Layout only, so an entrance animation doesn't shift it. */
export function pageTop(el: HTMLElement): number {
  let top = 0;
  for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
  return top;
}

const px = (v: string) => parseFloat(v) || 0;

/**
 * The room the page keeps under `el`: its bottom margin, the bottom padding and border of every box around it, and
 * whatever comes after it in the page (gaps included). Things placed out of the flow (the phone's bottom menu, a
 * dialog) are left out: the page's own bottom padding already makes room for the menu.
 */
export function roomBelow(el: HTMLElement): number {
  let room = px(getComputedStyle(el).marginBottom);
  for (let node = el; node.parentElement && node !== document.body; node = node.parentElement) {
    const parent = node.parentElement;
    const ps = getComputedStyle(parent);
    // Only boxes stacked under each other add to the height: a flex row or a grid puts them side by side.
    const stacked = ps.display.includes("flex") ? ps.flexDirection.startsWith("column") : !ps.display.includes("grid");
    const gap = ps.display.includes("flex") ? px(ps.rowGap) : 0;
    if (stacked) {
      for (let s = node.nextElementSibling; s; s = s.nextElementSibling) {
        const cs = getComputedStyle(s);
        if (cs.display === "none" || cs.position === "fixed" || cs.position === "absolute") continue;
        room += (s as HTMLElement).offsetHeight + px(cs.marginTop) + px(cs.marginBottom) + gap;
      }
    }
    room += px(ps.paddingBottom) + px(ps.borderBottomWidth);
  }
  return room;
}

/**
 * The height that makes the box in `ref` end exactly where the page's bottom room starts, so the page itself never
 * scrolls. Measured again when the window changes size (a phone's browser bars hiding, turning the phone) or when
 * something above it changes (a notice). Never less than `minRem` (a short screen scrolls the page instead).
 * Undefined until measured: keep a CSS height on the box for the first paint.
 */
export function useFillHeight(ref: RefObject<HTMLElement | null>, minRem = 0): number | undefined {
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const min = minRem * px(getComputedStyle(document.documentElement).fontSize);
      const next = Math.max(min, Math.floor(window.innerHeight - pageTop(el) - roomBelow(el)));
      setHeight((h) => (h === next ? h : next));
    };
    measure();
    window.addEventListener("resize", measure);
    const seen = new ResizeObserver(measure);
    seen.observe(document.body);
    return () => {
      window.removeEventListener("resize", measure);
      seen.disconnect();
    };
  }, [ref, minRem]);
  return height;
}
