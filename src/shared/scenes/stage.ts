// What a scene gets to draw with, and the small sums the scenes share. A scene is the moving picture behind the pages
// of a world (shared/lib/look.ts); scene.tsx plays it.

import type { Pane } from "./pane";

export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  w: number;
  h: number;
}

/** The screen the scene is on. Everything is in CSS pixels. */
export interface Stage {
  w: number;
  h: number;
  /**
   * door: the sign-in page, where the scene is the picture. map: behind the circles of the Nodes design, as rich as on
   * the door (Yasser, 27 December 2026: "make the site interactive like the sign-in page"). site: behind pages of words,
   * where it is quieter.
   */
  place: "door" | "map" | "site";
  /** A phone. */
  small: boolean;
  /** The phone app: its card is always asked for the lighter way, and the app itself says how many pictures a second there are. */
  light?: boolean;
  /** Arabic: the reading side is the right. */
  mirror: boolean;
  /**
   * Where the mouse (or a finger) is now, or null. A scene lives by itself: it never follows the mouse as a whole, only the
   * thing right under it may answer.
   */
  hand: () => Point | null;
  /** Where the parts of the page with this selector are now. */
  find: (selector: string) => Box[];
  /** A picture by the graphics card under all the rest (./pane.ts); null where the computer cannot. `beside`: a long shader, made ready beside the page. */
  pane: (shader: string, beside?: boolean) => Pane | null;
  /** The same for a scene that does more with the card than one shader (./galaxy.ts): made once, and kept. */
  card: <T extends Fitted>(make: (canvas: HTMLCanvasElement) => T | null) => T | null;
  /** Something changed while the scene stands still: draw it again. */
  again: () => void;
}
export interface Fitted {
  /** The screen's size in CSS pixels, and how many points for each of them. */
  fit: (w: number, h: number, points: number) => void;
  free: () => void;
}

export interface Painter {
  /** What stands still, drawn behind once for each size of the screen. */
  back: (g: CanvasRenderingContext2D) => void;
  /** What moves, on an empty canvas over it: `t` seconds since the scene began, `dt` since the last picture. */
  front: (g: CanvasRenderingContext2D, t: number, dt: number) => void;
  /** The page's parts may have moved. */
  measure?: () => void;
  /** The mouse or a finger moved: where it is, and how fast (pixels a second). */
  stir?: (at: Point, vx: number, vy: number) => void;
  /** A press on the page, or a key. */
  press?: (at: Point | null) => void;
  /** The computer is slow: draw less. */
  less?: () => void;
  /** Not everything is there yet: while it stands still it is asked for another picture, until all is. */
  busy?: () => boolean;
  /** It is taken away. */
  end?: () => void;
}
export type MakePainter = (stage: Stage) => Painter;

/** Chance that is the same on every visit: a number from 0 to 1 for each `i` (and `salt`). */
export function rnd(i: number, salt = 0) {
  const x = Math.sin(i * 12.9898 + salt * 78.233 + 4.1) * 43758.5453;
  return x - Math.floor(x);
}
export const between = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
/** 0 before `a`, 1 after `b`, smooth in the middle. */
export function ease(v: number, a: number, b: number) {
  const x = between((v - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
}
export const TURN = Math.PI * 2;
/** How much the hand is on a thing at x, y: 1 in its middle, 0 from `reach` pixels on. */
export const touch = (hand: Point | null, x: number, y: number, reach: number) => (hand ? ease(reach - Math.hypot(hand.x - x, hand.y - y), 0, reach * 0.7) : 0);

export function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, TURN);
  g.fill();
}
/** A closed shape through these corners. */
export function shape(g: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], color: string) {
  g.fillStyle = color;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
}

interface Spark extends Point {
  vx: number;
  vy: number;
  r: number;
  age: number;
  color: string;
}
/** What flies up where the person presses, and falls: snow, embers, bits of neon. `fall`: how heavy they are; `life` in seconds. */
export function sparks(draw: (g: CanvasRenderingContext2D, s: Spark, left: number) => void, { fall, life, most = 260 }: { fall: number; life: number; most?: number }) {
  const all: Spark[] = [];
  return {
    add: (s: Omit<Spark, "age">) => {
      if (all.length < most) all.push({ ...s, age: 0 });
    },
    /** A handful of them, to every side. */
    burst(at: Point, n: number, speed: number, color: (i: number) => string) {
      for (let i = 0; i < n; i++) {
        const a = rnd(i, at.x) * TURN, v = speed * (0.25 + rnd(i, at.y));
        this.add({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, r: 1.2 + rnd(i, 6) * 2.6, color: color(i) });
      }
    },
    front(g: CanvasRenderingContext2D, dt: number, h: number, come: number) {
      for (let i = all.length - 1; i >= 0; i--) {
        const p = all[i];
        p.age += dt;
        p.vy += fall * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.age > life || p.y > h) all.splice(i, 1);
        else {
          const left = Math.min(1, (life - p.age) / 0.6);
          g.globalAlpha = come * left;
          draw(g, p, left);
        }
      }
      g.globalAlpha = 1;
    },
  };
}
