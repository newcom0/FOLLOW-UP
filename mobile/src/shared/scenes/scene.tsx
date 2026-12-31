// The moving picture behind the pages of a world, on the phone. The scenes themselves are the website's own files; this
// plays them, as its scene.tsx does in a browser: what stands still is drawn once, what moves on every picture, both on
// the phone's canvas (shared/phone/canvas), and the light of Babylon, the city and the stars by the graphics card
// (./glass.tsx). What is different is what a phone needs: fewer pictures a second, only one scene at a time, and none
// while the app is not on the screen.
import { useCallback, useEffect, useRef, useState } from "react";
import { PixelRatio, StyleSheet, View, type HostInstance } from "react-native";
import type { SkImage } from "@shopify/react-native-skia";
import { useFmt } from "@/shared/lib/i18n";
import { onGlowColour } from "@/shared/lib/glow-colour";
import { isWorld, useLook, useStill, type World } from "@/shared/lib/look";
import { CanvasView, fontsReady, installCanvas, play, SurfaceView } from "@/shared/phone/canvas";
import type { PhoneCanvas } from "@/shared/phone/canvas/element";
import { Behind } from "./behind";
import { boxesAt } from "./boxes";
import { useScenesCovered } from "./cover";
import { GlassPane } from "./glass";
import { makePane, type PhonePane } from "./pane";
import type { Fitted, MakePainter, Painter, Point, Stage } from "./stage";

installCanvas();

/** Each world's scene, made only for the people who wear it. (The app has no planets: shared/lib/looks-here.ts.) */
const SCENES: Partial<Record<World, () => Promise<MakePainter>>> = {
  babylon: () => import("./babylon").then((m) => m.ready().then(() => m.babylon)),
  glow: () => import("./glow").then((m) => m.glow),
  christmas: () => import("./christmas").then((m) => m.christmas),
  halloween: () => import("./halloween").then((m) => m.halloween),
  iraq: () => import("./iraq").then((m) => m.iraq),
  // Its signs are written in the site's font; a phone has no room for them.
  cyberpunk: () => Promise.all([import("./cyberpunk"), Math.min(window.innerWidth, window.innerHeight) < 600 ? null : fontsReady([400, 700])]).then(([m]) => m.cyberpunk),
  noir: () => import("./noir").then((m) => m.noir),
  baghdad: () => import("./baghdad").then((m) => m.baghdad),
};
/** These ask for the graphics card. Its view is there a moment later than the page, and they wait for it. */
const CARD: readonly World[] = ["babylon", "glow", "cyberpunk", "noir", "baghdad"];
/** Of those, the ones whose city stands on a sheet of its own before the shader, as on the website; the others give theirs to it. */
const STILL: readonly World[] = ["noir"];
/** How many points the graphics card draws for each point of the layout. */
const SHARP: Record<Stage["place"], number> = { door: 1.25, map: 1, site: 0.8 };
/** Pictures a second: behind pages of words fewer are enough. The last ones are for a phone that is too slow. */
const PICTURES: Record<Stage["place"], readonly number[]> = { door: [30, 20, 15], map: [30, 20, 15], site: [22, 15, 12] };
/** Nobody has touched the page for this long: it stands still until someone does. */
const REST_AFTER = 120_000;
/** So many milliseconds of a picture may be ours, or the scene is asked to draw less. */
const OURS = 8;
/** A window whose edge is pulled has many sizes: the scene is made anew for the one it keeps for so long. */
const SIZED = 250;
/** The card makes its shader beside us, mostly in a second (the city of Baghdad is a long one); after this long it never will. */
const SHADER = 20_000;

/** How the scene goes, for the tests: our own time for a picture in milliseconds, and pictures a second. */
export interface SceneNumbers {
  own: number;
  /** What the graphics card held us up, on top of that. */
  card: number;
  most: number;
  fps: number;
  /** Of its making: the scene, and what stands still. */
  made: number;
  less: number;
}

