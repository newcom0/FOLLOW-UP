import Link from "next/link";
import { cn } from "@/shared/lib/utils";
import { Rolling } from "./animate";

/** The label as the box's one link or button, stretched over the whole box, with a focus ring round the box. */
const COVER =
  "gx-stat-label after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent";

/**
 * One number box (board D's KPI row): a label, the number, and a short note under it. With `href`, the whole box opens
 * that page (the label is the link, stretched over the box, so keyboards and screen readers get one clear link); with
 * `onClick`, the same as a button (for a box that changes something on its own page, like a filter).
 */
export function Stat({
  label,
  value,
  note,
  danger,
  href,
  onClick,
  pressed,
  className,
}: {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  /** The number and the note in red: something needs attention. */
  danger?: boolean;
  /** Where a press on the box goes. */
  href?: string;
  /** What a press on the box does, on this page. */
  onClick?: () => void;
  /** With `onClick`: the box is on (the filter it set is showing). */
  pressed?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        // A number in its own box: its name, its number, a quiet line.
        "gx-stat flex flex-col gap-1",
        (href || onClick) && "relative is-live",
        pressed && "is-on",
        danger && "is-bad",
        className,
      )}
    >
      {href ? (
        <Link href={href} className={COVER}>
          {label}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} aria-pressed={pressed} className={cn(COVER, "text-start")}>
          {label}
        </button>
      ) : (
        <span className="gx-stat-label">{label}</span>
      )}
      <span className={cn("gx-stat-value num", danger && "text-danger")}>{typeof value === "string" ? <Rolling>{value}</Rolling> : value}</span>
      {note && <span className={cn("text-xs", danger ? "text-danger" : "text-muted")}>{note}</span>}
    </div>
  );
}
