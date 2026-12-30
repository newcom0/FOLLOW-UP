import { useLayoutEffect, useRef } from "react";
import { useMoves } from "./moves";

const CHOSEN = ':scope > :is([aria-pressed="true"], [aria-selected="true"])';

/**
 * Put last inside a row of buttons of which one is chosen (`at` is which): when another is chosen, the mark glides over
 * to it. Its look is in app/moves.css, for each kind of row. At rest it is not there: the chosen button is drawn as always.
 */
export function SlideMark({ at }: { at: string | undefined }) {
  const moves = useMoves();
  const mark = useRef<HTMLSpanElement>(null);
  const was = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const row = mark.current?.parentElement;
    if (!moves || !row || !mark.current) return;
    const from = was.current, to = row.querySelector(CHOSEN);
    was.current = to;
    if (from && to && from !== to && row.contains(from)) moves.glide(row, mark.current, from, to);
  }, [at, moves]);
  if (!moves) return null;
  return <span ref={mark} aria-hidden="true" className="slide-mark" />;
}
