// The website's colour picker for a finger: a square where the colour gets stronger to the right and darker downwards, and
// a rainbow bar under it for the hue. A twin with the same props; the point follows the finger on the drawing thread, and
// the colour is told as it goes. Always left to right, like every colour picker, also in Arabic.
import { useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useFmt } from "@/shared/lib/i18n";
import { scheduleOnRN } from "react-native-worklets";
import { HEX_COLOR, hexToHsv, hsvToHex } from "@web/shared/ui/color-picker";

export { HEX_COLOR, hexToHsv, hsvToHex };

const clamp = (n: number) => {
  "worklet";
  return Math.min(1, Math.max(0, n));
};
const part = (at: number, all: number) => {
  "worklet";
  return clamp(at / Math.max(1, all));
};

/** What a finger does on the square in two directions, a screen reader does by the name of a step: how much stronger, how much lighter. */
const STEPS: Record<string, [strength: number, light: number]> = { increment: [0.1, 0], decrement: [-0.1, 0], lighter: [0, 0.1], darker: [0, -0.1] };

export function ColorPicker({ value, onChange, disabled, label, wide }: { value: string; onChange: (hex: string) => void; disabled?: boolean; label: string; wide?: boolean }) {
  const { tr } = useFmt();
  const hsv = hexToHsv(HEX_COLOR.test(value) ? value : "#8a8f98");
  // The hue is kept here too: a grey, white or black has none, and dragging to a corner must not lose it.
  const [hue, setHue] = useState(hsv.h);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (hsv.s > 0 && hsv.v > 0) setHue(hsv.h);
  }
  const { s, v } = hsv;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [bar, setBar] = useState(0);

  const strong = (x: number, y: number) => onChange(hsvToHex(hue, x, 1 - y));
  // A grey has no hue: moving the bar gives it some colour.
  const turn = (at: number) => {
    const h = Math.round(at * 359);
    setHue(h);
    onChange(hsvToHex(h, s || 1, v || 1));
  };
  const { w, h } = box;
  const onSquare = Gesture.Pan()
    .enabled(!disabled)
    .minDistance(0)
    .onBegin((e) => {
      "worklet";
      scheduleOnRN(strong, part(e.x, w), part(e.y, h));
    })
    .onUpdate((e) => {
      "worklet";
      scheduleOnRN(strong, part(e.x, w), part(e.y, h));
    });
  const onBar = Gesture.Pan()
    .enabled(!disabled)
    .minDistance(0)
    .hitSlop({ top: 14, bottom: 14 })
    .onBegin((e) => {
      "worklet";
      scheduleOnRN(turn, part(e.x, bar));
    })
    .onUpdate((e) => {
      "worklet";
      scheduleOnRN(turn, part(e.x, bar));
    });
  const step = (name: string) => {
    const [by, up] = STEPS[name] ?? [0, 0];
    onChange(hsvToHex(hue, clamp(s + by), clamp(v + up)));
  };

  return (
    <View style={[styles.all, !wide && styles.small, disabled && styles.off]}>
      <GestureDetector gesture={onSquare}>
        <View
          collapsable={false}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: tr(`${value}، القوة ${Math.round(s * 100)}٪، الإضاءة ${Math.round(v * 100)}٪`, `${value}, strength ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }, { name: "lighter", label: tr("أفتح", "Lighter") }, { name: "darker", label: tr("أغمق", "Darker") }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName)}
          onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
          style={[styles.square, wide && styles.high, { backgroundImage: `linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, ${hsvToHex(hue, 1, 1)})` }]}
        >
          <View pointerEvents="none" style={[styles.point, { transform: [{ translateX: s * w - 13 }, { translateY: (1 - v) * h - 13 }], backgroundColor: value }]} />
        </View>
      </GestureDetector>
      <GestureDetector gesture={onBar}>
        <View
          collapsable={false}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={tr("درجة اللون", "Hue")}
          accessibilityValue={{ min: 0, max: 359, now: Math.round(hue) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => turn(clamp((hue + (e.nativeEvent.actionName === "increment" ? 10 : -10)) / 359))}
          onLayout={(e: LayoutChangeEvent) => setBar(e.nativeEvent.layout.width)}
          style={styles.bar}
        >
          <View pointerEvents="none" style={[styles.point, styles.knob, { transform: [{ translateX: (hue / 359) * bar - 13 }], backgroundColor: hsvToHex(hue, 1, 1) }]} />
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 18, direction: "ltr" },
  small: { width: 240, maxWidth: "100%" },
  off: { opacity: 0.5 },
  square: { height: 160, borderRadius: 14, borderWidth: 1, borderColor: "rgba(0, 0, 0, 0.12)" },
  high: { height: 220 },
  bar: { height: 14, borderRadius: 7, backgroundImage: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" },
  point: { position: "absolute", top: 0, left: 0, width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: "#ffffff", boxShadow: "0 0 0 1px rgba(0, 0, 0, 0.35), 0 2px 6px rgba(0, 0, 0, 0.3)" },
  knob: { top: -6 },
});
