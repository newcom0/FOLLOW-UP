// A wheel of values, one under another, that a finger turns: the middle one is chosen. For hours, minutes, months, years.
import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Text } from "@/shared/theme/text";
import { fade, useStyles, type Theme } from "@/shared/theme/theme";
import { WORDS } from "@/shared/ui/window-bits";
import { pick } from "./haptics";

const ROW = 44, SEEN = 5;
/** Rows and days are as high as they are: with a large font on the phone their words grow only so far, as the pages' do. */
export const LARGEST = 1.15;
export const WHEEL_HIGH = ROW * SEEN;

export const Wheel = memo(function Wheel({ values, at, onTurn, label, wide }: { values: readonly string[]; at: number; onTurn: (i: number) => void; label: string; wide?: boolean }) {
  const s = useStyles(make);
  const list = useRef<FlatList<string>>(null);
  const now = useSharedValue(at), last = values.length - 1;
  const mine = useRef(at);
  // Each stop by itself: a step is rounded to whole pixels, and a hundred years of halves are half a row.
  const stops = useMemo(() => Array.from({ length: last + 1 }, (_, i) => i * ROW), [last]);
  const turned = (i: number) => {
    pick();
    mine.current = i;
    onTurn(i);
  };
  const to = (i: number, animated = true) => list.current?.scrollToOffset({ offset: Math.min(last, Math.max(0, i)) * ROW, animated });
  // Put somewhere else by its owner (a month that has no such value). At once: a moment later the finger may have turned it
  // further, and that would look like the owner's wish too and stop the wheel.
  useLayoutEffect(() => {
    if (at === mine.current) return;
    mine.current = at;
    now.value = at;
    to(at, false);
  });
  const onScroll = useAnimatedScrollHandler((e) => {
    const i = Math.min(last, Math.max(0, Math.round(e.contentOffset.y / ROW)));
    if (i === now.value) return;
    now.value = i;
    scheduleOnRN(turned, i);
  });
  return (
    <View
      style={[s.wheel, wide && s.wide]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: values[at] }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => to(at + (e.nativeEvent.actionName === "increment" ? 1 : -1))}
    >
      <Animated.FlatList
        ref={list}
        data={values as string[]}
        keyExtractor={(_, i) => String(i)}
        getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
        initialScrollIndex={at}
        renderItem={({ item, index }) => (
          <Pressable onPress={() => to(index)} style={s.row}>
            <Text maxFontSizeMultiplier={LARGEST} style={[s.value, index === at && s.on]}>{item}</Text>
          </Pressable>
        )}
        extraData={at}
        onScroll={onScroll}
        scrollEventThrottle={16}
        snapToOffsets={stops}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        initialNumToRender={SEEN + 2}
        windowSize={5}
        contentContainerStyle={s.room}
      />
      <View pointerEvents="none" style={[s.shade, s.top]} />
      <View pointerEvents="none" style={[s.shade, s.bottom]} />
      <View pointerEvents="none" style={s.middle} />
    </View>
  );
});

const make = ({ c }: Theme) =>
  StyleSheet.create({
    wheel: { height: WHEEL_HIGH, width: 74 },
    wide: { flex: 1 },
    room: { paddingVertical: (ROW * (SEEN - 1)) / 2 },
    row: { height: ROW, alignItems: "center", justifyContent: "center" },
    value: { ...WORDS, fontSize: 17, lineHeight: 26, color: c.muted, fontVariant: ["tabular-nums"] },
    on: { fontWeight: "600", color: c.text, fontSize: 19 },
    middle: { position: "absolute", left: 0, right: 0, top: (WHEEL_HIGH - ROW) / 2, height: ROW, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line },
    // The far ones go away into the paper.
    shade: { position: "absolute", left: 0, right: 0, height: ROW * 1.7 },
    top: { top: 0, backgroundImage: `linear-gradient(to bottom, ${c.card}, ${fade(c.card, 0)})` },
    bottom: { bottom: 0, backgroundImage: `linear-gradient(to top, ${c.card}, ${fade(c.card, 0)})` },
  });
