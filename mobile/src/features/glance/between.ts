/** Edges, counted from the board's own left and top. */
export interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * What the tiles leave free of a board, as boxes of which none lies over another: the dark between the tiles lets a little
 * light through, so two of them on one place would be darker there.
 */
export function between(tiles: readonly Edges[], wide: number, high: number): Edges[] {
  const lines = [...new Set([0, high, ...tiles.flatMap((t) => [t.top, t.bottom])])].filter((y) => y >= 0 && y <= high).sort((a, b) => a - b);
  const all: Edges[] = [];
  let above: Edges[] = [];
  for (let i = 1; i < lines.length; i++) {
    const top = lines[i - 1], bottom = lines[i], free: [number, number][] = [];
    let at = 0;
    for (const t of tiles.filter((t) => t.top < bottom && t.bottom > top).sort((a, b) => a.left - b.left)) {
      if (t.left > at) free.push([at, t.left]);
      at = Math.max(at, t.right);
    }
    if (at < wide) free.push([at, wide]);
    // The same gap one line further down is one box, not two.
    above = free.map(([left, right]) => {
      let box = above.find((b) => b.left === left && b.right === right);
      if (box) box.bottom = bottom;
      else all.push((box = { left, top, right, bottom }));
      return box;
    });
  }
  return all;
}
