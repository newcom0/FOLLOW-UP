// A view that the graphics card draws (WebGL 2), for the website's scenes: `make` gets a canvas like the browser's
// (glass-gl.ts) and gives back what draws on it. Whoever draws does so in a frame of its own; what was drawn goes on the
// screen by itself.
//
// The card's view is lost whenever the app leaves the screen, and with it all that was made: `make` is then called again,
// with a new canvas. And no phone should be slower for a picture behind its pages: when the card needs too long for one,
// it is drawn with fewer points, and with more again when there is room.
import { GLView } from "expo-gl";
import { useEffect, useRef, useState } from "react";
import { AppState, PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { Fitted } from "./stage";
import { glassOf, type GlassCard, type Pace } from "./glass-gl";

export interface GlassPaneProps {
  /** Makes what draws, or null where the phone cannot; again each time the card was lost (the one before is freed first). */
  make: (canvas: HTMLCanvasElement) => Fitted | null;
  /** How many points for each point of the layout, on a phone with room for it. */
  points: number;
  style?: StyleProp<ViewStyle>;
  /** The phone has no such card, or it did not take the shaders: show something simpler. */
  onFail?: () => void;
  /** How it goes: for the tests, and for a scene that wants to draw less. `share`: so much of the points are drawn now. */
  onPace?: (p: Pace & { share: number }) => void;
  /** Always all of the points. */
  steady?: boolean;
  /** The first time it begins with so much of them, for a heavy scene; and the name under which the phone keeps how much was right. */
  start?: number;
  keep?: string;
  /** Much is being made just now (a new planet): the card's time says nothing about the pictures to come. */
  busy?: () => boolean;
}

/** The steps down, as a part of each side; a picture may take so many milliseconds of the card. */
const SHARES = [1, 0.85, 0.72, 0.6, 0.5], MOST = 24, ROOM = 15;

const KEPT = "p3.points.";
function begin({ start = 1, keep }: Pick<GlassPaneProps, "start" | "keep">) {
  const kept = keep ? Number(localStorage.getItem(KEPT + keep)) : 0;
  return Math.max(0, SHARES.findIndex((s) => s <= (kept || start) + 0.01));
}

/** Decides how many points there are, from how long the pictures take. */
function governor(at: number, change: () => void) {
  let slow = 0, good = 0, late = 0, rest = 6000, since = 0;
  // The last looks at the card's time, what it was before the last step down, and until when it stays as it is.
  let looks: number[] = [], before = 0, holds = 0;
  const move = (by: number, now: number) => {
    // Up and soon down again: it stays down longer the next time.
    if (by > 0) rest = now - since < 20_000 ? Math.min(120_000, rest * 2) : rest;
    at += by;
    [slow, good, late, since, looks] = [0, 0, 0, now, []];
    change();
  };
  return {
    share: () => SHARES[at],
    /** While much is being made (`busy`) one picture's time says little; only when it is late for seconds it gets fewer points. */
    told({ wait, cost }: Pace, busy: boolean) {
      const now = performance.now();
      // It begins to be late: what was seen before that is another story.
      if (wait > 14 && !late) looks = [];
      late = wait > 14 ? late + 1 : Math.max(0, late - 0.5);
      if (cost !== undefined) looks = [...looks.slice(-2), cost];
      if (cost !== undefined && !busy) {
        slow = cost > MOST ? slow + 1 : 0;
        const higher = at ? cost * (SHARES[at - 1] / SHARES[at]) ** 2 : 0;
        good = at && higher < ROOM ? good + 1 : 0;
      }
      if ((slow >= 3 || late >= (busy ? 40 : 10)) && at < SHARES.length - 1 && looks.length > 1 && now > holds) {
        // Did the last step help? If not, something else on the phone is slow, and a coarse picture would be for nothing.
        const mean = looks.reduce((sum, c) => sum + c, 0) / looks.length, helped = !before || mean < before * 0.88;
        before = helped ? mean : 0;
        if (!helped) holds = now + 60_000;
        move(helped ? 1 : -1, now);
      } else if (good >= 4 && now - since > rest) {
        before = 0;
        move(-1, now);
      }
    },
  };
}

export function GlassPane(props: GlassPaneProps) {
  const told = useRef(props);
  /** Another one: the view gets a new card. */
  const [view, setView] = useState(0);
  const [keeper] = useState(() => {
    let card: GlassCard | null = null, own: Fitted | null = null, w = 0, h = 0, points = 1, shown = 0, waits: ReturnType<typeof setTimeout> | undefined, tries = 0;
    const fit = () => {
      if (own && w > 0 && h > 0) own.fit(w, h, Math.min(PixelRatio.get(), points * (told.current.steady ? 1 : pace.share())));
    };
    const pace = governor(begin(props), () => {
      card?.fine(pace.share() > 0.7);
      if (told.current.keep) localStorage.setItem(KEPT + told.current.keep, String(pace.share()));
      fit();
    });
    const drop = () => {
      const was = own;
      own = null;
      card?.end();
      card = null;
      was?.free();
    };
    /** Mostly the phone brings a new card by itself when the view is seen again. When it does not, the view is made anew; but not for ever. */
    const look = () => {
      clearTimeout(waits);
      waits = setTimeout(() => {
        if (card || AppState.currentState !== "active") return;
        if (tries++ < 3) setView((n) => n + 1);
        else told.current.onFail?.();
      }, 700);
    };
    const lost = () => {
      drop();
      look();
    };
    const start = () => {
      if (!card || own || w <= 0 || h <= 0) return;
      card.size(Math.round(w * PixelRatio.get()), Math.round(h * PixelRatio.get()));
      own = told.current.make(card.canvas);
      if (own) fit();
      else told.current.onFail?.();
    };
    return {
      end() {
        clearTimeout(waits);
        drop();
      },
      card(gl: Parameters<typeof glassOf>[0]) {
        drop();
        shown = 0;
        card = glassOf(gl, (p) => {
          // A picture came: the views that were made in vain before this one count no more.
          tries = 0;
          // The first pictures are slow for everyone.
          if (shown++ > 20 && !told.current.steady) pace.told(p, !!told.current.busy?.());
          told.current.onPace?.({ ...p, share: pace.share() });
        }, lost);
        if (card) start();
        else told.current.onFail?.();
      },
      size(a: number, b: number) {
        if (a === w && b === h) return;
        [w, h] = [a, b];
        card?.size(Math.round(w * PixelRatio.get()), Math.round(h * PixelRatio.get()));
        if (own) fit();
        else start();
      },
      points(n: number) {
        if (n === points) return;
        points = n;
        fit();
      },
      /** Back on the screen: what was slow before says nothing now. */
      back() {
        shown = 0;
        if (!card) look();
      },
    };
  });
  useEffect(() => {
    told.current = props;
    keeper.points(props.points);
  });
  useEffect(() => {
    const heard = AppState.addEventListener("change", (s) => s === "active" && keeper.back());
    return () => {
      heard.remove();
      keeper.end();
    };
  }, [keeper]);
  return (
    <View style={props.style} pointerEvents="none" onLayout={(e) => keeper.size(e.nativeEvent.layout.width, e.nativeEvent.layout.height)}>
      <GLView key={view} style={StyleSheet.absoluteFill} onContextCreate={keeper.card} />
    </View>
  );
}
