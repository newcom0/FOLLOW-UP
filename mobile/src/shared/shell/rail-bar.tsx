// The pages bar at the bottom of the app, as the website draws its menu on a phone (src/shared/shell/side-rail.tsx):
// a dark floating pill in the theme's deep colour with one icon per page the person's job allows, scrolling sideways
// when they don't all fit. The page you are on sits on a glossy ball that slides to the page you tap.
//
// Which pages: the website's own rules (navFor, and the CEO's switches and custom roles through hiddenNavKeys), so the
// app shows exactly the pages the website shows. Pages opened from the account menu or from inside a project are not
// here, as on the website.
import { memo, useEffect, useMemo, useRef, type ComponentRef } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Circle, Stop } from "react-native-svg";
import { navFor, type NavItem } from "@/shared/lib/access";
import { hiddenNavKeys, useSiteLive } from "@/shared/lib/site";
import { useFmt } from "../lib/i18n";
import { useUser } from "../lib/session";
import { useTheme } from "../lib/theme";
import { NavIcon } from "./nav-icons";

const BAR = 60;
const SLOT = 48;
const BALL = 42;

/** The route of each page in src/app/(signed-in)/(tabs). Projects is the first page ("/"), as on the website. */
export const routeOf = (key: string) => (key === "projects" ? "index" : key);

/** The pages of the bar, for this person. */
export function useBarItems(): NavItem[] {
  const user = useUser();
  const live = useSiteLive();
  return useMemo(() => {
    const hidden = hiddenNavKeys(live, user);
    return navFor(user.role).filter((n) => n.ready && !hidden.includes(n.key) && !n.inAccountMenu && !n.insideProjects);
  }, [live, user]);
}

interface Props {
  /** The route of the page on screen. */
  current: string;
  onOpen: (route: string) => void;
  bottom: number;
}

export const RailBar = memo(function RailBar({ current, onOpen, bottom }: Props) {
  const { c } = useTheme();
  const { tr, rtl } = useFmt();
  // Laid out left to right, in reverse in Arabic (the first page on the right): then the ball's place is simply
  // index × slot in both languages.
  const pages = useBarItems();
  const items = useMemo(() => (rtl ? [...pages].reverse() : pages), [pages, rtl]);
  const index = Math.max(0, items.findIndex((n) => routeOf(n.key) === current));

  // The ball slides to the page; a little spring, like the website's drop.
  const x = useRef(new Animated.Value(index * SLOT)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: index * SLOT, useNativeDriver: true, speed: 18, bounciness: 6 }).start();
  }, [index, x]);

  // Keep the page you are on in view when the bar scrolls.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ x: Math.max(0, index * SLOT - SLOT * 2), animated: true });
  }, [index]);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: bottom + 10 }]}>
      <View style={[styles.bar, { shadowColor: c.rail.bottom, direction: "ltr" }]}>
        {/* The pill's colour: the website's gradient, drawn once (no live blur). */}
        <Svg style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="rail" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.rail.top} />
              <Stop offset="0.45" stopColor={c.rail.mid} />
              <Stop offset="1" stopColor={c.rail.bottom} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" rx={BAR / 2} fill="url(#rail)" />
        </Svg>
        <ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
          accessibilityRole="tablist"
        >
          <Animated.View pointerEvents="none" style={[styles.ball, { transform: [{ translateX: x }] }]}>
            <Ball c={c.ball} />
          </Animated.View>
          {items.map((item) => {
            const route = routeOf(item.key);
            const on = route === current;
            return (
              <Pressable
                key={item.key}
                onPress={() => onOpen(route)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={tr(item.ar, item.en)}
                hitSlop={4}
                style={styles.slot}
              >
                <NavIcon navKey={item.key} color={on ? c.ball.ink : c.rail.icon} strokeWidth={on ? 2.2 : 1.8} />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
});

/** The glossy ball: a light spot top-left over the theme's soft colour, as the website's .rail-ball. */
function Ball({ c }: { c: { tint: string; mid: string; edge: string } }) {
  return (
    <Svg width={BALL} height={BALL}>
      <Defs>
        <RadialGradient id="ball" cx="50%" cy="60%" r="50%">
          <Stop offset="0" stopColor={c.tint} />
          <Stop offset="0.7" stopColor={c.mid} />
          <Stop offset="1" stopColor={c.edge} />
        </RadialGradient>
        <RadialGradient id="shine" cx="32%" cy="28%" r="34%">
          <Stop offset="0" stopColor="#ffffff" stopOpacity={0.85} />
          <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={BALL / 2} cy={BALL / 2} r={BALL / 2} fill="url(#ball)" />
      <Circle cx={BALL / 2} cy={BALL / 2} r={BALL / 2} fill="url(#shine)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 12, right: 12, alignItems: "center" },
  bar: {
    height: BAR,
    maxWidth: "100%",
    borderRadius: BAR / 2,
    overflow: "hidden",
    elevation: 10,
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  row: { paddingHorizontal: 6, alignItems: "center", height: BAR },
  slot: { width: SLOT, height: BAR, alignItems: "center", justifyContent: "center" },
  ball: { position: "absolute", left: 6 + (SLOT - BALL) / 2, top: (BAR - BALL) / 2, width: BALL, height: BALL },
});

/** The space a screen leaves at its bottom so its last row is not under the bar. */
export const BAR_SPACE = BAR + 24;
