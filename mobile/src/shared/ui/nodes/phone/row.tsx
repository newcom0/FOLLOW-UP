// One circle of a phone's page: on the line, with its name and what matters of it beside it. The whole row is pressed; held,
// it says more (../details.tsx); and what can be finished is finished by pulling its row aside.
import { Check, Star } from "lucide-react";
import { memo, useRef } from "react";
import { Pressable, StyleSheet, View, type HostInstance } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { interpolate, ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { MapNode } from "@web/shared/ui/nodes/node-map";
import { useFmt } from "@/shared/lib/i18n";
import { done, pick, tap } from "@/shared/phone/haptics";
import { Text } from "@/shared/theme/text";
import { useTheme } from "@/shared/theme/theme";
import { FONT } from "@/shared/theme/tw";
import { halo } from "../circle";
import { Ball, OnLine, Piece, WORDS_X } from "./line";
import { useTablet } from "./size";

/** Its circle, on a phone and on a tablet. */
const DISC = 50, WIDE = 56;
/** Pulled so far, it is let go into "completed". */
const FAR = 84;
const BACK = { mass: 1, stiffness: 320, damping: 30, reduceMotion: ReduceMotion.Never } as const;
export const LARGEST = 1.2;

export interface RowProps {
  node: MapNode;
  tone: number;
  last: boolean;
  /** The one that takes the finished ones, when this one may go there. */
  takes?: string;
  onOpen: (node: MapNode, tone: number) => void;
  onHold: (node: MapNode, at: HostInstance | null) => void;
}

export const Row = memo(function Row({ node, tone, last, takes, onOpen, onHold }: RowProps) {
  const theme = useTheme(), { c } = theme, { tr, lang } = useFmt(), rtl = lang === "ar";
  const disc = useRef<HostInstance>(null), tablet = useTablet();
  const { badge, kids, mark, ...plain } = node, edge = halo(theme), way = rtl ? -1 : 1;
  const finish = takes && node.finish, pulls = !!finish;
  const x = useSharedValue(0), ready = useSharedValue(false);
  const end = (go: boolean) => {
    if (!go || !finish) return;
    done();
    finish(() => {}, takes!);
  };
  // A finger that goes aside is no press, also the wrong way or on a row that has nothing to finish: then the row only gives a little.
  const pull = usePanGesture({
    activeOffsetX: [-18, 18],
    failOffsetY: [-14, 14],
    onUpdate: (e) => {
      "worklet";
      const by = pulls ? e.translationX * way : 0;
      x.value = (by < 0 ? Math.max(-GIVES, by * 0.12) : by < FAR ? by : FAR + (by - FAR) * 0.35) * way;
      if (by >= FAR !== ready.value) {
        ready.value = by >= FAR;
        if (ready.value) scheduleOnRN(pick);
      }
    },
    onDeactivate: (e) => {
      "worklet";
      if (ready.value && !e.canceled) scheduleOnRN(end, true);
    },
    onFinalize: () => {
      "worklet";
      ready.value = false;
      x.value = withSpring(0, BACK);
    },
  });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const under = useAnimatedStyle(() => ({ opacity: interpolate(x.value * way, [8, 40], [0, 1], "clamp"), transform: [{ scale: ready.value ? 1.08 : interpolate(x.value * way, [0, FAR], [0.7, 1], "clamp") }] }));

  const row = (
    <Animated.View style={pulls ? moved : undefined}>
      <Pressable
        onPress={() => {
          tap();
          onOpen(node, tone);
        }}
        onLongPress={() => {
          pick();
          onHold(node, disc.current);
        }}
        delayLongPress={320}
        accessibilityRole={node.checked !== undefined ? "checkbox" : node.href ? "link" : "button"}
        accessibilityLabel={[node.label, node.note, node.hint ?? (badge ? String(badge) : undefined)].filter(Boolean).join("، ")}
        accessibilityState={{ checked: node.checked }}
        accessibilityActions={[{ name: "activate" }, { name: "longpress", label: tr("التفاصيل", "Details") }, ...(finish ? [{ name: "finish", label: tr("أكملها", "Complete it") }] : [])]}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === "finish" ? end(true) : e.nativeEvent.actionName === "longpress" ? onHold(node, disc.current) : onOpen(node, tone))}
        testID={`node:${node.key}`}
        style={[s.row, tablet && s.high]}
      >
        {({ pressed }) => (
          <>
            {pressed && <View style={[s.lit, { backgroundColor: c.chip }]} />}
            <OnLine>
              <View ref={disc} collapsable={false} style={{ transform: [{ scale: pressed ? 0.94 : 1 }] }}>
                <Ball node={plain as MapNode} size={tablet ? WIDE : DISC} tone={tone} up down={!last} />
              </View>
            </OnLine>
            <View style={[s.words, tablet ? s.near : s.wide]}>
              <Text maxFontSizeMultiplier={LARGEST} numberOfLines={2} style={[s.name, tablet && s.nameBig, edge, { color: node.look === "done" ? c.muted : c.text }]}>
                {node.label}
              </Text>
              {!!node.note && (
                <Text maxFontSizeMultiplier={LARGEST} numberOfLines={1} style={[s.note, tablet && s.noteBig, edge, { color: node.alert ? c.danger : c.muted }]}>
                  {node.note}
                </Text>
              )}
            </View>
            {!!kids?.length && (
              <View style={s.kids}>
                {kids.slice(0, 3).map((k, i) => (
                  <View key={k.key} style={[s.kid, { backgroundColor: c.bg, zIndex: 3 - i }]}>
                    <Ball node={{ ...k, kids: undefined, badge: undefined, person: undefined }} size={26} tone={i} />
                  </View>
                ))}
                {kids.length > 3 && <Text maxFontSizeMultiplier={1} style={[s.rest, { color: c.muted }]}>{`+${kids.length - 3}`}</Text>}
              </View>
            )}
            {mark?.on && <Star size={17} color={c.text} fill={c.text} />}
            {!!badge && (
              <View style={[s.badge, { backgroundColor: c.text }]}>
                <Text allowFontScaling={false} style={[s.count, { color: c.bg }]}>{badge > 99 ? "99+" : badge}</Text>
              </View>
            )}
          </>
        )}
      </Pressable>
    </Animated.View>
  );
  return (
    <View>
      <Piece bottom={last ? "50%" : 0} />
      {pulls && (
        <Animated.View pointerEvents="none" style={[s.under, under]}>
          <View style={[s.tick, { backgroundColor: c.text }]}>
            <Check size={20} color={c.bg} strokeWidth={2.6} />
          </View>
        </Animated.View>
      )}
      <GestureDetector gesture={pull}>{row}</GestureDetector>
    </View>
  );
});

