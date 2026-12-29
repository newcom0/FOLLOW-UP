// The ink behind the sign-in page on the phone: the website's own fluid (src/features/auth/ink/fluid.ts) and its way round
// the form (./layout), on the phone's graphics card. What the finger does to it comes from the page's touches, as the
// website's comes from the mouse; the ink itself never takes one.
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useLook } from "@/shared/lib/look";
import { Behind } from "@/shared/scenes/behind";
import { GlassPane } from "@/shared/scenes/glass";
import type { Fitted } from "@/shared/scenes/stage";
import { themeOf } from "@/shared/theme/theme";
import { createFluid, type Fluid, type InkColors, type Quality, type Rgb } from "./fluid";
import { onRing, openingNodes, ringRound, turnFor, type Box, type Point } from "./layout";
import { partsNow, placesOf } from "./parts";
import { StillInk } from "./still";

const LIGHT: Quality = { water: 112, ink: 384, rounds: 10 }, FULL: Quality = { water: 176, ink: 640, rounds: 18 };

/** Seconds from the first drop: the map is drawn, stands a moment, melts, and the one node sets off (as on the website). */
const DRAWN = 0.24, MELTS = 0.62, MELTED = 0.8, SETS_OFF = 0.95;
/** The node's way in a second, in shares of the screen's short side. */
const PACE = 0.42;
/** Nobody has touched the page for this long: the ink stands still until someone does. */
const REST_AFTER = 120_000;

const numbers = (color: string): Rgb => {
  const n = color[0] === "#" ? [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) : (/\(([^)]+)\)/.exec(color)?.[1].split(/[,\s]+/).slice(0, 3).map(Number) ?? [0, 0, 0]);
  return n.map((v) => v / 255) as unknown as Rgb;
};
const colorsOf = (look: Parameters<typeof themeOf>[0]): InkColors => {
  const { bg, ndSoft, ndInk } = themeOf(look, "page").c;
  return { paper: numbers(bg), soft: numbers(ndSoft), ink: numbers(ndInk) };
};

interface Touch {
  clientX: number;
  clientY: number;
}

/**
 * What plays it: the fluid, the node that goes round, and the finger. It fills the window (shared/scenes/behind.tsx),
 * so the places of fingers and words in the window are its own.
 */
function flow(canvas: HTMLCanvasElement, first: InkColors): (Fitted & { play: (on: boolean) => void; color: (c: InkColors) => void }) | null {
  let w = 0, h = 0, small = true;
  let fluid: Fluid | null = null;
  let raf = 0, last = 0, t = 0, angle = -Math.PI / 2, measured = 0, touched = performance.now(), wanted = true, colors = first;
  let before: Point | null = null, finger: Point | null = null, fingerWas: Point | null = null;
  let parts = partsNow(), dry: Box[] = [], ring = ringRound({ x: 0, y: 0, w: 1, h: 1 }, 1, 1), nodes: ReturnType<typeof openingNodes> = [];

  const place = () => {
    const { middle, words } = placesOf(parts);
    dry = words;
    ring = ringRound(middle ?? { x: 0, y: h * 0.2, w, h: h * 0.6 }, w, h);
  };
  const measure = () => {
    parts = partsNow();
    place();
    measured = performance.now();
  };
  const size = () => (small ? 9 : 13);
  const show = (r: number) => fluid?.draw(before && { ...before, r }, dry, small ? 30 : 72, small ? 0.12 : 0.05);
  const unit = () => Math.min(w, h);

  const opening = (dt: number) => {
    const share = Math.min(dt, DRAWN) / DRAWN;
    for (const n of nodes) {
      fluid!.drop(n, n.r * 0.8, 9 * share);
      fluid!.drop({ x: w / 2, y: h / 2 }, 5, 9 * share, n);
    }
  };
  const melt = (dt: number) =>
    nodes.forEach((n, i) => {
      const a = i * 2.4 + t * 9;
      fluid!.push(n, Math.cos(a) * unit() * 16 * dt, Math.sin(a) * unit() * 16 * dt, n.r * 1.1);
    });
  /** The node's place now, and the ink it leaves on the way there. */
  const go = (dt: number) => {
    angle += turnFor(ring, angle, unit() * PACE * dt);
    const at = onRing(ring, angle, 0.93 + 0.07 * Math.sin(angle * 0.37));
    if (before) {
      fluid!.drop(before, unit() * 0.034, 24 * dt, at);
      fluid!.push(at, (at.x - before.x) * 18, (at.y - before.y) * 18, unit() * 0.045);
    }
    before = at;
  };
  const stir = (dt: number) => {
    if (finger && fingerWas) {
      const vx = finger.x - fingerWas.x, vy = finger.y - fingerWas.y;
      if (vx || vy) {
        fluid!.drop(fingerWas, unit() * 0.02, 9 * dt, finger);
        fluid!.push(finger, vx * 22, vy * 22, unit() * 0.04);
      }
    }
    fingerWas = finger;
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const gap = now - last;
    // A screen faster than 90 pictures a second: every second one is enough.
    if (last && gap < 11) return;
    last = now;
    const dt = Math.min(gap / 1000, 1 / 30);
    if (t < DRAWN) opening(dt);
    else if (t > MELTS && t < MELTED) melt(dt);
    if (t > SETS_OFF) go(dt);
    stir(dt);
    // The words change (the demo accounts arrive, an error under a field, the other language, the keyboard).
    if (now - measured > 400) measure();
    fluid!.step(dt, t < MELTS);
    t += dt;
    show(Math.min(1, (t - SETS_OFF) * 3) * size());
    if (now - touched > REST_AFTER) rest();
  };
  const rest = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const play = () => {
    if (raf || !fluid || !wanted || document.hidden) return;
    last = performance.now() - 16;
    raf = requestAnimationFrame(frame);
  };
  const wake = () => {
    touched = performance.now();
    play();
  };
  const moved = (e: Touch) => {
    finger = { x: e.clientX, y: e.clientY };
    wake();
  };
  // A finger starts a new line where it lands.
  const down = (e: Touch) => {
    finger = fingerWas = null;
    moved(e);
  };
  const up = () => (finger = fingerWas = null);
  const seen = () => (document.hidden ? rest() : play());
  // The words went somewhere else over it. While it stands still nobody else looks whether there are new ones.
  const scrolled = () => {
    if (raf || performance.now() - measured < 400) place();
    else measure();
    if (!raf && w) show(size());
  };

  const heard = [["pointermove", moved], ["pointerdown", down], ["pointerup", up], ["pointercancel", up], ["input", wake], ["scroll", scrolled]] as const;
  fluid = createFluid(canvas, LIGHT);
  if (!fluid) return null;
  fluid.setColors(colors);
  for (const [type, l] of heard) window.addEventListener(type, l as never);
  document.addEventListener("visibilitychange", seen);

  return {
    fit(width, height, points) {
      const first = !w;
      [w, h] = [width, height];
      const large = Math.min(w, h) >= 600;
      if (large === small) fluid!.setQuality(large ? FULL : LIGHT);
      small = !large;
      fluid!.resize(w, h, points);
      if (first) nodes = openingNodes(w, h);
      measure();
      if (first) play();
      else if (!raf) show(size());
    },
    play(on) {
      wanted = on;
      if (on) {
        touched = performance.now();
        play();
      } else rest();
    },
    color(c) {
      colors = c;
      fluid!.setColors(c);
      if (!raf && w) show(size());
    },
    free() {
      rest();
      for (const [type, l] of heard) window.removeEventListener(type, l as never);
      document.removeEventListener("visibilitychange", seen);
      fluid!.destroy();
    },
  };
}

