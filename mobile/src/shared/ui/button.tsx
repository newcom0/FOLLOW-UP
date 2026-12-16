import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from "react-native";
import { useTheme } from "../lib/theme";
import { Txt } from "./txt";

interface Props extends Omit<PressableProps, "children" | "style"> {
  label: string;
  busy?: boolean;
  kind?: "primary" | "quiet";
}

/** The main action (wine) or a quiet one. 48 high, so a thumb never misses it. */
export function Button({ label, busy, kind = "primary", disabled, ...rest }: Props) {
  const { c } = useTheme();
  const primary = kind === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.base,
        primary ? { backgroundColor: c.accent } : { borderColor: c.line, borderWidth: 1, backgroundColor: c.card },
        (pressed || busy) && { opacity: 0.85 },
      ]}
      {...rest}
    >
      {busy && <ActivityIndicator color={primary ? c.onAccent : c.accent} size="small" />}
      <Txt weight="medium" style={{ color: primary ? c.onAccent : c.text, textAlign: "center" }}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { height: 48, borderRadius: 12, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
});