/** All scenes that are here, the newest last: only that one plays, for it covers the others. */
const here: { front: (on: boolean) => void }[] = [];
const toFront = () => here.forEach((s, i) => s.front(i === here.length - 1));

/**
 * Nothing for a look that is only a colour. It fills its parent, behind everything in it, and never takes a touch. With
 * "reduce motion", or stopped by the person (`useStill`), it is one still picture. `onMoving` says whether it moves on this
 * phone, so a stop button shows only where it has a use.
 */
export function LookScene({ place, onMoving, onNumbers }: { place: Stage["place"]; onMoving?: (moving: boolean) => void; onNumbers?: (n: SceneNumbers) => void }) {
  const look = useLook(), { lang } = useFmt();
  if (!isWorld(look)) return null;
  // Another language turns the picture around, as a page that is loaded anew does.
  const scene = <Scene key={`${look}/${lang}`} world={look} place={place} onMoving={onMoving} onNumbers={onNumbers} />;
  // The sign-in page scrolls over it.
  return place === "door" ? <Behind>{scene}</Behind> : scene;
}

interface Layers {
  w: number;
  h: number;
  /** What stands still, as points; null when the graphics card draws under the rest. */
  behind: SkImage | null;
  over: HTMLCanvasElement;
  glass: boolean;
}

