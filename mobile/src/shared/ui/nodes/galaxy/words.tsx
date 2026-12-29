// What the planet we stand before is, in large words beside it: its name, a line about it and a few facts. They come in the
// way one reads, and go as soon as we leave (app/world-galaxy.css, .nd-tale).
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type TextStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { tap } from "@/shared/phone/haptics";
import { blur } from "@/shared/theme/blur";
import { FONT } from "@/shared/theme/tw";
import type { Tale as Place } from "../free";
import { STAR_PATH } from "../priority";
import { Face } from "./face";
import { STAYS } from "./planet";
import type { Spoken } from "./spoken";

/** As on the website: never smaller than this, never larger, and between them a part of the screen's width. */
const fluid = (least: number, part: number, most: number, wide: number) => Math.min(most, Math.max(least, part * wide));
const EASE = Easing.bezier(0.25, 0.1, 0.25, 1), RISE = Easing.bezier(0.16, 0.9, 0.3, 1), WIPE = Easing.bezier(0.3, 0.2, 0.25, 1);
/** Words that are being read go where they are; the new place counts when they are gone. */
const GOING = 340;

/** Android cuts words off right under their last line, and with it the feet of the Arabic letters: a very low empty line stands there. */
const FEET = 0.3;
function Feet({ size }: { size: number }) {
  return <Text style={{ fontSize: 1, lineHeight: size * FEET }}>{"\n "}</Text>;
}

/** A name that is written from the reading side on. The phone has no soft mask for words: a few copies of them, each a little later and stronger, make its edge. */
const LEADS = [0.2, 0.3125, 0.4545, 1], SOFT = 0.35;
function Name({ text, size, style, come, mirror, still }: { text: string; size: number; style: TextStyle; come: Animated.Value; mirror: boolean; still: boolean }) {
  const [wide, setWide] = useState(0), way = mirror ? 1 : -1;
  const words = (
    <Text numberOfLines={5} style={style}>
      {text}
      <Feet size={size} />
    </Text>
  );
  if (still) return words;
  return (
    <View onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
      <Animated.View style={{ opacity: come.interpolate({ inputRange: [0, 0.999, 1], outputRange: [0, 0, 1] }) }}>{words}</Animated.View>
      {LEADS.map((strong, i) => {
        // So much of it is still covered when `come` goes from 0 to 1.
        const late = (SOFT * (i + 0.5)) / LEADS.length, from = late / (1 + SOFT), to = (1 + late) / (1 + SOFT);
        const off = come.interpolate({ inputRange: [from, to], outputRange: [way * wide, 0], extrapolate: "clamp" }), back = Animated.multiply(off, -1);
        return (
          <Animated.View key={i} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, s.clip, { opacity: come.interpolate({ inputRange: [0, 0.001, 0.999, 1], outputRange: [0, strong, strong, 0] }), transform: [{ translateX: off }] }]}>
            <Animated.View style={{ transform: [{ translateX: back }] }}>{words}</Animated.View>
          </Animated.View>
        );
      })}
    </View>
  );
}