interface InkProps {
  playing: boolean;
  onMoving: (moving: boolean) => void;
}
/**
 * It is behind everything and never takes a touch. `onMoving` says whether it moves (else it is a still picture: less
 * motion was asked for, or the phone cannot draw it well), so that the page shows its stop button only when it has a use.
 */
export function Ink(props: InkProps) {
  return (
    <Behind>
      <InkBehind {...props} />
    </Behind>
  );
}
function InkBehind({ playing, onMoving }: InkProps) {
  const look = useLook(), { width: w, height: h } = useWindowDimensions();
  const [still, setStill] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches), [failed, setFailed] = useState(false);
  const flows = useRef<ReturnType<typeof flow>>(null), wanted = useRef(playing), on = useRef(look), slow = useRef(0);

  useEffect(() => {
    const asked = window.matchMedia("(prefers-reduced-motion: reduce)"), now = () => setStill(asked.matches);
    now();
    asked.addEventListener("change", now);
    return () => asked.removeEventListener("change", now);
  }, []);
  useEffect(() => {
    wanted.current = playing;
    flows.current?.play(playing);
  }, [playing]);
  // Another colour was chosen: the same ink in it.
  useEffect(() => {
    on.current = look;
    flows.current?.color(colorsOf(look));
  }, [look]);
  const quiet = still || failed;
  useEffect(() => onMoving(!quiet), [quiet, onMoving]);

  const make = useCallback((canvas: HTMLCanvasElement) => {
    flows.current = flow(canvas, colorsOf(on.current));
    if (!wanted.current) flows.current?.play(false);
    return flows.current;
  }, []);

  const { bg, ndSoft, ndInk } = themeOf(look, "page").c;
  const [middle, setMiddle] = useState<Box | null>(null);
  useEffect(() => {
    if (quiet) setMiddle(placesOf(partsNow()).middle);
  }, [quiet, w, h]);
  return (
    <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, { zIndex: -1, backgroundColor: bg }]}>
      {quiet ? (
        <StillInk middle={middle ?? { x: 0, y: h * 0.2, w, h: h * 0.6 }} w={w} h={h} soft={ndSoft} ink={ndInk} />
      ) : (
        <GlassPane
          style={StyleSheet.absoluteFill}
          make={make}
          points={2}
          onFail={() => setFailed(true)}
          // At its fewest points and still slow: a still picture is better than one that stutters.
          onPace={({ cost, share }) => cost !== undefined && (slow.current = cost > 45 && share < 0.55 ? slow.current + 1 : 0) > 4 && setFailed(true)}
        />
      )}
    </View>
  );
}
