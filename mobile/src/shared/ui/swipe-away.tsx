// A row a finger can swipe away, to either side: a twin of the website's file, with the row on the drawing thread. Up and
// down still scrolls the page. Let go past about a third of its width it slides out, then `onSwipe` runs.
import { EyeOff } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { pick } from "@/shared/phone/haptics";
import { Text } from "@/shared/theme/text";
import { useTw } from "@/shared/theme/tw";
import { useStyles, useTheme, type Theme } from "@/shared/theme/theme";
import { WORDS } from "./window-bits";

const OUT = { duration: 180, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.Never } as const;

export function SwipeAway({ onSwipe, label, children, className }: { onSwipe: () => void; label: string; children: ReactNode; className?: string }) {
  const s = useStyles(make);
  const { c } = useTheme();
  const tw = useTw();
  const x = useSharedValue(0), wide = useSharedValue(1);
  const far = useSharedValue(false);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // The pan takes the finger over from a press under it, so a swipe is never also a tap.
  const swipe = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-10, 10])
    .onUpdate((e) => {
      "worklet";
      x.value = e.translationX;
      const now = Math.abs(e.translationX) >= Math.min(120, wide.value * 0.35);
      if (now === far.value) return;
      far.value = now;
      if (now) scheduleOnRN(pick);
    })
    .onFinalize((e, ok) => {
      "worklet";
      if (!ok || !far.value) {
        x.value = calm ? 0 : withTiming(0, OUT);
        return;
      }
      x.value = withTiming(Math.sign(e.translationX) * wide.value, { ...OUT, duration: calm ? 0 : 180 }, (done) => {
        "worklet";
        if (done) scheduleOnRN(onSwipe);
      });
    });
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }], opacity: Math.max(0.35, 1 - Math.abs(x.value) / wide.value) }));
  // What is under the row shows only while it moves: a see-through row would show it always.
  const under = useAnimatedStyle(() => ({ opacity: x.value ? 1 : 0 }));
  const words = (
    <View style={s.side}>
      <EyeOff size={14} color={c.muted} />
      <Text style={s.words}>{label}</Text>
    </View>
  );
  return (
    <View
      style={[s.box, tw(className ?? "")]}
      onLayout={(e) => void (wide.value = e.nativeEvent.layout.width || 1)}
      accessibilityActions={[{ name: "swipe", label }]}
      onAccessibilityAction={() => onSwipe()}
    >
      <Animated.View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[s.under, under]}>
        {words}
        {words}
      </Animated.View>
      <GestureDetector gesture={swipe}>
        <Animated.View collapsable={false} style={[{ backgroundColor: c.card }, row]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const make = ({ c }: Theme) =>
  StyleSheet.create({
    box: { overflow: "hidden", borderRadius: c.radius.lg },
    under: { ...StyleSheet.absoluteFill, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, backgroundColor: c.chip },
    side: { flexDirection: "row", alignItems: "center", gap: 6 },
    words: { ...WORDS, fontSize: 12, lineHeight: 18, fontWeight: "500", color: c.muted },
  });
