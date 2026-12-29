// What stands on a planet and goes with it: the place to press, its orbit filled as far as a project is, the red point of
// something late, and the small ones that go round it with their names. The planet itself is on the graphics card's canvas.
import { memo } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View, type GestureResponderEvent } from "react-native";
import Animated, { useAnimatedStyle, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { useStatusOf } from "@/shared/lib/presence";
import { KINDS } from "@/shared/space/kinds";
import { blur } from "@/shared/theme/blur";
import { Text } from "@/shared/theme/text";
import { FONT } from "@/shared/theme/tw";
import { Face } from "./face";
import type { Places } from "./trip";
import type { Spoken } from "./spoken";

/** A finger that rests so long asks what it is (as on the usual map, hand.ts). In milliseconds. */
export const STAYS = 360;
/** An orbit is a little wider than its planet (inset -5% of a circle of 46 in 100). */
const ORBIT = 1.012;

/** From the top, the way one reads. `sunk`: so far down (0 to 1) mountains stand before it. */
function Orbit({ r, part, sunk, mirror }: { r: number; part: number; sunk?: number; mirror: boolean }) {
  const half = r * 1.1, own = r * ORBIT, a = Math.min(0.9999, Math.max(0, part)) * Math.PI * 2, way = mirror ? -1 : 1;
  const end = [half + way * own * Math.sin(a), half - own * Math.cos(a)], low = sunk ?? 2;
  const line = (id: string, color: string) => (
    <LinearGradient id={id} x1="0" y1="0" x2="0" y2={half * 2} gradientUnits="userSpaceOnUse">
      <Stop offset={Math.min(1, Math.max(0, low - 0.12))} stopColor={color} stopOpacity={1} />
      <Stop offset={Math.min(1, low)} stopColor={color} stopOpacity={low > 1 ? 1 : 0} />
    </LinearGradient>
  );
  return (
    <Svg width={half * 2} height={half * 2} style={{ position: "absolute", left: -r * 0.1, top: -r * 0.1 }}>
      <Defs>
        {line("way", "#d6e2ff")}
        {line("done", "#ffffff")}
      </Defs>
      <Circle cx={half} cy={half} r={own} fill="none" stroke="url(#way)" strokeOpacity={0.16} strokeWidth={Math.max(1, r * 0.0077)} />
      {part > 0 && <Path d={`M${half} ${half - own}A${own} ${own} 0 ${a > Math.PI ? 1 : 0} ${mirror ? 0 : 1} ${end[0]} ${end[1]}`} fill="none" stroke="url(#done)" strokeWidth={Math.max(2, r * 0.0176)} strokeLinecap="round" />}
    </Svg>
  );
}

const STATUS = { online: "#23a55a", idle: "#e0a020", dnd: "#e5383f", offline: "#80848e" } as const;
const SHAPE = {
  online: "M5 0a5 5 0 1 1 0 10a5 5 0 1 1 0-10z",
  idle: "M5.49.02a5 5 0 1 1-5.47 5.47A3.9 3.9 0 0 0 5.49.02z",
  dnd: "M5 0a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM3 3.9a1.1 1.1 0 0 0 0 2.2h4a1.1 1.1 0 0 0 0-2.2z",
  offline: "M5 0a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM5 2.4a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2z",
} as const;
/** Whether someone is there, on the lower edge of their planet. */
function Presence({ id, r, mirror, up }: { id: number; r: number; mirror: boolean; up: boolean }) {
  const status = useStatusOf(id);
  if (!status) return null;
  const size = Math.min(16, Math.max(9.9, r * 0.36)), wide = size * 1.48, off = r * 0.292 - 9.6;
  return (
    <View style={{ position: "absolute", width: wide, height: wide, borderRadius: wide, alignItems: "center", justifyContent: "center", backgroundColor: "#070817", ...(up ? { top: off, [mirror ? "right" : "left"]: off } : { bottom: off, [mirror ? "left" : "right"]: off }) }}>
      <Svg width={size} height={size} viewBox="0 0 10 10">
        <Path fillRule="evenodd" d={SHAPE[status]} fill={STATUS[status]} />
      </Svg>
    </View>
  );
}

interface Props {
  path: string;
  node: MapNode;
  /** Its size at rest. */
  r: number;
  places: SharedValue<Places>;
  mirror: boolean;
  onPress: (e: GestureResponderEvent) => void;
  /** The finger rests on it. */
  onStay: (e: GestureResponderEvent) => void;
  onHold: (on: boolean) => void;
}

/** One planet on the way. `near`: we stand before it; then its signs are seen. `below`: it is the ground under us. */
export const Planet = memo(function Planet({ path, node, r, places, mirror, onPress, onStay, onHold, near, below, sunk }: Props & { near: boolean; below: boolean; sunk?: number }) {
  const goes = useAnimatedStyle(() => {
    const p = places.value[path];
    return p ? { opacity: 1, transform: [{ translateX: p[0] - r }, { translateY: p[1] - r }, { scale: p[2] }] } : { opacity: 0 };
  });
  // The ground has no signs. As we land on it, it is as large as the ground already and not yet told to be it: its orbit as one
  // picture was 195 MB then, and Android closes an app that draws over 100.
  const screen = useWindowDimensions(), ground = below || r > Math.max(screen.width, screen.height);
  const signs = useAnimatedStyle(() => ({ opacity: withTiming(near ? 1 : 0, { duration: 400 }) }), [near]);
  // A planet is round; what is pressed beside it is space.
  const on = (then: (e: GestureResponderEvent) => void) => (e: GestureResponderEvent) => {
    const { locationX: x, locationY: y } = e.nativeEvent;
    if (ground || Math.hypot(x - r, y - r) < r * 1.04) then(e);
  };
  return (
    <Animated.View pointerEvents={near ? "box-none" : "none"} style={[s.at, { width: r * 2, height: r * 2 }, goes]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        importantForAccessibility="no"
        accessible={false}
        onPressIn={() => onHold(true)}
        onPressOut={() => onHold(false)}
        delayLongPress={STAYS}
        onLongPress={on(onStay)}
        onPress={on(onPress)}
      />
      {!ground && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, signs]}>
          {node.ring !== undefined && <Orbit r={r} part={node.ring} sunk={sunk} mirror={mirror} />}
          {node.alert && <View style={[s.alert, { top: r * 0.292 - 8.8, [mirror ? "left" : "right"]: r * 0.292 - 8.8 }]} />}
          {node.person !== undefined && <Presence id={node.person} r={r} mirror={mirror} up={sunk !== undefined} />}
        </Animated.View>
      )}
    </Animated.View>
  );
});

