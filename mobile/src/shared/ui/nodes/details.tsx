// What a circle is about, in a card beside it while a finger rests on it (on the website: with the mouse on it), and after
// the finger has left, until the next touch. It stands where it covers the least of the others (layout.ts, cardSpot()),
// and a line goes from it to its circle.
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { Text } from "@/shared/theme/text";
import { mix, themeOf, type Theme } from "@/shared/theme/theme";
import { FONT } from "@/shared/theme/tw";
import { cardSpot, type Rect } from "./layout";

/** How many of a circle's last things its card names. */
const LINES = 4;

export function Details({ node, look, me, others, field, calm, onPlace }: { node: MapNode; look: Theme["look"]; /** Its circle and the others, on the map's box. */ me: Rect; others: Rect[]; /** The box, and what of it is under the bars. */ field: { w: number; h: number; top: number; bottom: number }; calm: boolean; /** Where it stands: its line goes there. */ onPlace: (at: Rect | null) => void }) {
  const { c, dark } = themeOf(look, "window");
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const come = useSharedValue(0);
  const shown = useAnimatedStyle(() => ({ opacity: come.value, transform: [{ scale: 0.96 + 0.04 * come.value }] }));
  useEffect(() => () => onPlace(null), [onPlace]);
  const place = (w: number, h: number) => {
    const inner = { w: field.w, h: field.h - field.top - field.bottom }, down = (r: Rect): Rect => ({ ...r, t: r.t - field.top, b: r.b - field.top });
    const spot = cardSpot({ w, h }, down(me), others.map(down), inner, 24), y = spot.y + field.top;
    setAt({ x: spot.x, y });
    onPlace({ l: spot.x, r: spot.x + w, t: y, b: y + h });
    come.value = calm ? 1 : withTiming(1, { duration: 160 });
  };

  const { more = [], lines = [] } = node;
  // What is said of it to who can't see it, where nothing else is known.
  const about = node.about ?? (!node.note && !more.length && !lines.length ? node.hint : undefined);
  const muted = { color: mix(c.text, c.card, 0.72) }, text = { color: c.text }, line = { borderTopColor: c.line, borderTopWidth: 1 };
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" onLayout={(e) => place(e.nativeEvent.layout.width, e.nativeEvent.layout.height)} style={[s.card, { maxWidth: Math.min(304, field.w - 16), backgroundColor: c.card, borderColor: dark ? mix(c.text, c.card, 0.85) : c.text }, at ? { left: at.x, top: at.y } : { left: 0, top: 0 }, shown]}>
      <Text style={[s.name, text]}>{node.label}</Text>
      {!!node.note && <Text style={[s.line, muted]}>{node.note}</Text>}
      {!!about && <Text style={[s.line, text, { marginTop: 4 }]}>{about}</Text>}
      {more.length > 0 && (
        <View style={{ marginTop: 7 }}>
          {more.map((m) => (
            <View key={m.label} style={[s.fact, line]}>
              <Text style={[s.line, muted]}>{m.label}</Text>
              <Text style={[s.value, { color: m.bad ? c.danger : c.text }]}>{m.value}</Text>
            </View>
          ))}
        </View>
      )}
      {lines.length > 0 && (
        <View style={[line, { marginTop: 7, paddingTop: 8, gap: 6 }]}>
          {lines.slice(0, LINES).map((l, i) => (
            <View key={i}>
              <Text numberOfLines={2} style={[s.line, text]}>
                {l.text}
              </Text>
              {!!l.note && <Text style={[s.line, muted, { fontSize: 12 }]}>{l.note}</Text>}
            </View>
          ))}
        </View>
      )}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  card: { position: "absolute", zIndex: 9, minWidth: 176, paddingTop: 12, paddingBottom: 14, paddingHorizontal: 16, borderWidth: 2, borderRadius: 20, gap: 2 },
  name: { fontFamily: FONT, fontWeight: "600", fontSize: 14.5, lineHeight: 20 },
  line: { fontFamily: FONT, fontWeight: "400", fontSize: 13, lineHeight: 19.5 },
  fact: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 22, paddingVertical: 3.5 },
  value: { flexShrink: 1, fontFamily: FONT, fontWeight: "600", fontSize: 13, lineHeight: 19.5 },
});
