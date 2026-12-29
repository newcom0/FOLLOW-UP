// Short messages near the bottom of the screen ("Saved", "Sent for approval"), over the app's bar and over every window
// that is open. A twin of the website's file: the same provider and the same looks. On a phone each is also felt, and a
// finger can push it away.
import { useCallback, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { AccessibilityInfo, Platform, StyleSheet } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";
import { initialWindowMetrics } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { useKeyboard } from "@/shared/phone/keyboard";
import { GROUND, topLayer, useTopLayer } from "@/shared/phone/layers";
import { done, pick, warn } from "@/shared/phone/haptics";
import { useFmt } from "@/shared/lib/i18n";
import { useLook } from "@/shared/lib/look";
import { Text } from "@/shared/theme/text";
import { themeOf } from "@/shared/theme/theme";
import { WORDS } from "./window-bits";
import { ToastContext, type ToastTone } from "./use-toast";

interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
  born: number;
}
const LIFE = 4000, OUT = 180;
let toasts: Toast[] = [];
let count = 0;
const listeners = new Set<() => void>();
const set = (next: Toast[]) => {
  toasts = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const all = () => toasts;
const drop = (id: number) => set(toasts.filter((t) => t.id !== id));

/** The website gives this function to its parts through useToast(). */
export function showToast(text: string, tone: ToastTone = "success") {
  const id = ++count;
  set([...toasts.slice(-2), { id, text, tone, born: Date.now() }]);
  (tone === "success" ? done : tone === "danger" ? warn : pick)();
  if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(text);
  setTimeout(() => drop(id), LIFE + OUT);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const show = useCallback((text: string, tone?: ToastTone) => showToast(text, tone), []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <GroundToasts />
    </ToastContext.Provider>
  );
}
/** Those over a page or a window on the map: with the keyboard up, over it and over the line one writes in. */
function GroundToasts() {
  const keys = useKeyboard(() => topLayer() === GROUND);
  return <ToastHost layer={GROUND} keys={keys} foot />;
}

/** Where a layer shows them, while it is the one on top. `keys`: how much of it the keyboard covers; `foot`: its buttons stand on that. */
export function ToastHost({ layer, keys = 0, foot }: { layer: string; keys?: number; foot?: boolean }) {
  const list = useSyncExternalStore(subscribe, all);
  const top = useTopLayer();
  const inset = initialWindowMetrics?.insets.bottom ?? 0;
  if (top !== layer || !list.length) return null;
  return (
    // A root of its own for the fingers: the provider may stand outside the app's.
    <GestureHandlerRootView pointerEvents="box-none" accessibilityLiveRegion="polite" style={[styles.place, { bottom: keys > 0 ? keys + (foot ? 80 : 12) : 88 + inset }]}>
      {list.map((t) => (
        <Message key={t.id} toast={t} />
      ))}
    </GestureHandlerRootView>
  );
}

function Message({ toast }: { toast: Toast }) {
  const theme = themeOf(useLook(), "page"), { c } = theme;
  const { lang } = useFmt();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // One that was there already (its window closed under it) does not come in again.
  const fresh = Date.now() - toast.born < 200;
  const up = useSharedValue(fresh && !calm ? 0 : 1);
  const x = useSharedValue(0);
  useEffect(() => {
    const left = Math.max(0, LIFE - (Date.now() - toast.born));
    if (!calm) up.value = withSpring(1, { mass: 1, stiffness: 420, damping: 32, reduceMotion: ReduceMotion.Never });
    const t = setTimeout(() => (up.value = withTiming(0, { duration: calm ? 0 : OUT, reduceMotion: ReduceMotion.Never })), left);
    return () => clearTimeout(t);
  }, [calm, toast.born, up]);
  const id = toast.id;
  const push = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-24, 24])
    .onUpdate((e) => {
      "worklet";
      x.value = e.translationX;
    })
    .onEnd((e) => {
      "worklet";
      const land = e.translationX + e.velocityX * 0.15;
      if (Math.abs(land) < 90) {
        x.value = withSpring(0, { mass: 1, stiffness: 420, damping: 32, reduceMotion: ReduceMotion.Never });
        return;
      }
      x.value = withTiming(Math.sign(land) * 460, { duration: 160, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.Never });
      up.value = withDelay(120, withTiming(0, { duration: 60, reduceMotion: ReduceMotion.Never }, (done) => {
        "worklet";
        if (done) scheduleOnRN(drop, id);
      }));
    });
  const moves = useAnimatedStyle(() => ({ opacity: Math.min(1, up.value), transform: [{ translateX: x.value }, { translateY: (1 - up.value) * 18 }] }));
  const [bg, ink] = toast.tone === "danger" ? [c.danger, theme.dark || theme.world ? "#2b0c09" : c.card] : toast.tone === "info" ? [c.accent, c.onAccent] : [c.text, c.bg];
  return (
    <GestureDetector gesture={push}>
      <Animated.View collapsable={false} accessibilityRole="alert" style={[styles.message, { backgroundColor: bg, borderRadius: Math.min(22, c.radius.xl) }, moves]}>
        <Text style={[styles.words, { color: ink, writingDirection: lang === "ar" ? "rtl" : "ltr" }]}>{toast.text}</Text>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  place: { position: "absolute", left: 16, right: 16, alignItems: "center", gap: 8 },
  message: { maxWidth: 480, paddingHorizontal: 18, paddingVertical: 11, boxShadow: "0 8px 18px -6px rgba(0, 0, 0, 0.28)" },
  words: { ...WORDS, fontWeight: "500", fontSize: 14, lineHeight: 21, textAlign: "center" },
});
