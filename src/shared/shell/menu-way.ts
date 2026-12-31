// How the mark of the menu goes from the page that was open to the next one (Yasser, 27 December 2026: "I don't like how
// it moves from one to another, make it more animated based on the theme"). Numbers only, no page: tests/unit/menu-way.test.ts.
import type { MapWorld } from "@/shared/lib/look";

/** The plain look and the colours share one way. */
export type WayKey = MapWorld | "ink";

const smooth = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);
const smoothStep = (u: number) => u * u * (3 - 2 * u);

/** How far along it is (0 to 1; a spring goes a little past), `u` of its travelling time. */
export const GOES: Record<WayKey, (u: number) => number> = {
  // A drop: it lets go of one circle and falls onto the next.
  ink: smooth,
  // A bauble sliding down its string: it swings a little when it stops.
  christmas: (u) => {
    const t = u ** 1.55;
    return u >= 1 ? 1 : 1 - Math.exp(-5.4 * t) * Math.cos(8.6 * t);
  },
  // A spider on her thread: a length, a stop, a length.
  halloween: (u) => (u >= 1 ? 1 : (Math.floor(u * 3) + smooth((u * 3) % 1)) / 3),
  // A rocket: slow off the ground, fastest at the end.
  iraq: (u) => u ** 2.3,
  // The sun across the sky.
  babylon: (u) => (1 - Math.cos(Math.PI * u)) / 2,
  // A ship: it leaves slowly, is quickest half way, and comes in softly.
  galaxy: (u) => u ** 3 * (u * (u * 6 - 15) + 10),
  // A coin that rolls along the wood: pushed off at once, it slows down and settles.
  // A paper kite: a gust takes it, a little too far, and it comes back on its string.
  baghdad: (u) => (u >= 1 ? 1 : 1 - (1 - u) ** 2.3 * Math.cos(4.9 * u)),
  // A lift: it gathers speed, slows down before its floor, and settles on it.
  noir: (u) => (u >= 1 ? 1 : smoothStep(Math.min(1, u / 0.86)) + 0.018 * Math.sin(Math.PI * Math.max(0, (u - 0.8) / 0.2))),
  // A signal: it is here, there, and there.
  cyberpunk: (u) => [0, 0.38, 0.72, 1].reduce((at, stop, i, all) => (i ? at + (stop - all[i - 1]) * smooth(Math.min(1, Math.max(0, (u - (i - 1) * 0.34) / 0.2))) : 0), 0),
};
const LONG: Record<WayKey, number> = { ink: 520, christmas: 760, halloween: 820, iraq: 640, babylon: 760, cyberpunk: 460, noir: 760, galaxy: 780, baghdad: 800 };

/** Milliseconds for a way of `px`: a far page takes a little longer, never much. */
export const wayTime = (key: WayKey, px: number) => Math.round(LONG[key] + Math.min(220, Math.abs(px) * 0.3));

/** The parts of a run (0 to 1): the name closes into its circle, the circle travels, and it opens round the next name. */
export const CLOSED = 0.2, LEAVES = 0.1, LANDS = 0.8, OPENS = 0.76;

export interface Moment {
  /** Where it is, between the two. */
  y: number;
  /** How far open: of the old name first, then of the new one. */
  open: number;
  /** Is it the new name already? */
  next: boolean;
}
export function momentOf(key: WayKey, from: number, to: number, p: number): Moment {
  const u = Math.min(1, Math.max(0, (p - LEAVES) / (LANDS - LEAVES)));
  const next = p > (CLOSED + OPENS) / 2;
  const open = next ? smooth(Math.min(1, Math.max(0, (p - OPENS) / (1 - OPENS)))) : 1 - smooth(Math.min(1, p / CLOSED));
  return { y: from + (to - from) * GOES[key](u), open, next };
}
