// A short message at the bottom after an action ("TSK-4 moved to Done", or what went wrong), gone after a few seconds.
// toast() can be called from anywhere; <Toasts /> sits once in the root layout and draws the latest one.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Animated, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../lib/theme";
import { Txt } from "./txt";

type Tone = "success" | "info" | "danger";
let current: { id: number; text: string; tone: Tone } | null = null;
const listeners = new Set<() => void>();
let next = 1;

export function toast(text: string, tone: Tone = "success") {
  current = { id: next++, text, tone };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function Toasts() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const item = useSyncExternalStore(subscribe, () => current);
  const [shown, setShown] = useState(item);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!item) return;
    setShown(item);
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    const t = setTimeout(() => Animated.timing(fade, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setShown(null)), 3200);
    return () => clearTimeout(t);
  }, [item, fade]);

  if (!shown) return null;
  const bg = shown.tone === "danger" ? c.danger : c.text;
  const ink = shown.tone === "danger" ? c.dangerSoft : c.bg;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.toast, { bottom: insets.bottom + 96, backgroundColor: bg, opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}
    >
      <Txt size={14} weight="medium" style={{ color: ink }}>
        {shown.text}
      </Txt>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: { position: "absolute", left: 16, right: 16, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, elevation: 8 },
});
