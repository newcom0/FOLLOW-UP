// A tablet is held with the hand on its glass. To Android the finger that came first leads a list, so with part of the hand
// resting there the list followed the hand and shook, and the thumb moved nothing. Here, once two are on a list, it goes
// with the one that came last, and glides on when that one is lifted. One finger alone is the phone's own, as always.
import { useEffect, type ReactNode } from "react";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { cancelAnimation, ReduceMotion, scrollTo, useAnimatedReaction, useEvent, useSharedValue, withDecay, type AnimatedRef } from "react-native-reanimated";

/** Sooner than Android takes the touch for a list of its own (8). */
const SOON = 4;
interface Scrolled {
  contentOffset: { y: number };
  contentSize: { height: number };
  layoutMeasurement: { height: number };
}
/** A handler that is told of a list by its number (as the library's own useScrollOffset does it). */
type Told = { workletEventHandler: { registerForEvents(tag: number): void; unregisterFromEvents(tag: number): void } };

/** Around a list that goes down. `view`: the list itself; `from`: where it is at first. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a list of whatever kind
export function RestingHand({ view, from = 0, children }: { view: AnimatedRef<any>; from?: number; children: ReactNode }) {
  /** Where the list is, and the furthest it goes. */
  const at = useSharedValue({ y: from, most: Infinity });
  const heard = useEvent<Scrolled>(
    (e) => {
      "worklet";
      at.value = { y: e.contentOffset.y, most: Math.max(0, e.contentSize.height - e.layoutMeasurement.height) };
    },
    ["onScroll"],
  ) as unknown as Told;
  useEffect(
    () =>
      view.observe((tag) => {
        if (!tag) return;
        heard.workletEventHandler.registerForEvents(tag as number);
        return () => heard.workletEventHandler.unregisterFromEvents(tag as number);
      }),
    [view, heard],
  );

  /** Where it is to be; `led`: a finger leads it; `last`: that finger's last step, for how fast the list goes on. */
  const y = useSharedValue(from), led = useSharedValue(false), last = useSharedValue({ by: 0, t: 0, speed: 0 });
  useAnimatedReaction(
    () => y.value,
    (to, was) => {
      if (was !== null && to !== was) scrollTo(view, 0, to, false);
    },
  );
  const hand = usePanGesture({
    minPointers: 2,
    activeOffsetY: [-SOON, SOON],
    onTouchesDown: () => {
      "worklet";
      cancelAnimation(y);
    },
    onUpdate: (e) => {
      "worklet";
      const now = performance.now(), { by, t, speed } = last.value, step = led.value ? by - e.translationY : 0;
      // (The first step of a finger that has just come begins where the list is.)
      y.value = Math.min(at.value.most, Math.max(0, (led.value ? y.value : at.value.y) + step));
      last.value = { by: e.translationY, t: now, speed: led.value && now > t ? 0.6 * ((step / (now - t)) * 1000) + 0.4 * speed : 0 };
      led.value = true;
    },
    onTouchesUp: () => {
      "worklet";
      if (!led.value) return;
      led.value = false;
      const { t, speed } = last.value;
      // Held still before it was lifted: the list stays there.
      if (performance.now() - t < 80 && Math.abs(speed) > 60 && at.value.most < Infinity) y.value = withDecay({ velocity: speed, clamp: [0, at.value.most], reduceMotion: ReduceMotion.Never });
    },
    onFinalize: () => {
      "worklet";
      led.value = false;
    },
  });
  return <GestureDetector gesture={hand}>{children}</GestureDetector>;
}
