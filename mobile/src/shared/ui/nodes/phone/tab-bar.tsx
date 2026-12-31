// The bar at the bottom of the Nodes design on a phone: the home and the four sections this person needs most. Its upper edge
// is the map's line, and the open one hangs from it as a circle, which goes along the line to the next one.
import { House } from "lucide-react";
import { memo, useEffect, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { useFmt } from "@/shared/lib/i18n";
import { useCalm } from "@/shared/phone/calm";
import { tap } from "@/shared/phone/haptics";
import { Text } from "@/shared/theme/text";
import { useTheme } from "@/shared/theme/theme";
import { FONT } from "@/shared/theme/tw";
import { Face, paintOf } from "../circle";
import { flare, THICK } from "./line";
import { useTablet } from "./size";

export const BAR = 62;
/** All of it: over the phone's own line at the bottom, and never with its words on the very edge (a window that floats). */
export const barOf = (inset: number) => BAR + Math.max(inset, 8);
const DISC = 36, MID = 27, W = 60;
/** On a tablet its pages stand together in the middle, as far from each other as a hand is used to. */
const WIDEST = 640;
const GOES = { mass: 1, stiffness: 260, damping: 26, reduceMotion: ReduceMotion.Never } as const;

export const TabBar = memo(function TabBar({ tabs, at, inset, onPress }: { tabs: MapNode[]; /** The key of the open one; "" on a page of none of them. */ at: string; inset: number; onPress: (tab: MapNode | null) => void }) {
  const theme = useTheme(), { c } = theme, { tr, lang } = useFmt(), rtl = lang === "ar", calm = useCalm();
  // As wide as the screen, so that the circle is at its place from the first moment.
  const screen = useWindowDimensions().width, [wide, setWide] = useState(screen);
  const all = [{ key: "home", label: tr("الرئيسية", "Home"), face: <House /> } as MapNode, ...tabs];
  const tablet = useTablet(), group = Math.min(wide, WIDEST), one = group / all.length;
  const open = all.findIndex((t) => t.key === at), to = (wide - group) / 2 + (rtl ? all.length - 1 - open : open) * one + one / 2;
  const x = useSharedValue(open < 0 ? 0 : to);
  useEffect(() => {
    if (open < 0) return;
    x.value = calm || !x.value ? to : withSpring(to, GOES);
  }, [to, open, calm, x]);
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: x.value - W / 2 }] }));
  const paint = paintOf({}, theme, all[open]?.tone ?? (open > 0 ? open - 1 : undefined), false);
  return (
    <View accessibilityRole="tablist" onLayout={(e) => setWide(e.nativeEvent.layout.width)} style={{ height: barOf(inset), backgroundColor: c.bg }}>
      <View pointerEvents="none" style={[s.edge, { backgroundColor: c.ndInk }]} />
      {open >= 0 && (
        <Animated.View pointerEvents="none" style={[s.open, place]}>
          <Svg width={W} height={BAR}>
            <Path d={HANGS} fill={c.ndInk} />
            <Path d={MEETS} fill={c.ndInk} />
            <Path d={`M${W / 2 - DISC / 2} ${MID}a${DISC / 2} ${DISC / 2} 0 1 0 ${DISC} 0a${DISC / 2} ${DISC / 2} 0 1 0 ${-DISC} 0Z`} fill={paint.bg} />
          </Svg>
        </Animated.View>
      )}
      <View style={[s.row, { width: group }]}>
        {all.map((t, i) => {
          const on = i === open;
          return (
            <Pressable
              key={t.key}
              onPress={() => {
                tap();
                onPress(i ? t : null);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={[t.label, t.hint].filter(Boolean).join("، ")}
              testID={`tab:${t.key}`}
              style={s.tab}
            >
              <View style={s.face}>
                <Face face={t.face} ink={on ? paint.ink : c.muted} icon={on ? 18 : 22} text={14} person={24} theme={theme} />
                {!!t.badge && (
                  <View style={[s.badge, { backgroundColor: c.danger, borderColor: c.bg }]}>
                    <Text allowFontScaling={false} style={s.count}>{t.badge > 99 ? "99+" : t.badge}</Text>
                  </View>
                )}
              </View>
              <Text maxFontSizeMultiplier={1.1} numberOfLines={1} style={[s.name, tablet && s.big, { color: on ? c.text : c.muted, fontWeight: on ? "600" : "400" }]}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

/** From the bar's edge to the circle: wide where it leaves the line, and wide again where it meets the circle. */
const HANGS = (() => {
  const x = W / 2, w = 3;
  return `M${x - 15} ${THICK}Q${x - w} ${THICK} ${x - w} ${MID - DISC / 2 + 1}H${x + w}Q${x + w} ${THICK} ${x + 15} ${THICK}Z`;
})();
const MEETS = flare(W / 2, MID, DISC / 2, -Math.PI / 2, 5);

const s = StyleSheet.create({
  edge: { position: "absolute", top: 0, left: 0, right: 0, height: THICK },
  open: { position: "absolute", top: 0, left: 0, width: W, height: BAR },
  row: { flexDirection: "row", height: BAR, alignSelf: "center" },
  tab: { flex: 1, alignItems: "center", paddingHorizontal: 2 },
  face: { width: 44, height: MID + DISC / 2, paddingTop: MID - DISC / 2, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: FONT, fontSize: 10.5, lineHeight: 15, includeFontPadding: false },
  big: { fontSize: 12, lineHeight: 16 },
  badge: { position: "absolute", top: 6, end: 0, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 1.5, paddingHorizontal: 3, alignItems: "center", justifyContent: "center" },
  count: { fontFamily: FONT, fontWeight: "600", fontSize: 10, lineHeight: 13, color: "#ffffff", includeFontPadding: false },
});
