// The small parts of the app's own windows (dialog.tsx, nodes/map-window.tsx, phone/pickers.tsx), in the website's sizes
// (app/windows.css): the words of a title, the round buttons beside it, and the buttons at the foot (button.tsx).
import { X, type LucideIcon } from "lucide-react";
import { Children, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { useFmt } from "@/shared/lib/i18n";
import { Text } from "@/shared/theme/text";
import { FONT } from "@/shared/theme/tw";
import { useStyles, useTheme, type Theme } from "@/shared/theme/theme";

/** The app's letters. Without "visible" a phone cuts the tails of the last line (في, أوضح) at the edge of its line. */
export const WORDS = { fontFamily: FONT, overflow: "visible" } as const;

export const isWords = (n: ReactNode) => Children.toArray(n).every((c) => typeof c === "string" || typeof c === "number");
/** What may be plain words or something drawn: words need a <Text> round them on a phone. */
export function Words({ children, style, lines, header }: { children: ReactNode; style?: StyleProp<TextStyle>; lines?: number; header?: boolean }) {
  if (children === null || children === undefined || children === false || children === "") return null;
  const role = header ? ("header" as const) : undefined;
  if (isWords(children))
    return (
      <Text accessibilityRole={role} numberOfLines={lines} style={style}>
        {children}
      </Text>
    );
  return (
    <View accessibilityRole={role} style={{ flexShrink: 1 }}>
      {children}
    </View>
  );
}

/** A round button with an icon, 40 points as on the website; the finger's place round it is 48. */
export function RoundButton({ icon: Icon, label, onPress, size = 18, disabled, flip, expanded }: { icon: LucideIcon; label: string; onPress: () => void; size?: number; disabled?: boolean; flip?: boolean; expanded?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, expanded }}
      style={({ pressed }) => [bits.round, pressed && { backgroundColor: c.chip }, disabled && bits.off]}
    >
      <Icon size={size} color={c.muted} strokeWidth={2} style={(flip ? bits.flip : undefined) as never} />
    </Pressable>
  );
}

/** The title of a window, with its buttons and its ✕. `side`: the space at the sides of what is in it. */
export function WindowHead({ title, side, onClose, children, lines = 3 }: { title?: ReactNode; side: number; onClose: () => void; children?: ReactNode; lines?: number }) {
  const s = useStyles(make);
  const { tr } = useFmt();
  return (
    <View style={[s.head, { paddingStart: side }]}>
      <View style={s.title}>
        <Words header lines={lines} style={s.titleWords}>
          {title}
        </Words>
      </View>
      {children}
      <RoundButton icon={X} size={19} label={tr("إغلاق", "Close")} onPress={onClose} />
    </View>
  );
}

/** A button at the foot: the main thing filled, the others with a line round them. */
export function FootButton({ children, onPress, kind = "second", disabled, grow, style }: { children: ReactNode; onPress: () => void; kind?: "main" | "second" | "danger"; disabled?: boolean; grow?: boolean; style?: StyleProp<ViewStyle> }) {
  const s = useStyles(make);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [s.button, s[kind], pressed && s[`${kind}In`], grow && bits.grow, disabled && bits.off, style]}
    >
      <Text numberOfLines={1} style={[s.label, s[`${kind}Label`]]}>
        {children}
      </Text>
    </Pressable>
  );
}

const bits = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  off: { opacity: 0.4 },
  flip: { transform: [{ scaleX: -1 }] },
  grow: { flex: 1 },
});
const make = ({ c, dark, world }: Theme) =>
  StyleSheet.create({
    head: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 60, paddingTop: 15, paddingBottom: 7, paddingEnd: 10 },
    title: { flex: 1, minWidth: 0, marginEnd: 4 },
    titleWords: { ...WORDS, fontWeight: "600", fontSize: 18, lineHeight: 27, color: c.text },
    button: { minHeight: 44, paddingHorizontal: 18, borderRadius: c.radius.lg, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "transparent" },
    main: { backgroundColor: c.accent },
    mainIn: { backgroundColor: c.accentHover },
    second: { backgroundColor: c.card, borderColor: c.line },
    secondIn: { backgroundColor: c.chip },
    danger: { backgroundColor: c.danger },
    dangerIn: { opacity: 0.85 },
    label: { ...WORDS, fontWeight: "500", fontSize: 14.5, lineHeight: 22 },
    mainLabel: { color: c.onAccent },
    secondLabel: { color: c.text },
    // The red of the dark looks is light: its words are dark (app/nodes.css).
    dangerLabel: { color: dark || world ? "#2b0c09" : c.card },
  });
