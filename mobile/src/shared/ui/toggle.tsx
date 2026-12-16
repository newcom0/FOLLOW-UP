// An on/off switch, like the website's: on, off, or "some" (the knob in the middle) for a group that is only partly on.
// The knob slides to the end of the reading direction, so it follows Arabic and English by itself.
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "../lib/theme";

interface Props {
  value: boolean | "mixed";
  onChange: (on: boolean) => void;
  label: string;
  disabled?: boolean;
}

export const Toggle = memo(function Toggle({ value, onChange, label, disabled }: Props) {
  const { c } = useTheme();
  const at = value === true ? 1 : value === "mixed" ? 0.5 : 0;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={10}
      onPress={() => onChange(value !== true)}
      style={[styles.track, { backgroundColor: value === false ? c.line : c.accent, borderColor: value === false ? c.lineStrong : c.accent, opacity: disabled ? 0.55 : value === "mixed" ? 0.7 : 1 }]}
    >
      <View style={[styles.knob, { start: 1 + at * 20 }]} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  track: { width: 46, height: 26, borderRadius: 13, borderWidth: 1 },
  knob: {
    position: "absolute",
    top: 1,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#ffffff",
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
});
