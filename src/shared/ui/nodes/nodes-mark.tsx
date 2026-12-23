const ARMS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
  const turn = (i / 8) * Math.PI * 2 - Math.PI / 2;
  const far = i % 2 ? 6.4 : 7.6;
  return { x: +(12 + Math.cos(turn) * far).toFixed(2), y: +(12 + Math.sin(turn) * far).toFixed(2) };
});

/** The Nodes design in small: the hub, its nodes and the ring (what its home shrinks into). */
export function NodesMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={className} fill="currentColor" stroke="currentColor">
      <circle cx="12" cy="12" r="11" fill="none" strokeWidth="1.1" />
      <g className="nd-mark-arms" strokeWidth="0.9">
        {ARMS.map((a) => (
          <g key={`${a.x}-${a.y}`}>
            <line x1="12" y1="12" x2={a.x} y2={a.y} />
            <circle cx={a.x} cy={a.y} r="1.05" stroke="none" />
          </g>
        ))}
      </g>
      <circle cx="12" cy="12" r="3.2" stroke="none" />
    </svg>
  );
}
