// The parts of every window of the app, a twin of the website's file with the same names. What a window's content puts in
// its lead, its tabs and its foot is carried there by the html layer's portal, with everything its own place knew; it is
// drawn again whenever its owner is. Only the line of tabs is the phone's own: a finger moves it, and a line slides.
import { Children, createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { createPortal } from "@/html";
import { giveRoom, makeRoom, RoomView } from "@/html/portal";
import { pick } from "@/shared/phone/haptics";
import { useFmt } from "@/shared/lib/i18n";
import { Text } from "@/shared/theme/text";
import { useStyles, type Theme } from "@/shared/theme/theme";
import type { Fact, WindowTab } from "@web/shared/ui/window-parts";
import { WORDS } from "./window-bits";
import { PAD, type WindowKind } from "./window-places";

export type { Fact, WindowTab };
// What only draws is the website's own.
export { Facts, tabPanel, WindowActions, WindowPart } from "@web/shared/ui/window-parts";

type Place = "lead" | "tabs" | "foot";
/** Each place is an element that others draw into (html/portal.tsx): its key, and what is there now. */
type Room = ReturnType<typeof makeRoom>;
export type WindowSlots = { kind: WindowKind } & Record<Place, { el: object; room: Room }>;
const SlotsContext = createContext<WindowSlots | null>(null);
export const WindowSlotsProvider = SlotsContext.Provider;

function place() {
  const el = {}, room = makeRoom();
  giveRoom(el, room);
  return { el, room };
}
/** The places of one window: its content writes in them (WindowSlotsProvider), it draws them (WindowSlot). */
export function useWindowSlots(kind: WindowKind = "dlg"): WindowSlots {
  const [slots] = useState(() => ({ kind, lead: place(), tabs: place(), foot: place() }));
  return slots;
}
/** Is something at this place now? */
export const useSlotFull = (slots: WindowSlots, place: Place) => useSyncExternalStore(slots[place].room.watch, () => slots[place].room.all().length > 0);
/** One place of a window, drawn. */
export const WindowSlot = ({ slots, place }: { slots: WindowSlots; place: Place }) => <RoomView room={slots[place].room} />;

/** Words alone get an element: carried to another place, nobody there knows that they are words. */
const said = (children: ReactNode) => Children.map(children, (c) => (typeof c === "string" || typeof c === "number" ? <span>{c}</span> : c));

/** Under the title: what this is and where it stands (its code, its state). */
export function WindowLead({ children }: { children: ReactNode }) {
  const slots = useContext(SlotsContext);
  return slots ? createPortal(said(children), slots.lead.el) : <div className="win-lead">{children}</div>;
}

/** The foot of the window: what can be done here, the main thing first. */
export function WindowFoot({ children }: { children: ReactNode }) {
  const slots = useContext(SlotsContext);
  return slots ? createPortal(said(children), slots.foot.el) : <div className="win-foot">{children}</div>;
}

/** The parts of the window, on one line that a finger can move; a line slides under the chosen one. */
export function WindowTabs<T extends string>(p: { id: string; label: string; tabs: WindowTab<T>[]; value: T; onChange: (key: T) => void }) {
  const slots = useContext(SlotsContext);
  const row = <TabRow {...p} kind={slots?.kind ?? null} />;
  return slots ? createPortal(row, slots.tabs.el) : row;
}

const LINE = { duration: 220, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never } as const;
function TabRow<T extends string>({ label, tabs, value, onChange, kind }: { label: string; tabs: WindowTab<T>[]; value: T; onChange: (key: T) => void; kind: WindowKind | null }) {
  const s = useStyles(make);
  const rtl = useFmt().lang === "ar";
  const view = useRef<ScrollViewInstance>(null);
  const wide = useRef({ row: 0, all: 0, x: 0 });
  const [places, setPlaces] = useState<Partial<Record<string, { x: number; w: number }>>>({});
  const x = useSharedValue(0), w = useSharedValue(0);
  const at = places[value];
  // The line goes to the chosen one, which comes into sight with a part of the next.
  useEffect(() => {
    if (!at) return;
    const calm = !w.value || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    x.value = calm ? at.x : withTiming(at.x, LINE);
    w.value = calm ? at.w : withTiming(at.w, LINE);
    const { row, all, x: now } = wide.current;
    const near = 48, to = at.x - near < now ? at.x - near : at.x + at.w + near > now + row ? at.x + at.w + near - row : now;
    if (row && to !== now) view.current?.scrollTo({ x: Math.min(Math.max(0, to), Math.max(0, all - row)), animated: !calm });
  }, [at, x, w]);
  const under = useAnimatedStyle(() => ({ width: w.value, transform: [{ translateX: x.value }] }));
  return (
    <View style={s.tabs}>
      <ScrollView
        ref={view}
        horizontal
        accessibilityRole="tablist"
        accessibilityLabel={label}
        showsHorizontalScrollIndicator={false}
        overScrollMode="never"
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={(e) => void (wide.current.x = e.nativeEvent.contentOffset.x)}
        onLayout={(e) => void (wide.current.row = e.nativeEvent.layout.width)}
        onContentSizeChange={(all) => {
          const first = !wide.current.all;
          wide.current.all = all;
          // In Arabic the first one is at the right end of the line.
          if (first && rtl && all > wide.current.row) view.current?.scrollToEnd({ animated: false });
        }}
        // The places are counted from the left in both languages; Arabic only stands them the other way round.
        style={{ direction: "ltr" }}
        contentContainerStyle={[s.tabRow, { flexDirection: rtl ? "row-reverse" : "row", paddingHorizontal: kind ? PAD[kind].side : 0 }]}
      >
        {tabs.map((t) => (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: t.key === value }}
            hitSlop={{ left: 9, right: 9 }}
            onPress={() => {
              if (t.key === value) return;
              pick();
              onChange(t.key);
            }}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              setPlaces((p) => (p[t.key]?.x === x && p[t.key]?.w === width ? p : { ...p, [t.key]: { x, w: width } }));
            }}
            style={[s.tab, { direction: rtl ? "rtl" : "ltr" }]}
          >
            {({ pressed }) => (
              <>
                {/* As wide as when it is chosen, so that the others stay where they are. */}
                <View>
                  <Text style={[s.tabWords, s.tabOn, s.ghost]}>{t.label}</Text>
                  <Text style={[s.tabWords, s.tabOver, (t.key === value || pressed) && s.tabInk, t.key === value && s.tabOn]}>{t.label}</Text>
                </View>
                {t.count !== undefined && <Text style={s.count}>{t.count}</Text>}
              </>
            )}
          </Pressable>
        ))}
        <Animated.View pointerEvents="none" style={[s.under, under]} />
      </ScrollView>
    </View>
  );
}

const make = ({ c }: Theme) =>
  StyleSheet.create({
    tabs: { borderBottomWidth: 1, borderColor: c.line },
    tabRow: { flexGrow: 1, gap: 18.5 },
    tab: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 5.5 },
    tabWords: { ...WORDS, fontWeight: "400", fontSize: 13.5, lineHeight: 21, color: c.muted },
    tabOver: { position: "absolute", start: 0, end: 0, textAlign: "center" },
    tabOn: { fontWeight: "600" },
    tabInk: { color: c.text },
    ghost: { opacity: 0 },
    count: { ...WORDS, fontWeight: "500", fontSize: 12, lineHeight: 18, color: c.muted },
    under: { position: "absolute", left: 0, bottom: 0, height: 2.5, backgroundColor: c.text },
  });
