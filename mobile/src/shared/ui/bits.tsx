// Small pieces every screen uses: a status pill, a progress bar and a person's avatar. Memoized, because they sit
// inside long lists.
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import type { Priority, StatusTone, User } from "@/shared/api/types";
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
/** `planned`: where the plan says it should be today (0–1), drawn as a thin mark across the bar (the website's too). */
export const ProgressBar = memo(function ProgressBar({ value, label, done, planned }: { value: number; label: string; done?: boolean; planned?: number }) {
  const { c } = useTheme();
  const v = Math.max(0, Math.min(1, value));
  const p = planned === undefined ? undefined : Math.max(0, Math.min(1, planned));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={[styles.track, { backgroundColor: c.chip }]}
    >
      <View style={[styles.fill, { width: `${v * 100}%`, backgroundColor: done ? c.st.done.ink : c.accent }]} />
      {p !== undefined && <View style={[styles.plan, { start: `${p * 100}%`, backgroundColor: c.text }]} />}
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
  plan: { position: "absolute", top: 0, bottom: 0, width: 2, marginStart: -1, opacity: 0.55 },
  avatar: { alignItems: "center", justifyContent: "center" },
});

/** The priority labels and colours, as on the website (shared/ui/tones.ts): high in the blocked red, medium in amber. */
export const PRIORITY = {
  high: { ar: "عالية", en: "High", tone: "blocked" },
  medium: { ar: "متوسطة", en: "Medium", tone: "review" },
  low: { ar: "منخفضة", en: "Low", tone: "new" },
} as const satisfies Record<Priority, { ar: string; en: string; tone: StatusTone }>;

export const PriorityPill = memo(function PriorityPill({ priority }: { priority: Priority }) {
  const { tr } = useFmt();
  const p = PRIORITY[priority];
  return <Pill tone={p.tone} label={tr(p.ar, p.en)} />;
});
