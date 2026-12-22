// How much of the galaxy a device draws (TSK-1219, "fast on all browsers and different devices"). Every device starts
// with the full picture. When the page's own frames come too slowly for a while, the sky steps down, one level at a
// time: fewer pixels, then no bloom and half the frames, then fewer pixels still. The page always comes first: the
// sky is only its background. Pure numbers here (tests/unit/galaxy-pace.test.ts); the scene applies a level.

export interface Level {
  /** The most drawing pixels per CSS pixel. */
  dpr: number;
  /** The soft glow round the lights: whole, at half size (much cheaper, nearly the same), or none. */
  bloom: "full" | "half" | "none";
  /** At least this long (ms) between two drawings while the sky only sways. */
  gap: number;
  /** ...and while the camera flies or the mouse turns the galaxy. */
  gapBusy: number;
}

export const LEVELS: Level[] = [
  // 11 ms: every frame of a 60 Hz screen, every other one of a 120 or 144 Hz screen (a slow sway looks the same).
  { dpr: Infinity, bloom: "full", gap: 11, gapBusy: 0 },
  { dpr: 1, bloom: "half", gap: 11, gapBusy: 0 },
  { dpr: 1, bloom: "none", gap: 28, gapBusy: 11 },
  { dpr: 0.75, bloom: "none", gap: 45, gapBusy: 28 },
];

/** Slower than this between frames (about 42 a second) is a stutter people see. */
const SLOW = 24;
/** Frames are judged over stretches this long (ms), and two slow ones in a row step down: one busy moment does not. */
const STRETCH = 700;
/** The first moments after the scene starts are the page's own loading, not the sky. */
const WARM_UP = 1500;
/** A longer pause than this is a hidden tab or a sleeping computer, not a slow frame. */
const AWAY = 1000;

export interface Pace {
  readonly level: number;
  /** Called on every screen frame: whether to draw the sky now, and whether the level has just changed. */
  next(now: number, busy: boolean): { draw: boolean; changed: boolean };
}

export function createPace(from = 0): Pace {
  let level = Math.max(0, Math.min(LEVELS.length - 1, from));
  let first = -1;
  let last = -1;
  let drawn = -Infinity;
  let sum = 0;
  let n = 0;
  let slowRuns = 0;
  // How slow it was before any step, and whether we have stopped looking.
  let before = 0;
  let done = level === LEVELS.length - 1;
  // After a step the first stretch is thrown away (the drawing's buffers are made again).
  let settling = false;

  const judge = (avg: number) => {
    if (settling) {
      settling = false;
      return false;
    }
    if (level === LEVELS.length - 1) {
      done = true;
      // Nothing helped: the sky is not what is slow (a 30 Hz screen, a phone saving its battery). The full picture back.
      if (before && avg > before * 0.9) {
        level = 0;
        return true;
      }
      return false;
    }
    slowRuns = avg > SLOW ? slowRuns + 1 : 0;
    if (slowRuns < 2) return false;
    slowRuns = 0;
    before ||= avg;
    level++;
    settling = true;
    return true;
  };

  return {
    get level() {
      return level;
    },
    next(now, busy) {
      if (first < 0) first = now;
      const dt = last < 0 ? 0 : now - last;
      last = now;
      let changed = false;
      if (dt > AWAY) {
        sum = n = 0;
      } else if (!done && dt > 0 && now - first > WARM_UP) {
        sum += dt;
        n++;
        if (sum >= STRETCH) {
          changed = judge(sum / n);
          sum = n = 0;
        }
      }
      const L = LEVELS[level];
      const draw = changed || now - drawn >= (busy ? L.gapBusy : L.gap);
      if (draw) drawn = now;
      return { draw, changed };
    },
  };
}

// The level found is kept for this tab, so the next page (or a reload) starts at it instead of stuttering again.
const KEY = "p3.galaxy.level";
export function keptLevel(): number {
  try {
    return Number(sessionStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}
export function keepLevel(level: number) {
  try {
    sessionStorage.setItem(KEY, String(level));
  } catch {
    // A private window: found again on the next page.
  }
}
