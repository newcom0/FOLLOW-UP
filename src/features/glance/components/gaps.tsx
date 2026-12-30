import { type RefObject, useLayoutEffect, useRef } from "react";

const ROUND = 16;

/**
 * The dark between the tiles. The light (scenes/glow.ts) is one, behind everything, and is only let through where a tile
 * is: a dark sheet as large as the board, with a hole for each tile. Cut again only when a tile changes its place or size,
 * so it goes with the page when that is scrolled, and costs nothing while nothing changes.
 */
export function Gaps({ board }: { board: RefObject<HTMLElement | null> }) {
  const sheet = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = board.current, dark = sheet.current;
    if (!el || !dark) return;
    const cut = () => {
      const holes = [...el.querySelectorAll<HTMLElement>(".gl-tile")].map((t) => {
        const x = t.offsetLeft, y = t.offsetTop, w = t.offsetWidth, h = t.offsetHeight, r = Math.min(ROUND, w / 2, h / 2);
        return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
      });
      dark.style.clipPath = `path(evenodd, "M0 0H${el.offsetWidth}V${el.offsetHeight}H0z${holes.join("")}")`;
    };
    cut();
    const seen = new ResizeObserver(cut);
    seen.observe(el);
    el.querySelectorAll(".gl-tile").forEach((t) => seen.observe(t));
    return () => seen.disconnect();
  });
  return <div ref={sheet} aria-hidden="true" className="gl-gaps" />;
}
