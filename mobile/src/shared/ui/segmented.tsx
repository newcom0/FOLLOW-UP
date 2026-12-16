// A few choices side by side, one picked (day / night / auto; عربي / English).
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "../lib/theme";
import { Txt } from "./txt";

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const { c } = useTheme();
  return (
    <View style={[styles.wrap, { backgroundColor: c.card2, borderColor: c.line }]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={[styles.option, on && { backgroundColor: c.accent }]}
          >
            <Txt size={13} weight="medium" numberOfLines={1} style={[{ textAlign: "center" }, on && { color: c.onAccent }]}>
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", borderWidth: 1, borderRadius: 12, padding: 3, gap: 3 },
  option: { flex: 1, height: 36, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
});
