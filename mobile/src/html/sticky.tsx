// `position: sticky`: a heading that stays at the top while its list goes by, a bar with "Save" that stays in sight, the
// first column of a timeline. What scrolls says where it is on the phone's own thread, and what sticks moves with it
// there: nothing is drawn again, and it never comes a moment late.
//
// Who scrolls gives a <Scrolls>: ./element.tsx for the website's own boxes, the windows and pages of the app for theirs.
import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, makeMutable, type SharedValue } from "react-native-reanimated";
import type { Style } from "./css/compute";

type Box = { measureLayout(from: unknown, ok: (x: number, y: number, w: number, h: number) => void, no?: () => void): void; parentElement?: unknown };
export interface Scrolls {
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** How much of it is seen. */
  w: SharedValue<number>;
  h: SharedValue<number>;
  /** What moves in it. */
  content: () => unknown;
  /** Something in it sticks: until the answer is called. */
  join: () => () => void;
  /** To hear when its size, or the size of what is in it, changed. */
  laid: Set<() => void>;
}
export const ScrollsCtx = createContext<Scrolls | null>(null);

/** For who scrolls. `many`: how many things stick in it now. */
export function useScrolls(content: () => unknown): { scrolls: Scrolls; many: number } {
  const [many, setMany] = useState(0), ask = useRef(content);
  useEffect(() => {
    ask.current = content;
  });
  const scrolls = useMemo<Scrolls>(() => {
    // (Made when something sticks: most lists have nothing of the kind.)
    let own: Record<"x" | "y" | "w" | "h", SharedValue<number>> | null = null;
    const get = () => (own ??= { x: makeMutable(0), y: makeMutable(0), w: makeMutable(0), h: makeMutable(0) });
    return {
      get x() { return get().x; },
      get y() { return get().y; },
      get w() { return get().w; },
      get h() { return get().h; },
      content: () => ask.current(),
      laid: new Set(),
      join: () => (setMany((n) => n + 1), () => setMany((n) => n - 1)),
    };
  }, []);
  return { scrolls, many };
}
interface ScrollView {
  getInnerViewRef?(): unknown;
  __nativeTag?: number;
  getNativeScrollRef?(): unknown;
}
/** Tells the place of a scroll view to `scrolls`, as long as it is there. */
export function Follow({ of, scrolls, way, less = 0 }: { of: () => ScrollView | null; scrolls: Scrolls; way: "x" | "y"; /** What of its end is not seen now: a window that is not pulled up. */ less?: number }) {
  const { x, y, w, h } = scrolls;
  const heard = useAnimatedScrollHandler(
    (e) => {
      if (way === "x") {
        x.value = e.contentOffset.x;
        w.value = e.layoutMeasurement.width;
      } else {
        y.value = e.contentOffset.y;
        h.value = e.layoutMeasurement.height - less;
      }
    },
    [x, y, w, h, way, less],
  ) as unknown as { workletEventHandler: { registerForEvents(tag: number): void; unregisterFromEvents(tag: number): void } };
  const ask = useRef(of);
  useEffect(() => {
    ask.current = of;
  });
  useEffect(() => {
    const el = ask.current(), tag = el?.__nativeTag ?? (el?.getNativeScrollRef?.() as { __nativeTag?: number } | null | undefined)?.__nativeTag;
    if (!el || !tag) return;
    const now = el as unknown as { scrollTop: number; scrollLeft: number; clientWidth: number; clientHeight: number; getBoundingClientRect(): { width: number; height: number } };
    const size = () => {
      const r = now.getBoundingClientRect();
      if (way === "x") w.value = r.width;
      else h.value = r.height - less;
    };
    size();
    scrolls.laid.add(size);
    heard.workletEventHandler.registerForEvents(tag);
    return () => {
      scrolls.laid.delete(size);
      heard.workletEventHandler.unregisterFromEvents(tag);
    };
  }, [heard, scrolls, way, w, h, less]);
  return null;
}

export interface Sides {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}
/** What moves it: a style for its Animated view, and what it listens to. */
export function useSticky({ top, bottom, left, right }: Sides) {
  const scrolls = use(ScrollsCtx), me = useRef<Box | null>(null);
  const at = useSharedValue<{ x: number; y: number; w: number; h: number; from: number; to: number; start: number; end: number } | null>(null);
  const measure = useMemo(
    () => () => {
      const el = me.current, from = scrolls?.content();
      if (!el || !from) return;
      el.measureLayout(from, (x, y, w, h) => {
        const up = el.parentElement as Box | null;
        // It never leaves the box it stands in.
        const put = (px: number, py: number, pw: number, ph: number) => {
          const was = at.value, now = { x, y, w, h, from: py, to: py + ph, start: px, end: px + pw };
          if (!was || (Object.keys(now) as (keyof typeof now)[]).some((k) => Math.abs(was[k] - now[k]) > 0.4)) at.value = now;
        };
        if (up?.measureLayout) up.measureLayout(from, put, () => put(x, y, w, h));
        else put(x, y, w, h);
      });
    },
    [scrolls, at],
  );
  useEffect(() => {
    if (!scrolls) return;
    const leave = scrolls.join();
    scrolls.laid.add(measure);
    measure();
    return () => {
      scrolls.laid.delete(measure);
      leave();
    };
  }, [scrolls, measure]);
  const x = scrolls?.x, y = scrolls?.y, wide = scrolls?.w, high = scrolls?.h;
  const style = useAnimatedStyle(() => {
    const m = at.value;
    if (!m || !x || !y || !wide || !high) return { transform: [{ translateX: 0 }, { translateY: 0 }] };
    let dx = 0, dy = 0;
    if (top !== undefined) dy = Math.min(Math.max(0, y.value + top - m.y), Math.max(0, m.to - m.y - m.h));
    if (bottom !== undefined && high.value) dy = Math.max(Math.min(0, y.value + high.value - bottom - m.y - m.h), Math.min(0, m.from - m.y));
    if (left !== undefined) dx = Math.min(Math.max(0, x.value + left - m.x), Math.max(0, m.end - m.x - m.w));
    if (right !== undefined && wide.value) dx = Math.max(Math.min(0, x.value + wide.value - right - m.x - m.w), Math.min(0, m.start - m.x));
    return { transform: [{ translateX: dx }, { translateY: dy }] };
  }, [top, bottom, left, right, x, y, wide, high]);
  return { style: style as unknown as Style, me, measure };
}

/** A part of the app's own that scrolls (a page, a window), with the website's things in it that stick. */
export function Sticks({ of, less, children }: { of: () => ScrollView | null; less?: number; children: ReactNode }) {
  const { scrolls, many } = useScrolls(() => of()?.getInnerViewRef?.());
  return (
    <ScrollsCtx value={scrolls}>
      {children}
      {many > 0 && <Follow of={of} scrolls={scrolls} way="y" less={less} />}
    </ScrollsCtx>
  );
}
