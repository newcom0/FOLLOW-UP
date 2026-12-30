// A window that comes up from the bottom. <Panel> is the sheet itself: what moves, where it stops, how the hand moves it,
// and how it makes room for the keyboard. <Sheet> puts one in a window of the phone's own, over everything, on a quiet
// page (Dialog, the pickers); the map puts one straight on itself (nodes/map-window.tsx).
//
// A panel is always as high as it can ever be, and only slides: what is too much of it is under the end of the screen, and
// its foot slides the other way to stay in sight. So nothing in it is laid out again while it moves.
import { useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, memo, type ContextType, type ReactElement, type ReactNode, type Ref } from "react";
import { Dimensions, FlatList, Keyboard, Modal, Pressable, StyleSheet, useWindowDimensions, View, type FlatListProps, type GestureResponderEvent, type HostInstance, type LayoutChangeEvent, type ListRenderItem, type NativeSyntheticEvent } from "react-native";
import { GestureDetector, GestureHandlerRootView, useNativeGesture, usePanGesture, useSimultaneousGestures } from "react-native-gesture-handler";
import Animated, { cancelAnimation, Easing, interpolate, ReduceMotion, useAnimatedProps, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { initialWindowMetrics, SafeAreaInsetsContext } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { boxHere, HereCtx, Over, Sticks } from "@/html";
import { PlaceContext, useOnTop, usePlace } from "@/shared/phone/address";
import { backIn } from "@/shared/phone/back";
import { useKeyboard } from "@/shared/phone/keyboard";
import { LayerHost, topLayer, useLayer } from "@/shared/phone/layers";
import { pick, warn } from "@/shared/phone/haptics";
import { RestingHand } from "@/shared/phone/resting-hand";
import { useFmt } from "@/shared/lib/i18n";
import { useLook } from "@/shared/lib/look";
import { fade, Paper, themeOf } from "@/shared/theme/theme";
import { ToastHost } from "./toast";
import { edgeOf, WindowFrame } from "./window-frame";

/** Only its title in sight, open, or as high as the screen lets it. */
export type Stop = "low" | "open" | "full";
export interface PanelHandle {
  /** Down and away, then `then`. */
  close: (then: () => void) => void;
  /** Up again to its stop: closing it was refused. */
  rise: () => void;
}
export interface PanelList<T> {
  data: readonly T[];
  row: ListRenderItem<T>;
  keyOf: (item: T, i: number) => string;
  /** The height of each row, so that it can open at any of them. */
  high: (i: number) => { length: number; offset: number };
  /** The row to open at. */
  at?: number;
}

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Up and into place: quick, with the least bit of a swing. (Less motion is looked after here, not by the package.) */
const SPRING = { mass: 1, stiffness: 330, damping: 33, reduceMotion: ReduceMotion.Never } as const;
const KEYS = { duration: 240, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never } as const;

/** The phone's own edges (the clock, the line at the bottom), also where nobody gave them. */
export const useEdges = () => useContext(SafeAreaInsetsContext) ?? initialWindowMetrics?.insets ?? { top: 0, bottom: 0, left: 0, right: 0 };

const same = (a: number, b: number) => Math.abs(a - b) < 0.6;
/** Pulled further than it goes, it follows less and less. */
function rubber(by: number) {
  "worklet";
  return 70 * (1 - 1 / (by / 130 + 1));
}

/** What is no higher than this is a row: a label with its value, a button, two or three lines of words. */
const ROW = 76;
/** The end of the lowest row that a line across the screen at `at` goes through; 0: it cuts none. */
function rowAt(el: Element, at: number): number {
  let end = 0;
  for (const part of Array.from(el.children)) {
    const { top, bottom } = part.getBoundingClientRect();
    if (top < at - 1 && bottom > at + 1) end = Math.max(end, bottom - top <= ROW ? bottom : rowAt(part, at));
  }
  return end;
}
/** How much further down than `end` a window has to go so that it cuts no row of what is in it. */
function toRow(content: Element, end: number): number {
  const line = content.getBoundingClientRect().top + end;
  let at = line;
  // (The end of one row may lie in a longer one beside it.)
  for (let i = 0; i < 3; i++) at = Math.max(at, rowAt(content, at));
  return at === line ? 0 : at - line + (rowAt(content, at + 8) ? 0 : 8);
}

export interface PanelProps<T = never> {
  ref?: Ref<PanelHandle>;
  /** The height of the place it is in, and how much of its bottom is under another part of the app (then the phone's edge is not its own). */
  room: number;
  width: number;
  /** Kept free over it. */
  gap: number;
  inset: number;
  /** Covered by the keyboard, from the bottom of its place. */
  keys: number;
  stop: Stop;
  onStop?: (stop: Stop) => void;
  /** Its stops besides "open". */
  low?: boolean;
  full?: boolean;
  /** Open, it takes this part of its room at the most. */
  most?: number;
  /** As high as that, whatever is in it. */
  tall?: boolean;
  /** Pulling it down does not close it: it comes back and `onRefuse` runs. */
  guard?: boolean;
  onRefuse?: () => void;
  /** It was pulled down and is gone. */
  onDown: () => void;
  /** Its title: all that is in sight when it is low. */
  head: ReactNode;
  /** Under the title, not scrolled: what it is, its tabs. */
  top?: ReactNode;
  foot?: ReactNode;
  hasFoot: boolean;
  /** The space round the content. */
  pad: { side: number; top: number; bottom: number };
  /** The content fills it and scrolls itself. */
  bare?: boolean;
  list?: PanelList<T>;
  /** What is in it always fits and does not scroll. */
  steady?: boolean;
  /** Only its title is pulled: what is in it is moved by the finger itself (wheels). */
  headOnly?: boolean;
  /** A page and not a sheet: it takes its whole place, stands still under the finger, and comes from this side (1: the right, -1: the left, 0: it is there at once). */
  from?: 1 | 0 | -1;
  /** Pulled from its edge back to that side (a page): it goes, as if its "back" had been pressed. */
  onAside?: () => void;
  /** 0: down, 1: up. */
  shown?: SharedValue<number>;
  /** How much of its place it takes where it stands now. */
  onRest?: (high: number) => void;
  children?: ReactNode;
}

const NO_EDGE = { top: 0, side: 0 };
/** So near its edge the finger takes a page itself; pulled so much of its width, or thrown so fast, it goes. */
export const ASIDE = { edge: 30, part: 0.3, speed: 650 };
const AnimatedList = Animated.createAnimatedComponent(FlatList) as unknown as <T>(p: FlatListProps<T> & { animatedProps?: object }) => ReactElement;

export function Panel<T = never>(p: PanelProps<T>) {
  const { room, gap, inset, keys, stop, most = 1, tall, bare, list, pad, hasFoot, guard = false } = p;
  const theme = themeOf(useLook(), "window");
  const whole = p.from !== undefined, edge = whole ? NO_EDGE : edgeOf(theme);
  const [size, setSize] = useState({ head: 0, top: 0, body: 0, foot: 0 });
  const measure = (k: keyof typeof size) => (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setSize((s) => (same(s[k], h) ? s : { ...s, [k]: h }));
  };

  /* ── Where it stops ── */
  const high = Math.max(0, room - gap);
  const listHigh = list ? (list.data.length ? list.high(list.data.length - 1).offset + list.high(list.data.length - 1).length : 0) + pad.top + pad.bottom : 0;
  const bodyHigh = list ? listHigh : size.body;
  const above = edge.top + size.head + size.top;
  const own = above + bodyHigh + size.foot + (hasFoot ? 0 : inset);
  const ready = room > 0 && size.head > 0 && (bare || tall || bodyHigh > 0);
  const first = Math.min(tall || bare ? high : own, Math.min(high, most * room));
  // With a higher stop over it, it does not end in the middle of a row: a name whose value is under the edge reads as a
  // mistake. The phone's three buttons at its foot cover a row too, its thin line does not. (Not while somebody writes:
  // then the keyboard says how high it is.)
  const content = useRef<HostInstance>(null);
  const [more, setMore] = useState(0);
  const cut = p.full && !tall && !bare && !list && size.body > 0 && own > first ? first - above - size.foot - (hasFoot || inset < 40 ? 0 : inset) : 0;
  useLayoutEffect(() => {
    if (!keys) setMore(cut > 0 && content.current ? toRow(content.current as unknown as Element, cut) : 0);
  }, [cut, size.body, keys]);
  const opened = cut > 0 ? Math.min(first + more, own, high) : first;
  const canFull = !!p.full && (bare || tall || own > opened + 8);
  // The keyboard takes its part of the room; then the edge of the phone is under the keyboard.
  const end = keys > 0 ? room - keys + inset : room;
  const openY = Math.max(gap, end - (bare && keys > 0 ? high : opened));
  const fullY = Math.max(gap, end - (bare || tall ? high : Math.min(own, high)));
  const lowY = room - (edge.top + size.head + inset);
  const at = stop === "full" && !canFull ? "open" : stop;
  const rest = at === "low" ? lowY : at === "full" ? fullY : openY;
  const seenY = at === "full" ? fullY : openY;
  /** What of it is under the end of the screen (or the keyboard) where it stands now. */
  const under = ready ? Math.max(0, seenY + high - end) : 0;

  const y = useSharedValue(room || Dimensions.get("window").height);
  const floor = useSharedValue(0);
  const bottom = useSharedValue(end);
  const held = useSharedValue(false);
  const going = useSharedValue(false);
  const scrolled = useSharedValue(0);
  const locked = useSharedValue(false);
  const start = useSharedValue(0);
  const from = useSharedValue(0);
  const speed = useSharedValue({ v: 0, at: 0 });
  const place = useSharedValue({ low: 0, open: 0, full: 0, top: 0, down: 0, canLow: false, canFull: false, guard: false, at: "open" as Stop, calm: false });
  const up = useRef(false);

  useLayoutEffect(() => {
    if (!ready) return;
    const calm = still();
    place.value = { low: lowY, open: openY, full: fullY, top: canFull ? fullY : openY, down: room + 12, canLow: !!p.low, canFull, guard, at, calm };
    if (!up.current) {
      up.current = true;
      y.value = p.from === 0 ? openY : room;
      floor.value = openY;
      bottom.value = end;
    }
    const go = (v: SharedValue<number>, to: number) => (v.value = calm ? to : withSpring(to, SPRING));
    bottom.value = calm ? end : withTiming(end, KEYS);
    go(floor, openY);
    if (going.value || held.value) return;
    go(y, rest);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shared values stay the same
  }, [ready, room, lowY, openY, fullY, rest, end, canFull, guard, at, p.low]);

  const { onRest } = p;
  useEffect(() => {
    if (ready) onRest?.(Math.round(room - rest));
  }, [ready, onRest, room, rest]);

  const rise = useCallback(() => {
    going.value = false;
    const { at, calm, ...to } = place.value;
    y.value = calm ? to[at] : withSpring(to[at], SPRING);
  }, [going, place, y]);
  useImperativeHandle(p.ref, () => ({
    close: (then) => {
      Keyboard.dismiss();
      going.value = true;
      const { down, calm } = place.value;
      if (calm || !up.current) return then();
      y.value = withTiming(down, { duration: 190, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.Never }, (done) => {
        "worklet";
        if (done) scheduleOnRN(then);
      });
    },
    rise,
  }));

  /* ── The hand ── */
  const stopped = (to: Stop) => {
    if (to !== stop) {
      pick();
      p.onStop?.(to);
    }
  };
  const refused = () => {
    warn();
    p.onRefuse?.();
  };
  const down = () => {
    Keyboard.dismiss();
    p.onDown();
  };
  const take = (t: number) => {
    "worklet";
    cancelAnimation(y);
    held.value = true;
    start.value = y.value;
    from.value = t;
  };
  const pull = (t: number, v: number) => {
    "worklet";
    speed.value = { v, at: Date.now() };
    const { top, low, open, canLow, guard } = place.value;
    const to = start.value + t - from.value;
    const last = canLow ? low : open;
    y.value = to < top ? top - rubber(top - to) : guard && to > last ? last + rubber(to - last) : to;
  };
  const letGo = (said: number, canceled: boolean) => {
    "worklet";
    if (!held.value) return;
    // Some releases say "not moving" right after a quick pull: then how fast it was a moment ago counts.
    const v = said || (Date.now() - speed.value.at < 60 ? speed.value.v : 0);
    held.value = false;
    locked.value = false;
    const { top, low, open, full, down: gone, canLow, canFull, guard, at, calm } = place.value;
    const now = y.value, land = canceled ? now : now + v * 0.13;
    const stops: { name: Stop; y: number }[] = [{ name: "open", y: open }];
    if (canLow) stops.push({ name: "low", y: low });
    if (canFull) stops.push({ name: "full", y: full });
    const last = canLow ? low : open;
    // Away: from its lowest stop, pulled a good part of what is in sight, or thrown. Higher up it only goes to the next stop.
    const away = canLow ? now > low + 26 || (at === "low" && land > low + 46) : land > last + Math.min(190, Math.max(70, (gone - last) * 0.38));
    if (!canceled && away && !guard) {
      going.value = true;
      const left = Math.max(0, gone - now);
      const time = calm ? 0 : Math.min(230, Math.max(90, (left / Math.max(v, 1300)) * 1000));
      y.value = withTiming(gone, { duration: time, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.Never }, (done) => {
        "worklet";
        if (done) scheduleOnRN(down);
      });
      return;
    }
    if (!canceled && away) scheduleOnRN(refused);
    let to = stops[0];
    for (const s of stops) if (Math.abs(s.y - land) < Math.abs(to.y - land)) to = s;
    y.value = calm ? to.y : withSpring(Math.max(top, to.y), { ...SPRING, velocity: v });
    scheduleOnRN(stopped, to.name);
  };

  const headPull = usePanGesture({
    enabled: !whole,
    activeOffsetY: [-8, 8],
    failOffsetX: [-18, 18],
    onActivate: (e) => {
      "worklet";
      take(e.translationY);
    },
    onUpdate: (e) => {
      "worklet";
      pull(e.translationY, e.velocityY);
    },
    onDeactivate: (e) => {
      "worklet";
      letGo(e.velocityY, e.canceled);
    },
    onFinalize: () => {
      "worklet";
      letGo(0, true);
    },
  });
  // In the content the hand scrolls; at its very top, going on down, it takes the whole window.
  const native = useNativeGesture({});
  const bodyPull = usePanGesture({
    enabled: !p.headOnly && !bare && !whole,
    activeOffsetY: 10,
    failOffsetX: [-14, 14],
    simultaneousWith: native,
    onUpdate: (e) => {
      "worklet";
      if (!held.value) {
        if (scrolled.value > 0.5 || e.velocityY <= 0) return;
        locked.value = true;
        take(e.translationY);
      }
      pull(e.translationY, e.velocityY);
    },
    onDeactivate: (e) => {
      "worklet";
      letGo(e.velocityY, e.canceled);
    },
    onFinalize: () => {
      "worklet";
      letGo(0, true);
    },
  });
  const bodyHand = useSimultaneousGestures(bodyPull, native);
  // A page is pulled aside from its edge, and the one it was opened from is seen under it on the way.
  const { from: comes = 0, width: wide, onAside } = p, way = comes || 1;
  const aside = usePanGesture({
    enabled: whole && comes !== 0 && !!onAside,
    hitSlop: way > 0 ? { left: 0, width: ASIDE.edge } : { right: 0, width: ASIDE.edge },
    activeOffsetX: way * 12,
    failOffsetY: [-14, 14],
    onActivate: () => {
      "worklet";
      cancelAnimation(y);
      held.value = true;
      scheduleOnRN(Keyboard.dismiss);
    },
    onUpdate: (e) => {
      "worklet";
      if (held.value) y.value = (Math.max(0, e.translationX * way) / Math.max(1, wide)) * room;
    },
    onDeactivate: (e) => {
      "worklet";
      if (!held.value) return;
      held.value = false;
      if (!e.canceled && (e.translationX * way > wide * ASIDE.part || e.velocityX * way > ASIDE.speed)) return scheduleOnRN(onAside!);
      y.value = place.value.calm ? place.value.open : withSpring(place.value.open, SPRING);
    },
    onFinalize: () => {
      "worklet";
      if (!held.value) return;
      held.value = false;
      y.value = withSpring(place.value.open, SPRING);
    },
  });
  const onScroll = useAnimatedScrollHandler((e) => {
    scrolled.value = e.contentOffset.y;
  });
  const lock = useAnimatedProps(() => ({ scrollEnabled: !locked.value }));

  /* ── The line that is written in stays in sight ── */
  const view = useAnimatedRef<Animated.ScrollView>();
  const line = useRef<HostInstance | null>(null);
  // Its box as it was when last looked at, and how far down in which box the finger was put.
  const box = useRef<{ top: number; h: number } | null>(null), finger = useRef<{ el: unknown; y: number } | null>(null);
  const seen = high - above - size.foot - under;
  const reveal = () => {
    const el = line.current;
    if (!el || !content.current || bare || list || seen <= 0) return;
    el.measureLayout(
      content.current,
      (_x, top, _w, h) => {
        const now = scrolled.value, was = box.current, spot = finger.current?.el === el ? finger.current : null;
        const begins = top - 14, ends = top + h + 18 - seen;
        // How far its end went down since: a new line in it, or something more over it.
        const by = was ? top + h - was.top - was.h : 0, grew = !same(by, 0);
        if (was && spot) spot.y += h - was.h;
        box.current = { top, h };
        let to = begins < now ? begins : ends > now ? ends : now;
        // A box grows with its text, and one with a long text is higher than what is in sight. Then not its beginning but
        // the line in it counts: first where the finger was put, and while the text grows it stays where it is.
        if (h + 28 > seen) {
          if (grew) to = now + by;
          else to = spot ? Math.min(top + spot.y - 40, Math.max(top + spot.y + 44 - seen, now)) : now;
          to = Math.min(ends, Math.max(begins, to));
        }
        if (!same(to, now)) view.current?.scrollTo({ y: Math.max(0, to), animated: !grew && !still() });
      },
      () => {},
    );
  };
  const show = useRef(reveal);
  useEffect(() => {
    show.current = reveal;
  });
  // When the room under it changed (the keyboard came), once that has been laid out.
  useEffect(() => {
    if (!keys) return;
    const t = setTimeout(() => show.current(), 60);
    return () => clearTimeout(t);
  }, [keys, seen]);
  const onFocus = (e: NativeSyntheticEvent<unknown>) => {
    line.current = e.target as unknown as HostInstance;
    if (keys) setTimeout(() => show.current(), 30);
  };
  const onBlur = () => void (line.current = box.current = null);
  const onTouchStart = (e: GestureResponderEvent) => void (finger.current = { el: e.target, y: e.nativeEvent.locationY });

  /* ── What is drawn ── */
  const slide = useAnimatedStyle(() => ({ transform: [whole ? { translateX: (comes * wide * y.value) / Math.max(1, room) } : { translateY: y.value }] }));
  const { shown } = p;
  useAnimatedReaction(
    () => (floor.value ? Math.min(1, Math.max(0, (room - y.value) / Math.max(1, room - floor.value))) : 0),
    (part) => {
      if (shown) shown.value = part;
    },
  );
  const dim = useAnimatedStyle(() => {
    const { low, open, canLow } = place.value;
    return { opacity: canLow && low > open ? interpolate(y.value, [low - Math.min(90, (low - open) * 0.5), low], [1, 0], "clamp") : 1 };
  });
  const stay = useAnimatedStyle(() => ({ transform: [{ translateY: Math.min(0, bottom.value - high - Math.min(y.value, floor.value || y.value)) }] }));
  const hidden = at === "low";
  const space = under + (hasFoot ? 0 : inset);
  const padding = { paddingHorizontal: pad.side, paddingTop: pad.top, paddingBottom: pad.bottom };
  const after = <View style={{ height: Math.max(0, space - 1) }} />;
  const bar = { bottom: under + 6, top: 2, right: 1 };

  const drawn = (
    <Animated.View style={[styles.panel, { height: high }, slide]}>
      {whole ? <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.c.card }]} /> : <WindowFrame theme={theme} width={p.width} height={high} />}
      <View style={{ flex: 1, marginTop: edge.top, marginHorizontal: edge.side }}>
        <GestureDetector gesture={headPull}>
          <View collapsable={false}>
            <View collapsable={false} onLayout={measure("head")}>
              {!whole && <View style={[styles.grip, { backgroundColor: theme.c.lineStrong }]} />}
              {p.head}
            </View>
            <Animated.View style={dim} onLayout={measure("top")} importantForAccessibility={hidden ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={hidden}>
              {p.top}
            </Animated.View>
          </View>
        </GestureDetector>
        <Animated.View style={[styles.body, dim]} importantForAccessibility={hidden ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={hidden}>
          {bare ? (
            <View style={{ height: Math.max(0, seen - (hasFoot ? 0 : inset)) }}>{p.children}</View>
          ) : p.steady ? (
            <GestureDetector gesture={bodyPull}>
              <View collapsable={false} onLayout={measure("body")} style={padding}>
                {p.children}
              </View>
            </GestureDetector>
          ) : (
            <RestingHand view={view}>
            <GestureDetector gesture={bodyHand}>
              {list ? (
                <AnimatedList
                  data={list.data as T[]}
                  renderItem={list.row}
                  keyExtractor={list.keyOf}
                  getItemLayout={(_, index) => ({ ...list.high(index), offset: list.high(index).offset + pad.top, index })}
                  initialScrollIndex={list.at}
                  contentContainerStyle={{ paddingHorizontal: pad.side, paddingTop: pad.top }}
                  ListFooterComponent={<View style={{ height: pad.bottom + Math.max(0, space - 1) }} />}
                  onScroll={onScroll}
                  animatedProps={lock}
                  scrollEventThrottle={16}
                  bounces={false}
                  overScrollMode="never"
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                  initialNumToRender={18}
                  windowSize={7}
                  scrollIndicatorInsets={bar}
                  style={styles.scroll}
                />
              ) : (
                <Animated.ScrollView
                  ref={view}
                  onScroll={onScroll}
                  animatedProps={lock}
                  scrollEventThrottle={16}
                  bounces={false}
                  overScrollMode="never"
                  keyboardShouldPersistTaps="handled"
                  onContentSizeChange={() => keys > 0 && show.current()}
                  scrollIndicatorInsets={bar}
                  style={styles.scroll}
                >
                  <View ref={content} collapsable={false} onLayout={measure("body")} style={padding} {...({ onFocus, onBlur, onTouchStart } as object)}>
                    <Sticks of={() => view.current} less={under}>
                      {p.children}
                    </Sticks>
                  </View>
                  {after}
                </Animated.ScrollView>
              )}
            </GestureDetector>
            </RestingHand>
          )}
        </Animated.View>
        <Animated.View onLayout={measure("foot")} style={[{ backgroundColor: theme.c.card }, stay]} importantForAccessibility={hidden ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={hidden}>
          {p.foot}
          {hasFoot && <View style={{ height: inset }} />}
        </Animated.View>
      </View>
    </Animated.View>
  );
  return whole ? <GestureDetector gesture={aside}>{drawn}</GestureDetector> : drawn;
}

/** A window that goes down stays as it was, its title and buttons too: its owner may have let go of its data already. */
const Still = memo(function Still({ children }: { still: boolean; children: ReactNode }) {
  return children;
}, (_, next) => next.still);

export interface SheetProps<T = never> extends Pick<PanelProps<T>, "head" | "top" | "foot" | "hasFoot" | "pad" | "bare" | "list" | "steady" | "headOnly" | "tall" | "guard" | "children"> {
  open: boolean;
  /** The person closed it (pulled it down, pressed beside it, went Back), and it is down. Left open by its owner, it comes up again. */
  onClose: () => void;
  /** They want to close it: false keeps it. */
  mayClose?: () => boolean;
  /** It is gone from the screen, whoever closed it. */
  onGone?: () => void;
  /** Its widest, on a tablet. */
  widest?: number;
  handle?: Ref<{ leave: () => void }>;
  /** What it is, for a screen reader. */
  label?: string;
  /** The class names of the website's window, for code that looks for it. */
  className?: string;
  /** All in it is the app's own (a list to choose from): Back is only for it, not for a small menu or ticks under it. */
  own?: boolean;
}

/** One window from the bottom of the screen, over everything that is open. What is in it keeps its context. */
export function Sheet<T = never>(p: SheetProps<T>) {
  // It is there while it is open, and until it has gone down.
  const [there, setThere] = useState(p.open);
  // Each opening is a new one: what was typed in the last is not in it.
  const [turn, setTurn] = useState(0);
  const [was, setWas] = useState(p.open);
  if (was !== p.open) {
    setWas(p.open);
    if (p.open) {
      setThere(true);
      setTurn(turn + 1);
    }
  }
  if (!there) return null;
  return (
    <Up
      key={turn}
      {...p}
      onAway={() => {
        setThere(false);
        p.onGone?.();
      }}
    />
  );
}

function Up<T>({ open, onClose, mayClose, onAway, widest = 560, handle, label, className, own, ...p }: SheetProps<T> & { onAway: () => void }) {
  // It belongs to its page: when another one opens over that (an alert was pressed), it is not over the new one too, and
  // takes no messages and lists from it. It is there again with its page.
  const seen = useOnTop();
  const layer = useLayer(open, seen);
  const look = useLook();
  const { lang, tr } = useFmt();
  const { width, height } = useWindowDimensions();
  const edges = useEdges();
  const keys = useKeyboard(() => topLayer() === layer);
  const panel = useRef<PanelHandle>(null);
  const shown = useSharedValue(0);
  // What is in it knows what its place in the page knew; what it sends to "the page" (a small menu) stands over it.
  const page = useContext(HereCtx);
  const veil = useAnimatedStyle(() => ({ opacity: shown.value }));
  // Down already, by the person's hand: nothing is left to move when its owner closes it.
  const down = useRef(false);
  const isOpen = useRef(open);
  useEffect(() => {
    isOpen.current = open;
  });

  const closed = () => {
    down.current = true;
    onClose();
    // Its owner kept it open: up again.
    setTimeout(() => {
      if (!isOpen.current) return;
      down.current = false;
      panel.current?.rise();
    }, 140);
  };
  const leave = () => {
    if (down.current) return;
    if (mayClose && !mayClose()) return;
    down.current = true;
    panel.current?.close(closed);
  };
  useImperativeHandle(handle, () => ({ leave }));
  // One that belongs to no page (the themes, the search, all of them on the map) goes away when a page opens under it.
  const free = !useContext(PlaceContext), { path } = usePlace(), openedAt = useRef(path);
  useEffect(() => {
    if (openedAt.current === path) return;
    openedAt.current = path;
    if (free) leave();
  }, [path]);

  const away = useRef(onAway);
  useEffect(() => {
    away.current = onAway;
  });
  useEffect(() => {
    // Taken down with its page while it was on its way down: nobody says any more that it has arrived.
    if (open) return void (!seen && down.current && closed());
    if (down.current || !panel.current) return away.current();
    down.current = true;
    panel.current.close(() => away.current());
  }, [open, seen]);
  // The keyboard of what is under it goes away.
  useEffect(() => {
    if (seen) Keyboard.dismiss();
  }, [seen]);

  const wide = Math.min(width, widest);
  return (
    <Modal visible={seen} transparent statusBarTranslucent navigationBarTranslucent animationType={still() ? "none" : "fade"} onRequestClose={own ? leave : backIn(leave)}>
      <GestureHandlerRootView style={{ flex: 1, direction: lang === "ar" ? "rtl" : "ltr" }}>
        <Paper on="window">
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: fade(themeOf(look, "page").c.bg, 0.78) }, veil]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              // With the keyboard up, a press beside the window only puts the keyboard away.
              onPress={() => (keys > 0 ? Keyboard.dismiss() : leave())}
              accessibilityRole="button"
              accessibilityLabel={tr("إغلاق", "Close")}
            />
          </Animated.View>
          <Page here={page}>
            <View {...elementOf("dialog", { open: true, className })} pointerEvents="box-none" style={[styles.column, { width: wide }]} accessibilityViewIsModal accessibilityLabel={label} onAccessibilityEscape={leave}>
              <Still still={!open}>
                <Panel<T> {...p} ref={panel} room={height} width={wide} gap={edges.top + 10} inset={edges.bottom} keys={keys} stop="open" onRefuse={leave} onDown={closed} shown={shown} />
              </Still>
            </View>
          </Page>
          <LayerHost layer={layer} />
          <ToastHost layer={layer} keys={keys} foot={p.hasFoot} />
        </Paper>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** A view of the phone that is an element for the website's code too, which asks for `dialog[open]`, `closest("[data-map-window]")`. */
export const elementOf = (tag: string, props: Record<string, unknown>) => ({ __t: tag, __p: props, collapsable: false }) as object;

/** (The app's own windows may be asked for where there is no page: a picker of the root.) */
function Page({ here, children }: { here: ContextType<typeof HereCtx> | null; children: ReactNode }) {
  if (!here) return children;
  return (
    <HereCtx value={boxHere(here.kind)}>
      <Over>{children}</Over>
    </HereCtx>
  );
}

const styles = StyleSheet.create({
  column: { position: "absolute", top: 0, bottom: 0, alignSelf: "center" },
  panel: { position: "absolute", top: 0, left: 0, right: 0 },
  grip: { position: "absolute", top: 6.5, alignSelf: "center", width: 42, height: 4, borderRadius: 2 },
  body: { flex: 1, minHeight: 0 },
  scroll: { flex: 1 },
});
