import { useLayoutEffect, useRef } from "react";
import { useMoves } from "./moves";

/** A number, as it is written: when it changes while someone looks at it, the digits that changed roll to the new ones. */
export function Rolling({ children }: { children: string }) {
  const moves = useMoves();
  const el = useRef<HTMLSpanElement>(null);
  const was = useRef(children);
  useLayoutEffect(() => {
    const from = was.current;
    was.current = children;
    if (moves && el.current && from !== children) moves.roll(el.current, from, children);
  }, [children, moves]);
  if (!moves) return children;
  return (
    <span ref={el} className="roll">
      {children}
    </span>
  );
}
