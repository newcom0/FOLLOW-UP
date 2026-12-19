import { useId } from "react";
import { cn } from "@/shared/lib/utils";

/**
 * The platform's logo since the galaxy design (Yasser, 19 December 2026: "change the logo and the tab's icon to
 * something that fits the new design"): a planet lit from the top, a tilted ring round it, and a small moon on the ring,
 * like every page here, a planet with its work turning round it. Its ring passes behind the planet and in front of it,
 * so it reads as a sphere even at 16 px.
 *
 * - `size`: "full" adds a few specks of light round it (for 40 px and up); "small" is the planet, the ring and the moon
 *   only, which stay sharp at 16–32 px (the top bar, the browser tab, the loading ring).
 * - `on`: what it sits on. "page" follows the theme (`--brand-a…d` in app/styles.css); "accent" is for the night tile
 *   (the app icon look); "light" keeps strong colours on any light background.
 * - `animated` (the side rail): the planet rises in, the ring draws itself round it and the moon lights up; on hover the
 *   ring turns once (app/styles.css .brand-anim). Still with "reduce motion".
 *
 * Decoration next to the platform's written name, so it is hidden from screen readers unless given a `label`.
 */
export function BrandMark({
  size = "small",
  on = "page",
  label,
  animated = false,
  className,
}: {
  size?: "full" | "small";
  on?: "page" | "accent" | "light";
  label?: string;
  animated?: boolean;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const c =
    on === "accent"
      ? { a: "#f6dcff", b: "#c27ee0", c: "#9fd2ff", d: "#2a0f4a" }
      : on === "light"
        ? { a: "#d98be8", b: "#8a2ea8", c: "#3d7fd1", d: "#2a0f4a" }
        : { a: "var(--brand-a)", b: "var(--brand-b)", c: "var(--brand-c)", d: "var(--brand-d)" };
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0", animated && "brand-anim", className)} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <radialGradient id={`bm-body-${id}`} cx="0.36" cy="0.3" r="0.78">
          <stop offset="0%" stopColor={c.a} />
          <stop offset="55%" stopColor={c.b} />
          <stop offset="100%" stopColor={c.d} />
        </radialGradient>
      </defs>
      {size === "full" && (
        <g fill={c.a} className="bm-specks">
          <circle cx="9" cy="12" r="1.1" />
          <circle cx="55" cy="9" r="0.8" />
          <circle cx="58" cy="51" r="1" />
          <circle cx="7" cy="50" r="0.7" />
        </g>
      )}
      <g className="bm-orbit" transform="rotate(-22 32 32)">
        {/* The ring's far half, behind the planet. */}
        <path className="bm-ring" d="M4 32 A28 9 0 0 1 60 32" fill="none" stroke={c.c} strokeWidth="2.6" strokeLinecap="round" opacity="0.55" pathLength="1" />
      </g>
      <circle className="bm-planet" cx="32" cy="32" r="15.5" fill={`url(#bm-body-${id})`} />
      <g className="bm-orbit" transform="rotate(-22 32 32)">
        {/* Its near half, in front of it, and the moon on it. */}
        <path className="bm-ring" d="M4 32 A28 9 0 0 0 60 32" fill="none" stroke={c.c} strokeWidth="2.6" strokeLinecap="round" pathLength="1" />
        <circle className="bm-moon" cx="54.5" cy="37.4" r="4.2" fill={c.a} stroke={c.d} strokeWidth="1.4" />
      </g>
    </svg>
  );
}
