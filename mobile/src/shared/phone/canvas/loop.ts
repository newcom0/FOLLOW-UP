// One clock for everything on the phone that draws picture after picture in JavaScript. It stands still when nobody
// needs it and while the app is not on the screen, and it is slowed down for those who need fewer pictures.
type Tick = (now: number) => void;
interface Player {
  tick: Tick;
  /** The least time between two pictures, a little less than the pictures a second say: the screen's own beat decides. */
  step: number;
  last: number;
}
const players = new Set<Player>();
let raf = 0;
const shown = () => document.visibilityState === "visible";

function turn(now: number) {
  raf = players.size && shown() ? requestAnimationFrame(turn) : 0;
  for (const p of players) {
    const gap = now - p.last;
    if (gap < p.step) continue;
    // It keeps the beat: a picture that came a little late does not move the next one.
    p.last = gap > p.step * 3 ? now : p.last + p.step * Math.floor(gap / p.step);
    p.tick(now);
  }
}
const start = () => {
  if (!raf && players.size && shown()) raf = requestAnimationFrame(turn);
};
document.addEventListener("visibilitychange", start);

/** Calls `tick` so many times a second at most, until the function it gives back is called. */
export function play(tick: Tick, fps = 60): { stop: () => void; pace: (fps: number) => void } {
  const step = (n: number) => 1000 / n - 1.5, player = { tick, step: step(fps), last: 0 };
  players.add(player);
  start();
  return {
    stop: () => void players.delete(player),
    pace: (n) => void (player.step = step(n)),
  };
}
