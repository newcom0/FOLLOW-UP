// The way through space, at the foot of the map: every planet by its name, a light that goes along with the camera, and how
// far we are. Longer than the screen, it goes along too, and the planet we stand before is in its middle.
import { memo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { tap } from "@/shared/phone/haptics";
import { blur } from "@/shared/theme/blur";
import { Text } from "@/shared/theme/text";
import { FONT } from "@/shared/theme/tw";

/** A name needs so much, and the light so much air over it. */
const NAME = 89.6, AIR = 18;

export const WayRow = memo(function WayRow({ stops, at, part, mirror, wide, bottom, onGo }: { stops: { path: string; name: string; marked: boolean }[]; at: string; part: SharedValue<number>; mirror: boolean; /** The map's width. */ wide: number; bottom: number; onGo: (path: string) => void }) {
  const [room, setRoom] = useState(0);
  const n = stops.length, now = stops.findIndex((x) => x.path === at), one = Math.max(NAME, room / n), all = one * n;
  /** Where the middle of the i-th name is, from the left. */
  const light = useAnimatedStyle(() => {
    const x = (Math.min(n - 1, Math.max(0, part.value)) + 0.5) * one;
    return { transform: [{ translateX: mirror ? all - x : x }] };
  });
  const row = useAnimatedStyle(() => {
    const x = (Math.min(n - 1, Math.max(0, part.value)) + 0.5) * one;
    return { transform: [{ translateX: -Math.min(all - room, Math.max(0, (mirror ? all - x : x) - room / 2)) }] };
  });
  const side = Math.min(70, Math.max(17.6, wide * 0.036));
  return (
    <View pointerEvents="box-none" style={[s.way, { left: side, right: side, bottom, gap: Math.min(41.6, Math.max(14.4, wide * 0.024)), direction: mirror ? "rtl" : "ltr" }]}>
      {/* The foot of the picture is darker, as in a film, so that the names are read over any planet. */}
      <View pointerEvents="none" style={[s.dark, { start: -side, end: -side }]} />
      <View style={s.now} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text style={[s.number, s.at]}>{now + 1}</Text>
        <Text style={s.number}>/</Text>
        <Text style={s.number}>{n}</Text>
      </View>
      <View style={s.clip} pointerEvents="box-none">
        <View style={s.room} pointerEvents="box-none" onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
          {room > 0 && (
            <Animated.View style={[s.row, { width: all }, row]} accessibilityRole="tablist">
              <View style={s.line} />
              {stops.map((x, i) => (
                <Pressable
                  key={x.path}
                  onPress={() => {
                    tap();
                    onGo(x.path);
                  }}
                  accessibilityRole="tab"
                  accessibilityLabel={x.name}
                  accessibilityState={{ selected: i === now }}
                  style={[s.name, { width: one, left: mirror ? all - (i + 1) * one : i * one }]}
                >
                  <View style={[s.tick, { left: one / 2 }]} />
                  <Text numberOfLines={1} style={[s.word, i === now && s.here]}>
                    {x.marked && <Text style={s.marked}>★ </Text>}
                    {x.name}
                  </Text>
                </Pressable>
              ))}
              <Animated.View pointerEvents="none" style={[s.light, light]} />
            </Animated.View>
          )}
        </View>
      </View>
    </View>
  );
});

const s = StyleSheet.create({
  way: { position: "absolute", flexDirection: "row", alignItems: "flex-start" },
  dark: { position: "absolute", top: -88, bottom: -22, backgroundImage: "linear-gradient(rgba(3,4,12,0), rgba(3,4,12,0.5) 45%, rgba(3,4,12,0.5) 66%, rgba(3,4,12,0))" },
  now: { marginTop: -8.8, flexDirection: "row", alignItems: "baseline", gap: 4 },
  number: { fontFamily: FONT, fontWeight: "400", fontSize: 13, lineHeight: 32, color: "#cfd0e6", fontVariant: ["tabular-nums"], includeFontPadding: false },
  at: { fontWeight: "600", fontSize: 21, color: "#ffffff" },
  // The light shines a little over the line: it is not cut off there.
  clip: { flex: 1, overflow: "hidden", marginTop: -AIR, paddingTop: AIR, direction: "ltr" },
  room: { height: 47 },
  row: { position: "absolute", top: 0, left: 0, height: 47, direction: "ltr" },
  line: { position: "absolute", top: 4, left: 0, right: 0, height: 1, backgroundColor: "rgba(207,220,255,0.3)" },
  name: { position: "absolute", top: 4, height: 43, paddingTop: 12, paddingHorizontal: 5.6 },
  tick: { position: "absolute", top: 0, width: 1, height: 7, backgroundColor: "rgba(207,220,255,0.55)" },
  word: { fontFamily: FONT, fontWeight: "400", fontSize: 12.5, lineHeight: 25, textAlign: "center", color: "#cfd0e6", includeFontPadding: false, textShadowColor: "rgba(4,5,15,0.95)", textShadowRadius: blur(8) },
  here: { color: "#ffffff", fontWeight: "600" },
  marked: { color: "#c3ccff" },
  light: { position: "absolute", top: 0.5, left: -4, width: 8, height: 8, borderRadius: 4, backgroundColor: "#ffffff", boxShadow: "0 0 8px 1px rgba(255,226,190,0.95), 0 0 22px 3px rgba(255,190,130,0.55)" },
});
