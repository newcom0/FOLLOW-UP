// Small pieces every screen uses: a status pill, a progress bar and a person's avatar. Memoized, because they sit
// inside long lists.
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import type { StatusTone, User } from "@/shared/api/types";
import { pickName, useFmt } from "../lib/i18n";
import { useTheme } from "../lib/theme";
import { Txt } from "./txt";

/** A soft coloured label in a status family's colours (never looks like a button). */
export const Pill = memo(function Pill({ tone, label }: { tone: StatusTone; label: string }) {
  const { c } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: c.st[tone].bg }]}>
      <Txt size={12} weight="medium" style={{ color: c.st[tone].ink }}>
        {label}
      </Txt>
    </View>
  );
});

/** 0–1 filled, from the start of the reading direction. */
export const ProgressBar = memo(function ProgressBar({ value, label, done }: { value: number; label: string; done?: boolean }) {
  const { c } = useTheme();
  const v = Math.max(0, Math.min(1, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={[styles.track, { backgroundColor: c.chip }]}
    >
      <View style={[styles.fill, { width: `${v * 100}%`, backgroundColor: done ? c.st.done.ink : c.accent }]} />
    </View>
  );
});

/** The person's initial on their colour (pictures come with the profile screen). */
export const Avatar = memo(function Avatar({ user, size = 28 }: { user: Pick<User, "id" | "name" | "name_en">; size?: number }) {
  const { c } = useTheme();
  const { lang } = useFmt();
  const tone = c.av[(user.id - 1) % c.av.length];
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: tone.bg }]} accessible={false}>
      <Txt size={Math.round(size * 0.42)} weight="semibold" style={{ color: tone.ink, textAlign: "center", lineHeight: size }}>
        {pickName(lang, user.name, user.name_en).trim().charAt(0)}
      </Txt>
    </View>
  );
});

const styles = StyleSheet.create({
  pill: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 1, alignSelf: "flex-start" },
  track: { height: 6, borderRadius: 3, overflow: "hidden", flexDirection: "row" },
  fill: { height: 6, borderRadius: 3 },
  avatar: { alignItems: "center", justifyContent: "center" },
});
