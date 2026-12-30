// Pulled from its edge, a page goes back to the one before it, as in other apps: the page gives with the finger, and let go
// far enough it goes. (A window does the same itself, and there the page under it is seen: ../../sheet.tsx.)
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useFmt } from "@/shared/lib/i18n";
import { ASIDE } from "../../sheet";

const BACK = { mass: 1, stiffness: 320, damping: 32, reduceMotion: ReduceMotion.Never } as const;
/** So far it has to come, on a phone and on a tablet. */
const FAR = 96;

export function EdgeBack({ onBack, children }: { /** None: there is no page before it. */ onBack?: () => void; children: ReactNode }) {
  const way = useFmt().lang === "ar" ? -1 : 1, x = useSharedValue(0);
  const pull = usePanGesture({
    enabled: !!onBack,
    hitSlop: way > 0 ? { left: 0, width: ASIDE.edge } : { right: 0, width: ASIDE.edge },
    activeOffsetX: way * 12,
    failOffsetY: [-14, 14],
    onUpdate: (e) => {
      "worklet";
      const by = Math.max(0, e.translationX * way);
      x.value = (by < FAR ? by : FAR + (by - FAR) * 0.4) * way;
    },
    onDeactivate: (e) => {
      "worklet";
      if (!e.canceled && (e.translationX * way > FAR || e.velocityX * way > ASIDE.speed)) scheduleOnRN(onBack!);
    },
    onFinalize: () => {
      "worklet";
      x.value = withSpring(0, BACK);
    },
  });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <GestureDetector gesture={pull}>
      <Animated.View collapsable={false} style={[s.page, moved]}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
const s = StyleSheet.create({ page: { flex: 1 } });
