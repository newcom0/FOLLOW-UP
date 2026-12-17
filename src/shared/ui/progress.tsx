import { cn } from "@/shared/lib/utils";

/**
 * A progress bar. `planned` (0–1) draws a small mark where the plan says the work should be,
 * so "64% done of 70% planned" is visible at a glance (the brief: actual progress against the plan).
 */
export function ProgressBar({
  value,
  planned,
  label,
  className,
  barClassName = "bg-accent",
}: {
  value: number;
  planned?: number;
  label: string;
  className?: string;
  barClassName?: string;
}) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cn("relative h-1.5 rounded-full bg-chip", className)}
    >
      <div className={cn("h-full rounded-full", barClassName)} style={{ width: `${pct}%` }} />
      {planned !== undefined && (
        <span aria-hidden="true" className="absolute -top-[3px] h-3 w-0.5 bg-text" style={{ insetInlineStart: `${Math.round(planned * 100)}%` }} />
      )}
    </div>
  );
}

/**
 * Progress as an orbit (the inner pages' new look, 17 December 2026): a thin ring round the share done, lit from ice
 * blue into orchid, with a small mark where the plan says the work should be. The same numbers as ProgressBar.
 */
export function OrbitProgress({
  value,
  planned,
  label,
  size = 104,
  className,
  children,
}: {
  value: number;
  planned?: number;
  label: string;
  size?: number;
  className?: string;
  /** What sits in the middle (the share in words). */
  children?: React.ReactNode;
}) {
  const v = Math.min(1, Math.max(0, value));
  const pct = Math.round(v * 100);
  const r = 44;
  const len = 2 * Math.PI * r;
  const at = planned === undefined ? null : Math.min(1, Math.max(0, planned)) * Math.PI * 2 - Math.PI / 2;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cn("gx-orbit relative grid shrink-0 place-items-center", className)}
      style={{ inlineSize: size, blockSize: size }}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 size-full -rotate-90">
        <defs>
          <linearGradient id="gx-orbit-ink" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--brand-c)" />
            <stop offset="1" stopColor="var(--accent)" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r={r} className="gx-orbit-track" />
        <circle cx="50" cy="50" r={r} className="gx-orbit-fill" strokeDasharray={`${len * v} ${len}`} />
      </svg>
      {at !== null && (
        <span
          aria-hidden="true"
          className="gx-orbit-plan"
          style={{ left: `${50 + Math.cos(at) * r}%`, top: `${50 + Math.sin(at) * r}%` }}
        />
      )}
      <div className="relative flex flex-col items-center leading-none">{children}</div>
    </div>
  );
}