/** A small one that goes round a planet: who works on a project, what the overview holds. */
export const Moon = memo(function Moon({ path, node, face, r, places, mirror, spoken, onPress, onStay, onHold }: Props & { face: React.ReactNode; spoken: Spoken }) {
  const goes = useAnimatedStyle(() => {
    const p = places.value[path];
    // Its name comes when it is nearly there.
    return p ? { opacity: Math.min(1, Math.max(0, (p[3] - 0.4) / 0.4)), transform: [{ translateX: p[0] - r }, { translateY: p[1] - r }, { scale: p[2] }] } : { opacity: 0 };
  });
  const faced = face !== undefined && face !== null && face !== false;
  return (
    <Animated.View pointerEvents="box-none" style={[s.at, { width: r * 2, height: r * 2 }, goes]}>
      <Pressable {...spoken} onPress={onPress} delayLongPress={STAYS} onLongPress={onStay} onPressIn={() => onHold(true)} onPressOut={() => onHold(false)} hitSlop={{ top: 6, bottom: 24, left: 14, right: 14 }} style={s.disc}>
        {faced && !node.photo && (
          <Svg width={r * 2} height={r * 2} style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id="dark" cx="50%" cy="50%" r="50%">
                <Stop offset={0.22} stopColor="#090620" stopOpacity={0.42} />
                <Stop offset={0.66} stopColor="#090620" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={r} cy={r} r={r} fill="url(#dark)" />
          </Svg>
        )}
        {faced && <Face face={face} icon={24} text={15} person={r * 1.72} edge={1.5} />}
        {node.alert && <View style={[s.alert, s.small, { top: r * 0.292 - 8.8, [mirror ? "left" : "right"]: r * 0.292 - 8.8 }]} />}
        {node.person !== undefined && <Presence id={node.person} r={r} mirror={mirror} up={false} />}
        {!!node.badge && (
          <View style={[s.badge, { top: r * -0.15, left: r * 1.35 }]}>
            <Text style={s.count}>{node.badge > 99 ? "99+" : node.badge}</Text>
          </View>
        )}
      </Pressable>
      <Text pointerEvents="none" numberOfLines={1} importantForAccessibility="no" style={[s.name, { top: r * 2 + 3.5, left: r - 64 }]}>
        {node.label}
      </Text>
    </Animated.View>
  );
});