export const Tale = memo(function Tale({ node, face, root, brief, tale, on, wide, high, mirror, still, spoken, onPress, onStay, onHold, onMark, after }: { /** Makes it a priority, or no longer. */ onMark: () => void; /** What is said under them: it holds nothing, or is not here yet. */ after?: ReactNode; node: MapNode; face: ReactNode; root: boolean; /** The window beside it says the rest. */ brief: boolean; tale: Place; /** It is said now. */ on: boolean; wide: number; high: number; mirror: boolean; still: boolean; spoken: Spoken; onPress: (e: GestureResponderEvent) => void; /** The finger rests on them. */ onStay: (e: GestureResponderEvent) => void; onHold: (on: boolean) => void }) {
  const { note, about, more = [] } = node;
  const [place, setPlace] = useState(tale);
  const shown = useRef(on);
  useEffect(() => {
    if (!shown.current) return setPlace(tale);
    const id = setTimeout(() => setPlace(tale), GOING);
    return () => clearTimeout(id);
  }, [tale]);

  // One number for each part, and one for all of it: they come one after another and go together.
  const [parts] = useState(() => Array.from({ length: 5 }, () => ({ seen: new Animated.Value(0), up: new Animated.Value(0) })));
  const [all] = useState(() => new Animated.Value(0));
  const [name] = useState(() => new Animated.Value(0));
  useEffect(() => {
    shown.current = on;
    const go = (v: Animated.Value, toValue: number, duration: number, delay = 0, easing = EASE) => Animated.timing(v, { toValue, duration, delay, easing, useNativeDriver: true });
    if (!on) {
      const out = go(all, 0, still ? 200 : 260);
      out.start();
      return () => out.stop();
    }
    all.setValue(1);
    name.setValue(0);
    for (const p of parts) (p.seen.setValue(0), p.up.setValue(still ? 1 : 0));
    // Each for itself: a name that stands still has no part that moves, and one that ends early must not end the others.
    const come = Animated.parallel(still ? parts.map((p) => go(p.seen, 1, 200)) : [go(name, 1, 1050, 0, WIPE), ...parts.flatMap((p, i) => [go(p.seen, 1, 500, 120 + i * 130), go(p.up, 1, 750, 120 + i * 130, RISE)])], { stopTogether: false });
    come.start();
    return () => come.stop();
  }, [on, still, all, name, parts]);
  const part = (i: number, what: ReactNode, style?: object) => what && <Animated.View style={[{ opacity: parts[i].seen, transform: [{ translateY: parts[i].up.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }, style]}>{what}</Animated.View>;

  // Its star stands right over its name, where one begins to read.
  const star = node.mark && !brief && (
    <Pressable
      onPress={onMark}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={node.mark.label}
      accessibilityState={{ selected: node.mark.on }}
      style={({ pressed }) => [s.star, node.mark!.on && s.marked, pressed && { transform: [{ scale: 0.9 }] }]}
    >
      <Svg width={17} height={17} viewBox="0 0 24 24">
        <Path d={STAR_PATH} fill={node.mark.on ? "#14152f" : "none"} stroke={node.mark.on ? "#14152f" : "#ffffff"} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Pressable>
  );
  const n = node.label.length, horizon = place.way === "horizon", under = place.way === "under", mid = horizon ? ("center" as const) : undefined;
  const size = horizon ? fluid(30, 0.031, 60, wide) : n > 46 ? fluid(23, 0.02, 36, wide) : n > 20 ? fluid(28, 0.029, 54, wide) : fluid(34, 0.041, 78, wide), line = size * (n > 46 ? 1.34 : n > 20 ? 1.24 : 1.16);
  // "left" is where one starts to read: the phone turns it round where the page is Arabic.
  const side: TextStyle = { textAlign: mid ?? "left" };
  const small = fluid(15, 0.0105, 20, wide), tiny = fluid(14, 0.0086, 16.5, wide);
  // Its shadow needs air, or it is cut off at the edge of the words.
  const big: TextStyle = { ...side, fontFamily: FONT, fontWeight: "700", fontSize: size, lineHeight: line, letterSpacing: mirror ? 0 : -0.012 * size, color: "#f4f3fa", paddingTop: size * 0.42, paddingBottom: size * (0.6 - FEET), paddingHorizontal: size * 0.5, ...SHADOW, textShadowRadius: blur(14), includeFontPadding: false };
  const said = (text: string, size: number, line: number, color: string, most?: number) => (
    <Text numberOfLines={most} style={[s.words, side, { maxWidth: 480, fontSize: size, lineHeight: size * line, marginBottom: -size * FEET, color }]}>
      {text}
      <Feet size={size} />
    </Text>
  );
  const words = (
    <Pressable {...spoken} onPress={onPress} delayLongPress={STAYS} onLongPress={onStay} onPressIn={() => onHold(true)} onPressOut={() => onHold(false)} style={{ alignItems: horizon ? "center" : "flex-start", gap: horizon ? 1.6 : under ? 5.6 : 8 }}>
      {root && part(2, note && said(note, small, 1.5, "#dcdcf0"))}
      {root && part(0, star)}
      {!root && part(0, (star || (face !== undefined && face !== false)) && (
        <View style={s.top}>
          {star}
          <Face face={face} icon={fluid(26, 0.019, 36, wide)} text={fluid(22, 0.019, 34, wide)} person={84} edge={1} />
        </View>
      ), { minHeight: under ? 28.8 : 38.4, justifyContent: "center" })}
      <View style={{ marginTop: -size * 0.42, marginBottom: -size * 0.5, marginHorizontal: -size * 0.5, maxWidth: place.width + size }}>
        <Name text={node.label} size={size} style={big} come={name} mirror={mirror} still={still} />
      </View>
      {!root && part(2, note && said(note, small, 1.5, "#dcdcf0"))}
      {!root && !brief && part(3, about && about !== note && said(about, tiny, 1.7, "#c4c5dd", under ? 3 : undefined))}
      {!root && !brief && part(4, more.length > 0 && (
        <View style={[s.facts, { columnGap: fluid(20.8, 0.017, 35, wide) }]}>
          {more.slice(0, 4).map((m) => (
            <View key={m.label} style={{ maxWidth: 208, alignItems: "flex-start" }}>
              <Text style={[s.words, side, s.fact]}>{m.label}</Text>
              <Text style={[s.words, side, s.value, m.bad && { color: "#ff9d9a" }]}>{m.value}</Text>
            </View>
          ))}
        </View>
      ))}
    </Pressable>
  );
  // Many words begin higher up: they never go over the row of names. Beside the planet they stand in the middle.
  const box = under ? { bottom: high - place.top - (place.height ?? 0), minHeight: place.height } : horizon ? { top: place.top } : { top: place.top - 600, height: 1200, justifyContent: "center" as const };
  return (
    <Animated.View pointerEvents={on ? "box-none" : "none"} importantForAccessibility={on ? "auto" : "no-hide-descendants"} accessibilityElementsHidden={!on} style={[s.box, box, { left: place.left, width: place.width, direction: mirror ? "rtl" : "ltr", opacity: all }]}>
      {words}
      {after}
    </Animated.View>
  );
});

const SHADOW: TextStyle = { textShadowColor: "rgba(4,5,15,0.8)", textShadowOffset: { width: 0, height: 1 } };
const s = StyleSheet.create({
  box: { position: "absolute" },
  clip: { overflow: "hidden" },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  star: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#c3ccff", backgroundColor: "rgba(9,10,28,0.72)" },
  marked: { backgroundColor: "#c3ccff" },
  words: { fontFamily: FONT, fontWeight: "400", includeFontPadding: false, ...SHADOW, textShadowRadius: blur(9) },
  facts: { flexDirection: "row", flexWrap: "wrap", rowGap: 8, marginTop: 7 },
  fact: { fontSize: 13.5, lineHeight: 19.6, color: "#b9bad4" },
  value: { fontSize: 15.5, lineHeight: 28, marginTop: -2.75, marginBottom: -2.75, fontWeight: "600", color: "#ffffff" },
});

/** What is said when it holds nothing, is not here yet, or could not be loaded. */
export function Say({ words, press, onPress, alert }: { words: string; press?: string; onPress?: () => void; alert?: boolean }) {
  return (
    <View pointerEvents="box-none" accessibilityRole={alert ? "alert" : undefined} accessibilityLiveRegion="polite" style={{ marginTop: 14, alignItems: "flex-start", gap: 9 }}>
      <Text style={[s.words, { fontSize: 16, lineHeight: 24, color: "#f1eefb", textAlign: "left" }]}>{words}</Text>
      {press && (
        <Pressable
          onPress={() => {
            tap();
            onPress?.();
          }}
          hitSlop={4}
          accessibilityRole="button"
          style={({ pressed }) => ({ minHeight: 40, justifyContent: "center", paddingHorizontal: 16, borderRadius: 999, backgroundColor: "#f3dcc3", opacity: pressed ? 0.8 : 1 })}
        >
          <Text style={{ fontFamily: FONT, fontWeight: "600", fontSize: 14, color: "#20123f" }}>{press}</Text>
        </Pressable>
      )}
    </View>
  );
}
