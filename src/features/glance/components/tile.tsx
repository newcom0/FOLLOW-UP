import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { cn } from "@/shared/lib/utils";
import { Rolling } from "@/shared/ui/animate";

/**
 * One tile of the board: a piece of glass over the light, with its small icon and name on top and a few quiet words
 * across from it. `href`: all of it opens that page; what is pressed inside it stays its own. `wide`: its share of the row.
 */
export function Tile({ icon: Icon, title, note, href, wide = 1, className, children }: { icon: LucideIcon; title: string; note?: React.ReactNode; href?: string; wide?: number; className?: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("gl-tile", className)} style={{ "--wide": wide } as React.CSSProperties}>
      <header className="gl-head">
        <span aria-hidden="true" className="gl-icon">
          <Icon strokeWidth={2.25} />
        </span>
        <h2 id={id}>
          {href ? (
            <Link href={href} className="gl-open">
              {title}
            </Link>
          ) : (
            title
          )}
        </h2>
        {note !== undefined && <span className="gl-note">{note}</span>}
      </header>
      {children}
    </section>
  );
}

/** The big number of a tile, with what it is out of (or its unit) small beside it. */
export function Big({ children, of }: { children: string; of?: string }) {
  return (
    <p className="gl-big">
      <b dir="ltr">
        <Rolling>{children}</Rolling>
      </b>
      {of && <span>{of}</span>}
    </p>
  );
}

/** A value from 0 to 1 as ten small bars that fill up; `plan`: where it should be by now. */
export function Bars({ value, plan }: { value: number; plan?: number }) {
  return (
    <span aria-hidden="true" className="gl-bars" style={{ "--at": Math.min(1, value), "--plan": plan === undefined ? undefined : Math.min(1, plan) } as React.CSSProperties}>
      <i />
      {plan !== undefined && <b />}
    </span>
  );
}

/** A share of a round line, with something in the middle. */
export function Ring({ value, size, children, label }: { value: number; size: number; children?: React.ReactNode; label?: string }) {
  return (
    <span {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} className="gl-ring" style={{ inlineSize: size, blockSize: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44" />
        <circle cx="50" cy="50" r="44" pathLength="1" strokeDasharray={`${Math.min(1, value)} 1`} />
      </svg>
      {children}
    </span>
  );
}
