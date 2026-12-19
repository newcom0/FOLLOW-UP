// The orbit view's geometry (components/task-orbit.tsx): where the project's orb, the group cards and the tasks sit,
// and the curves that join them. Plain numbers in CSS px measured from the stage's start side (the left in English,
// the right in Arabic: the drawing is mirrored there), so it can be tested without a browser.

export interface Pt {
  x: number;
  y: number;
}

/** How many tasks the arc shows at once (the rest are on the next pages). */
export const ORBIT_PAGE = 10;

/** The fixed parts along the stage, from its start side. */
export const ORBIT = {
  orbX: 128,
  orbR: 52,
  cardX: 262,
  cardW: 184,
  cardH: 54,
  /** The tasks' arc starts this far after the cards. */
  arcGap: 84,
  /** Room the label of a task needs after its dot. */
  label: 236,
  /** The height between two tasks on the arc: a title and its line of chips. */
  step: 50,
};

/** The stage's height for `groups` cards: at least 560 px, taller when the cards need it. */
export function stageHeight(groups: number) {
  return Math.max(560, groups * (ORBIT.cardH + 10) + 80);
}

/** The middle of each group card, one under the other, centred on the stage. */
export function cardCenters(n: number, h: number): number[] {
  if (n <= 0) return [];
  const step = Math.min(ORBIT.cardH + 26, (h - 60) / n);
  const top = h / 2 - (step * (n - 1)) / 2;
  return Array.from({ length: n }, (_, i) => Math.round(top + i * step));
}

/**
 * The tasks on an arc that bulges away from the cards: the middle one furthest out (at `x1`), the first and last ones
 * nearest (towards `x0`), like the reference's fan of laws. `n` tasks spread over the stage's height `h`.
 */
export function arcPoints(n: number, h: number, x0: number, x1: number, pad = 34): Pt[] {
  if (n <= 0) return [];
  const mid = h / 2;
  // The same step between every two tasks (room for a title and its chips), the column centred on the stage.
  const span = Math.min(h / 2 - pad, n === 1 ? 0 : Math.max(24, ((n - 1) * ORBIT.step) / 2));
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const y = mid + t * span;
    // A circle's edge: at t = ±1 the point is 15% of the way out, in the middle it is all the way.
    const out = Math.sqrt(1 - 0.92 * t * t);
    return { x: Math.round(x0 + (x1 - x0) * out), y: Math.round(y) };
  });
}

/** Where the tasks' arc reaches on a stage `w` wide: as far as leaves room for the labels, never before its start. */
export function arcRange(w: number) {
  const x0 = ORBIT.cardX + ORBIT.cardW + ORBIT.arcGap;
  // A gentle bow (at most 150 px out), so the labels stay in one tidy column instead of scattering sideways.
  const x1 = Math.max(x0 + 40, Math.min(x0 + 150, w - ORBIT.label - 16));
  return { x0, x1 };
}

/** A smooth curve from `a` to `b` that leaves and arrives level (an S between two columns). */
export function curve(a: Pt, b: Pt, pull = 0.5): string {
  const dx = (b.x - a.x) * pull;
  return `M${a.x} ${a.y} C${a.x + dx} ${a.y} ${b.x - dx} ${b.y} ${b.x} ${b.y}`;
}

/** The page of the arc a task is on (to show the chosen task), and how many pages there are. */
export function pageOf(index: number) {
  return Math.max(0, Math.floor(index / ORBIT_PAGE));
}
export function pages(total: number) {
  return Math.max(1, Math.ceil(total / ORBIT_PAGE));
}