function Scene({ world, place, onMoving, onNumbers }: { world: World; place: Stage["place"]; onMoving?: (moving: boolean) => void; onNumbers?: (n: SceneNumbers) => void }) {
  const host = useRef<HostInstance>(null);
  const stopped = useStill();
  const [box, setBox] = useState({ w: 0, h: 0 }), sizing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(sizing.current), []);
  const sized = (w: number, h: number) => {
    clearTimeout(sizing.current);
    const next = () => setBox((b) => (b.w === w && b.h === h ? b : { w, h }));
    if (box.w) sizing.current = setTimeout(next, SIZED);
    else next();
  };
  const [layers, setLayers] = useState<Layers | null>(null);
  /** The graphics card's canvas while there is one; `none`: this phone cannot, and the scene draws something simpler. */
  const [glass, setGlass] = useState<HTMLCanvasElement | "none" | null>(CARD.includes(world) ? null : "none");
  /** Which view of the card this is: what a scene leaves behind is not used again, the next one gets a new view. */
  const [turn, setTurn] = useState(0);
  /** What draws on it, the size it was given last, the canvas that is used up, whether we gave up on it, and whether much is being made. */
  const card = useRef<{ pane: Fitted | null; size: [number, number, number]; used: HTMLCanvasElement | null; none: boolean; busy: () => boolean; end: () => void }>({ pane: null, size: [1, 1, 1], used: null, none: false, busy: () => false, end: () => {} });
  const control = useRef<{ play: (on: boolean) => void; cover: () => void } | null>(null);
  const wanted = useRef(!stopped), told = useRef({ onMoving, onNumbers });
  useEffect(() => {
    told.current = { onMoving, onNumbers };
  });
  useEffect(() => {
    wanted.current = !stopped;
    control.current?.play(!stopped);
  }, [stopped]);
  /** A window lies over the whole map: nobody sees this now. */
  const covered = useScenesCovered() && place === "map", hidden = useRef(covered);
  useEffect(() => {
    hidden.current = covered;
    control.current?.cover();
  }, [covered]);

  const makeGlass = useCallback((canvas: HTMLCanvasElement): Fitted => {
    const c = card.current;
    setGlass(canvas);
    return {
      fit(w, h, points) {
        c.size = [w, h, points];
        c.pane?.fit(w, h, points);
      },
      // The card was lost, or the view is going: what drew on it ends first.
      free() {
        c.end();
        setGlass((g) => (g === canvas ? null : g));
      },
    };
  }, []);
  const noGlass = useCallback(() => {
    card.current.none = true;
    setGlass("none");
  }, []);

  useEffect(() => {
    const { w, h } = box;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)"), c = card.current;
    if (!w || !h || !glass || glass === c.used) return;
    let gone = false;
    let end = () => {};

    const begin = (make: MakePainter) => {
      const small = Math.min(w, h) < 600, dpr = PixelRatio.get();
      const sheet = (points: number) => Object.assign(document.createElement("canvas"), { width: Math.round(w * points), height: Math.round(h * points) });
      // What stands still is as sharp as the screen: it is drawn only once.
      const still = Math.min(dpr, 3), k = Math.min(dpr, 2), behind = sheet(still), over = sheet(k);
      const under = behind.getContext("2d")!, g = over.getContext("2d")!;
      let slower = 0, less = 0;
      let t = 0, last = 0, measured = 0, touched = performance.now(), spare = 0, pace = 1, fair = 0, front = false, later = 0;
      // Slower since, and how long until it may try to be as fast as before.
      let since = 0, patience = 20_000;
      // Until then it stands still: the phone has no room for a moving picture.
      let tired = 0, stuck = 0;
      let player: ReturnType<typeof play> | null = null;
      let hand: (Point & { at: number }) | null = null;
      /** Where our box is in the window: fingers and the page's parts are counted from there. */
      const place0 = { x: 0, y: 0 };
      const found = () => host.current?.measureInWindow((x, y) => Object.assign(place0, { x: x || 0, y: y || 0 }));
      found();
      const numbers = { sum: 0, card: 0, most: 0, n: 0, since: 0, made: 0 };
      /** The card's shader, and how long it held us up in this picture: that is not our own drawing. */
      let shader: PhonePane | null = null, held = 0;
      const holding = <A extends unknown[]>(draws: (...a: A) => void) => (...a: A) => {
        const start = performance.now();
        draws(...a);
        held += performance.now() - start;
      };
      const born = performance.now();
      /** Not everything is there yet. */
      const waits = () => {
        if (!shader || shader.ready()) return !!painter.busy?.();
        if (performance.now() - born < SHADER) return true;
        noGlass();
        return false;
      };

      const picture = (dt: number) => {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, over.width, over.height);
        g.setTransform(k, 0, 0, k, 0, 0);
        painter.front(g, t, dt);
      };
      /** Standing still: one picture, and more of them while not everything is there. */
      const stand = () => {
        cancelAnimationFrame(later);
        if (player || gone) return;
        picture(0);
        if (waits()) later = requestAnimationFrame(stand);
      };
      const onCard = <T extends Fitted>(from: (canvas: HTMLCanvasElement) => T | null) => {
        if (glass === "none") return null;
        if (c.pane) return c.pane as T;
        const pane = from(glass);
        if (!pane) {
          // Asked in the middle of making: the page is drawn anew without it right after.
          queueMicrotask(noGlass);
          return null;
        }
        c.pane = pane;
        pane.fit(...c.size);
        return pane;
      };
      const from = performance.now();
      const painter: Painter = make({
        w, h, place, small, light: true, mirror: document.documentElement.dir === "rtl", hand: () => hand,
        find: (selector) => boxesAt(selector).map((b) => ({ ...b, x: b.x - place0.x, y: b.y - place0.y })),
        pane: (text) =>
          onCard((canvas) => {
            const made = makePane(canvas, text);
            return made && (shader = { ...made, draw: holding(made.draw), picture: holding(made.picture) });
          }),
        card: onCard, again: () => stand(),
      });
      c.busy = () => !!painter.busy?.();
      painter.measure?.();
      under.setTransform(still, 0, 0, still, 0, 0);
      painter.back(under);
      const image = (behind as unknown as PhoneCanvas).skia();
      numbers.made = performance.now() - from;

      /** Too slow: fewer pictures. (Fewer points would mean another surface: black at its edges for a moment.) */
      const ease = (now: number) => {
        // It was tried again too early: the next time comes later.
        if (now - since < 10_000) patience = Math.min(300_000, patience * 2);
        since = now;
        if (slower < PICTURES[place].length - 1) player?.pace(PICTURES[place][++slower]);
        else tire(now);
      };
      /** Not half of the least: it would only hold up the page. A touch a minute later tries again. */
      const tire = (now: number) => {
        tired = now + 60_000;
        rest();
      };
      const frame = (now: number) => {
        const gap = now - last, due = 1000 / PICTURES[place][slower];
        last = now;
        // How long a picture takes to be painted cannot be seen from here, but it holds up the next one.
        if (now > fair) {
          pace = pace * 0.96 + Math.min(4, gap / due) * 0.04;
          // Three a second at most: the phone stands still altogether, and no smaller step helps it.
          stuck = gap > 300 ? stuck + 1 : 0;
          if (stuck > 4) return tire(now);
          if (pace > (slower < PICTURES[place].length - 1 ? 1.45 : 2)) {
            ease(now);
            pace = 1;
            fair = now + 1500;
          } else if (slower && pace < 1.15 && now - since > patience) {
            // Only something else kept the phone busy for a while.
            player?.pace(PICTURES[place][--slower]);
            since = now;
            fair = now + 500;
          }
        }
        const dt = Math.min(gap / 1000, 0.05);
        t += dt;
        if (now - measured > 400) {
          measured = now;
          found();
          painter.measure?.();
          if (shader) waits();
        }
        const start = performance.now();
        held = 0;
        picture(dt);
        const own = performance.now() - start - held;
        // Too much for this phone (our own drawing time, whatever else it is doing): less of it.
        spare = spare * 0.95 + Math.min(own, OURS * 3) * 0.05;
        if (spare > OURS && less < 3 && now > fair) {
          less += 1;
          spare = 0;
          painter.less?.();
        }
        if (told.current.onNumbers) {
          numbers.sum += own;
          numbers.card += held;
          numbers.most = Math.max(numbers.most, own);
          numbers.n += 1;
          if (now - numbers.since > 2000) {
            told.current.onNumbers({ own: numbers.sum / numbers.n, card: numbers.card / numbers.n, most: numbers.most, fps: (numbers.n * 1000) / (now - numbers.since), made: numbers.made, less });
            Object.assign(numbers, { sum: 0, card: 0, most: 0, n: 0, since: now });
          }
        }
        if (now - touched > REST_AFTER) rest();
      };
      const rest = () => {
        player?.stop();
        player = null;
      };
      const go = (on: boolean) => {
        if (!on || !front || hidden.current) return rest();
        if (player || calm.matches || performance.now() < tired) return;
        cancelAnimationFrame(later);
        last = numbers.since = performance.now() - 16;
        stuck = 0;
        // While a page is still starting, everything is slow for a moment: no judging before this time.
        fair = last + 2500;
        pace = 1;
        player = play(frame, PICTURES[place][slower]);
      };
      const wake = () => {
        touched = performance.now();
        if (wanted.current) go(true);
      };
      const at = (e: PointerEvent) => ({ x: e.clientX - place0.x, y: e.clientY - place0.y });
      const moved = (e: PointerEvent) => {
        const now = { ...at(e), at: e.timeStamp }, gap = hand ? (now.at - hand.at) / 1000 : 0;
        if (player && hand && gap > 0 && gap < 0.25) painter.stir?.(now, (now.x - hand.x) / gap, (now.y - hand.y) / gap);
        hand = now;
        wake();
      };
      const pressed = (e: PointerEvent) => {
        hand = null;
        if (player) painter.press?.(at(e));
        wake();
      };
      const left = () => void (hand = null);
      const typed = () => {
        if (player) painter.press?.(null);
        wake();
      };
      let settles: ReturnType<typeof setTimeout> | undefined;
      const settled = () => {
        if (player) return;
        painter.measure?.();
        stand();
      };
      const scrolled = () => {
        // The next picture looks where everything is now: once for each picture, however often the page says that it moves.
        measured = 0;
        clearTimeout(settles);
        // Each picture would hold up a slow phone while the page moves: one, when it has come to rest.
        if (performance.now() < tired) settles = setTimeout(settled, 250);
        else settled();
      };
      const seen = () => {
        // Back in the app: the time away is no slow picture.
        last = performance.now();
        fair = last + 1500;
        touched = last;
      };

      // Standing still it is the picture of a later moment, when everything is there.
      if (calm.matches || !wanted.current) {
        t = 30;
        painter.front(g, 0, 0);
      }
      stand();
      setLayers({ w, h, behind: image, over, glass: !!c.pane });
      // The colour of the glowing dashboard was changed: what moves has it in its next picture, what stands still is drawn again.
      const recoloured = onGlowColour(() => {
        if (!c.pane) start();
        else if (!player) stand();
      });
      const me = { front: (on: boolean) => ((front = on), go(on && wanted.current)) };
      here.push(me);
      toFront();
      control.current = {
        play(on) {
          tired = 0;
          go(on);
        },
        cover: () => go(wanted.current),
      };
      told.current.onMoving?.(!calm.matches);
      const heard = [["pointermove", moved], ["pointerdown", pressed], ["pointerup", left], ["pointercancel", left], ["keydown", typed], ["input", typed], ["scroll", scrolled]] as [string, (e: Event) => void][];
      for (const [type, l] of heard) window.addEventListener(type, l);
      document.addEventListener("visibilitychange", seen);
      let over_ = false;
      end = c.end = () => {
        if (over_) return;
        over_ = true;
        rest();
        cancelAnimationFrame(later);
        clearTimeout(settles);
        recoloured();
        painter.end?.();
        c.pane?.free();
        c.pane = null;
        c.busy = () => false;
        control.current = null;
        here.splice(here.indexOf(me), 1);
        toFront();
        for (const [type, l] of heard) window.removeEventListener(type, l);
        document.removeEventListener("visibilitychange", seen);
        for (const canvas of [behind, over]) (canvas as unknown as PhoneCanvas).free();
      };
    };

    /** Ends it while we stay: true when it goes on with a new view of the card. */
    const finish = () => {
      const had = !!c.pane;
      end();
      if (!had || c.none || glass === "none") return false;
      c.used = glass;
      setGlass(null);
      setTurn((n) => n + 1);
      return true;
    };
    const start = () =>
      void SCENES[world]?.().then((make) => {
        if (!gone && !finish()) begin(make);
      });
    start();
    calm.addEventListener("change", start);
    return () => {
      gone = true;
      calm.removeEventListener("change", start);
      finish();
      told.current.onMoving?.(false);
    };
  }, [world, place, box, glass, noGlass]);

  return (
    <View
      ref={host}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.scene}
      onLayout={(e) => sized(e.nativeEvent.layout.width, e.nativeEvent.layout.height)}
    >
      {CARD.includes(world) && glass !== "none" && <GlassPane key={turn} style={StyleSheet.absoluteFill} points={SHARP[place]} start={world === "baghdad" ? 0.72 : 1} keep={`${world}/${place}`} busy={() => card.current.busy()} make={makeGlass} onFail={noGlass} />}
      {layers && (layers.glass ? <CanvasView canvas={layers.over} under={STILL.includes(world) ? layers.behind : null} w={layers.w} h={layers.h} style={StyleSheet.absoluteFill} /> : <SurfaceView canvas={layers.over} under={layers.behind} w={layers.w} h={layers.h} />)}
    </View>
  );
}
const styles = StyleSheet.create({ scene: { ...StyleSheet.absoluteFill, zIndex: -1, overflow: "hidden" } });
