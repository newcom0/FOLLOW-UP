import { DOTS, TIES } from "./mark";

/** The platform's mark: a full circle in the page's ink, and in it three circles that make a tick (mark.ts). */
export function NodesMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={className} fill="currentColor">
      <circle cx="12" cy="12" r="12" />
      <g className="nodes-mark-tick" fill="var(--bg)">
        <path d={TIES} />
        {DOTS.map((d, i) => (
          <circle key={d.x} cx={d.x} cy={d.y} r={d.r} style={{ "--i": i } as React.CSSProperties} />
        ))}
      </g>
    </svg>
  );
}
