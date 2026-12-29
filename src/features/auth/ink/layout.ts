// Where the ink of the sign-in page goes: pure sums, the same in the moving ink and in its still picture.

export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  w: number;
  h: number;
}
export interface Ring extends Point {
  rx: number;
  ry: number;
}

/** The way the node goes: round the page's middle part, just outside it, and never off the screen by more than half. */
export function ringRound(middle: Box, w: number, h: number): Ring {
  return {
    x: w / 2,
    y: h / 2,
    rx: Math.min(middle.w / 2 + 110, w / 2),
    // On a phone it passes between the header and the title.
    ry: Math.min(middle.h / 2 + 90, h * (w < 768 ? 0.4 : 0.43)),
  };
}

/** The place on the ring at this angle; `wide` 1 is the ring itself, less is nearer the words. */
export const onRing = (r: Ring, angle: number, wide = 1): Point => ({ x: r.x + Math.cos(angle) * r.rx * wide, y: r.y + Math.sin(angle) * r.ry * wide });

/** How far to turn so the node covers about the same way in the same time, whatever the ring's shape. */
export function turnFor(r: Ring, angle: number, way: number) {
  return way / Math.max(1, Math.hypot(Math.sin(angle) * r.rx, Math.cos(angle) * r.ry));
}

export interface OpeningNode extends Point {
  r: number;
}

/**
 * The picture the ink starts from: the site's own map, with the words as its middle circle. Circles of different sizes
 * all round, each tied to the middle. The same every time (no chance in it), and the shape of the screen decides how many.
 */
export function openingNodes(w: number, h: number): OpeningNode[] {
  const small = w < 768;
  const count = small ? 9 : 15;
  const unit = Math.min(w, h) / 100;
  const nodes: OpeningNode[] = [];
  for (let i = 0; i < count; i++) {
    // Pseudo-chance from the number itself.
    const a = Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
    const b = Math.abs(Math.sin(i * 78.233 + 1.7) * 12543.123) % 1;
    const angle = ((i + (a - 0.5) * 0.5) / count) * Math.PI * 2 - Math.PI / 2;
    const far = (i % 2 ? 0.8 : 0.98) + b * 0.1;
    nodes.push({
      x: w / 2 + Math.cos(angle) * (w / 2) * far,
      y: h / 2 + Math.sin(angle) * (h / 2) * far,
      r: (i % 3 === 0 ? 7.5 : i % 3 === 1 ? 4 : 2.4) * unit * (0.85 + a * 0.4),
    });
  }
  return nodes;
}