/** The name of the one that waits at the side for what is in the hand. */
export const Waiting = memo(function Waiting({ path, name, places }: { path: string; name: string; places: SharedValue<Places> }) {
  const goes = useAnimatedStyle(() => {
    const p = places.value[path];
    return p ? { opacity: p[3], transform: [{ translateX: p[0] - 110 }, { translateY: p[1] + 108 }] } : { opacity: 0 };
  });
  return (
    <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[s.at, goes]}>
      <Text numberOfLines={2} style={[s.name, s.waits]}>
        {name}
      </Text>
    </Animated.View>
  );
});

/** Without a graphics card: a ball with the same light, day at the side of the sun and dusk at the other. */
export const Ball = memo(function Ball({ path, r, places, seed }: { path: string; r: number; places: SharedValue<Places>; seed: number }) {
  const goes = useAnimatedStyle(() => {
    const p = places.value[path];
    return p ? { opacity: p[3], transform: [{ translateX: p[0] - r }, { translateY: p[1] - r }, { scale: p[2] }] } : { opacity: 0 };
  });
  const { ground, air } = BALLS[seed % BALLS.length];
  return (
    <Animated.View pointerEvents="none" style={[s.at, { width: r * 2, height: r * 2 }, goes]}>
      <Svg width={r * 2} height={r * 2}>
        <Defs>
          <LinearGradient id="day" x1="7%" y1="25%" x2="90%" y2="71%">
            {[[0, ground[4]], [0.2, ground[3]], [0.4, ground[2]], [0.58, ground[1]], [0.76, "#090a1c"], [1, "#04050f"]].map(([at, color]) => (
              <Stop key={at} offset={at} stopColor={color as string} />
            ))}
          </LinearGradient>
          <RadialGradient id="air" cx="50%" cy="50%" r="50%">
            <Stop offset={0.8} stopColor={air} stopOpacity={0} />
            <Stop offset={1} stopColor={air} stopOpacity={0.55} />
          </RadialGradient>
        </Defs>
        <Circle cx={r} cy={r} r={r} fill="url(#day)" />
        <Circle cx={r} cy={r} r={r} fill="url(#air)" />
      </Svg>
    </Animated.View>
  );
});
const BALLS = Object.values(KINDS);

const s = StyleSheet.create({
  at: { position: "absolute", left: 0, top: 0 },
  disc: { flex: 1, alignItems: "center", justifyContent: "center" },
  alert: { position: "absolute", width: 17.6, height: 17.6, borderRadius: 9, backgroundColor: "#ff9d9a", boxShadow: "0 0 0 5px rgba(255,120,116,0.28)" },
  small: { width: 12, height: 12, boxShadow: "0 0 0 3px rgba(7,8,23,1)" },
  badge: { position: "absolute", minWidth: 21.6, height: 21.6, borderRadius: 11, paddingHorizontal: 4.8, alignItems: "center", justifyContent: "center", backgroundColor: "#10122a", boxShadow: "0 0 0 3px #070817, inset 0 0 0 1.5px #f1eefb" },
  count: { fontFamily: FONT, fontWeight: "600", fontSize: 12, lineHeight: 16, color: "#f1eefb", includeFontPadding: false, fontVariant: ["tabular-nums"] },
  name: { position: "absolute", width: 128, textAlign: "center", fontFamily: FONT, fontWeight: "600", fontSize: 13, lineHeight: 26, color: "#f4f3fa", includeFontPadding: false, textShadowColor: "#04050f", textShadowRadius: blur(8) },
  waits: { position: "relative", width: 220, fontSize: 20, lineHeight: 34 },
});