/** How far a row gives the wrong way. */
const GIVES = 10;

const s = StyleSheet.create({
  row: { minHeight: 70, flexDirection: "row", alignItems: "center", paddingEnd: 16, paddingVertical: 8, gap: 0 },
  high: { minHeight: 82 },
  nameBig: { fontSize: 16.5, lineHeight: 23 },
  noteBig: { fontSize: 13.5, lineHeight: 19 },
  lit: { position: "absolute", top: 3, bottom: 3, start: WORDS_X - 10, end: 8, borderRadius: 14 },
  words: { minWidth: 0, gap: 1, paddingEnd: 8 },
  wide: { flex: 1 },
  // On a tablet its number stands beside its name: at the far end it would seem to be the next column's.
  near: { flexShrink: 1 },
  name: { fontFamily: FONT, fontWeight: "600", fontSize: 15, lineHeight: 21, textAlign: "auto" },
  note: { fontFamily: FONT, fontWeight: "400", fontSize: 12.5, lineHeight: 18 },
  kids: { flexDirection: "row", alignItems: "center", paddingStart: 8, marginEnd: 4 },
  kid: { marginStart: -8, padding: 2, borderRadius: 15 },
  rest: { fontFamily: FONT, fontWeight: "600", fontSize: 11.5, lineHeight: 16, marginStart: 4 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", marginStart: 6 },
  count: { fontFamily: FONT, fontWeight: "600", fontSize: 11.5, lineHeight: 16, includeFontPadding: false },
  under: { position: "absolute", top: 0, bottom: 0, start: 20, justifyContent: "center" },
  tick: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
