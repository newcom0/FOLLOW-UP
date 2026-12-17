import type React from "react";
import { cn } from "@/shared/lib/utils";

/**
 * The platform's logo, «لوحة» (the board), chosen by the client on 21 November 2026: a task board read right to left,
 * like the app's own board. Cards pile up column by column into "done" (on the left), whose top card carries the
 * check, and the next card is on its way. The columns rise like progress.
 *
 * - `size`: "full" draws the card in flight (for 40 px and up); "small" keeps only the columns, which stay sharp at
 *   16–32 px (the top bar, the browser tab, the loading ring).
 * - `on`: what it sits on. "page" follows the theme (`--brand-a…d` in app/styles.css); "accent" is for a wine tile (the
 *   app icon look: light columns on wine); "light" keeps the light-theme colours on any background (the welcome card).
 *
 * - `animated` (the side rail, Yasser 14 December 2026: "make this animated"): the cards drop into their columns one by
 *   one when the page opens, right to left like tasks reaching "done", then a small wave runs over them now and then,
 *   and a hop on hover (app/styles.css .brand-anim). Still with "reduce motion".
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
  // The order the cards arrive in: the right column first, "done" (left) last, each column from the bottom up.
  const at = (i: number) => (animated ? ({ "--i": i } as React.CSSProperties) : undefined);
  const c =
    on === "accent"
      ? { a: "#e7e2ff", b: "#c27ee0", c: "#c07a92", d: "#5c0a32" }
      : on === "light"
        ? { a: "#690e6f", b: "#a41e8b", c: "#c27ee0", d: "#e7e2ff" }
        : { a: "var(--brand-a)", b: "var(--brand-b)", c: "var(--brand-c)", d: "var(--brand-d)" };
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0", animated && "brand-anim", className)} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {size === "full" ? (
        <>
          <rect x="44" y="45" width="13" height="10" rx="3" fill={c.c} />
          <rect x="25.5" y="45" width="13" height="10" rx="3" fill={c.b} />
          <rect x="25.5" y="32" width="13" height="10" rx="3" fill={c.b} />
          <rect x="7" y="45" width="13" height="10" rx="3" fill={c.a} />
          <rect x="7" y="32" width="13" height="10" rx="3" fill={c.a} />
          <rect x="7" y="19" width="13" height="10" rx="3" fill={c.a} />
          <path d="M10.3 24 l2.4 2.4 l4.2 -4.8" fill="none" stroke={c.d} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="44" y="30" width="13" height="10" rx="3" fill="none" stroke={c.c} strokeWidth="2" strokeDasharray="3 2.6" />
          <path d="M41 25 C 34 17, 26 14, 20 14" fill="none" stroke={c.c} strokeWidth="2" strokeLinecap="round" strokeDasharray="0.1 4" />
          <path d="M23 11.5 L19.6 14 L23 16.6" fill="none" stroke={c.c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <rect style={at(0)} x="44" y="41" width="13" height="14" rx="3.5" fill={c.c} />
          <rect style={at(1)} x="25.5" y="41" width="13" height="14" rx="3.5" fill={c.b} />
          <rect style={at(2)} x="25.5" y="24" width="13" height="14" rx="3.5" fill={c.b} />
          <rect style={at(3)} x="7" y="41" width="13" height="14" rx="3.5" fill={c.a} />
          <rect style={at(4)} x="7" y="24" width="13" height="14" rx="3.5" fill={c.a} />
          <rect style={at(5)} x="7" y="7" width="13" height="14" rx="3.5" fill={c.a} />
        </>
      )}
    </svg>
  );
}
