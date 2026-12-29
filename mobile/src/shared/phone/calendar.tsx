// A month of days to choose from. A finger moves it to the month before and after, in the way of the language; a press on
// its name turns it into two wheels, for a day that is years away (a birthday).
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react-native";
import { memo, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useFmt } from "@/shared/lib/i18n";
import { today } from "@/shared/lib/utils";
import { Text } from "@/shared/theme/text";
import { useStyles, useTheme, type Theme } from "@/shared/theme/theme";
import { RoundButton, WORDS } from "@/shared/ui/window-bits";
import { pick } from "./haptics";
import { LARGEST, Wheel, WHEEL_HIGH } from "./wheel";

const DAY = 44, NAMES = 30;
export const two = (n: number) => String(n).padStart(2, "0");
/** Months counted from year 0, so that one more is always the next one. */
export const monthOf = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
export const isoMonth = (m: number) => `${String(Math.floor(m / 12)).padStart(4, "0")}-${two((m % 12) + 1)}`;

/** The names as the website writes them (lib/format.ts): كانون الأول, December. */
export function useMonths() {
  const { lang } = useFmt();
  return useMemo(() => {
    const f = new Intl.DateTimeFormat(lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { month: "long" });
    return Array.from({ length: 12 }, (_, i) => f.format(new Date(2026, i, 15)));
  }, [lang]);
}

/** The week starts on Saturday, as in the company's calendar (features/advanced/rules.ts). */
const WEEK: [ar: string, en: string][] = [["سبت", "Sat"], ["أحد", "Sun"], ["اثنين", "Mon"], ["ثلاثاء", "Tue"], ["أربعاء", "Wed"], ["خميس", "Thu"], ["جمعة", "Fri"]];

export function MonthWheels({ month, onMonth, min, max }: { month: number; onMonth: (m: number) => void; min?: string; max?: string }) {
  const { tr } = useFmt();
  const names = useMonths();
  const now = Number(today().slice(0, 4)), year = Math.floor(month / 12);
  const from = Math.min(year, min ? Number(min.slice(0, 4)) : now - 100), to = Math.max(year, max ? Number(max.slice(0, 4)) : now + 20);
  const years = useMemo(() => Array.from({ length: to - from + 1 }, (_, i) => String(from + i)), [from, to]);
  return (
    <View style={styles.wheels}>
      <Wheel wide label={tr("الشهر", "Month")} values={names} at={month % 12} onTurn={(i) => onMonth(year * 12 + i)} />
      <Wheel wide label={tr("السنة", "Year")} values={years} at={year - from} onTurn={(i) => onMonth((from + i) * 12 + (month % 12))} />
    </View>
  );
}

/** `onFar`: its wheels are out, and the finger is theirs. */
export function Calendar({ value, onPick, onFar, min, max }: { value: string; onPick: (day: string) => void; onFar?: (far: boolean) => void; min?: string; max?: string }) {
  const { tr, lang } = useFmt();
  const s = useStyles(make);
  const { c } = useTheme();
  const names = useMonths();
  const now = today();
  // With no day yet: this month, or the nearest one that has days to choose.
  const [month, setMonth] = useState(() => monthOf(value || (min && min > now ? min : max && max < now ? max : now)));
  const [first] = useState(month);
  const [far, setFar] = useState(false);
  const [wide, setWide] = useState(0);
  // The months beside it are drawn when the window is up: its coming up does not wait for them.
  const [beside, setBeside] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setBeside(true), 420);
    return () => clearTimeout(t);
  }, []);
  const lowest = min ? monthOf(min) : 0, highest = max ? monthOf(max) : 9999 * 12;
  const way = lang === "ar" ? 1 : -1;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The months stand beside each other on one long strip; the strip moves, a month never does.
  const x = useSharedValue(0), start = useSharedValue(0);
  const home = (month - first) * way * wide;
  useEffect(() => {
    x.value = calm ? home : withSpring(home, { mass: 1, stiffness: 300, damping: 34, overshootClamping: true, reduceMotion: ReduceMotion.Never });
  }, [home, calm, x]);
  const go = (by: number) => {
    const to = Math.min(highest, Math.max(lowest, month + by));
    if (to === month) return void (x.value = withSpring(home, { mass: 1, stiffness: 300, damping: 30, reduceMotion: ReduceMotion.Never }));
    pick();
    setMonth(to);
  };
  const swipe = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-14, 14])
    .onStart(() => {
      "worklet";
      start.value = x.value;
    })
    .onUpdate((e) => {
      "worklet";
      const by = e.translationX * way, stop = by > 0 ? month >= highest : month <= lowest;
      x.value = start.value + (stop ? e.translationX * 0.25 : e.translationX);
    })
    .onEnd((e) => {
      "worklet";
      const land = (e.translationX + e.velocityX * 0.15) * way;
      scheduleOnRN(go, Math.abs(land) > wide * 0.35 ? Math.sign(land) : 0);
    });
  const strip = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  // The wheels may stand on a month without days to choose; folded away, the nearest one that has them is there.
  const fold = () => {
    const to = Math.min(highest, Math.max(lowest, month));
    if (far && to !== month) {
      setMonth(to);
      x.value = (to - first) * way * wide;
    }
    setFar(!far);
    onFar?.(!far);
  };
  const [Before, After] = lang === "ar" ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight];
  const Fold = far ? ChevronUp : ChevronDown;

  return (
    <View>
      <View style={s.head}>
        <Pressable
          onPress={fold}
          accessibilityRole="button"
          accessibilityState={{ expanded: far }}
          accessibilityHint={tr("لاختيار الشهر والسنة", "To choose the month and the year")}
          style={({ pressed }) => [s.name, pressed && { backgroundColor: c.chip }]}
        >
          <Text maxFontSizeMultiplier={LARGEST} style={s.nameWords}>{`${names[month % 12]} ${Math.floor(month / 12)}`}</Text>
          <Fold size={16} color={c.muted} />
        </Pressable>
        {!far && (
          <View style={s.ways}>
            <RoundButton icon={Before} size={20} label={tr("الشهر السابق", "The month before")} onPress={() => go(-1)} disabled={month <= lowest} />
            <RoundButton icon={After} size={20} label={tr("الشهر التالي", "The next month")} onPress={() => go(1)} disabled={month >= highest} />
          </View>
        )}
      </View>
      {far ? (
        <View style={s.far}>
          <MonthWheels month={month} onMonth={setMonth} min={min} max={max} />
        </View>
      ) : (
        <>
          <View style={s.week} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            {WEEK.map(([ar, en]) => (
              <Text key={en} numberOfLines={1} maxFontSizeMultiplier={LARGEST} style={s.weekday}>
                {tr(ar, en)}
              </Text>
            ))}
          </View>
          <GestureDetector gesture={swipe}>
            <View collapsable={false} style={s.days} onLayout={(e) => setWide(e.nativeEvent.layout.width)}>
              <Animated.View style={[StyleSheet.absoluteFill, strip]}>
                {(wide && beside ? [month - 1, month, month + 1] : [month]).map((m) => (
                  <View key={m} style={[s.month, { transform: [{ translateX: -(m - first) * way * wide }] }]} importantForAccessibility={m === month ? "auto" : "no-hide-descendants"} accessibilityElementsHidden={m !== month}>
                    <Month month={m} value={value} now={now} min={min} max={max} onPick={onPick} />
                  </View>
                ))}
              </Animated.View>
            </View>
          </GestureDetector>
        </>
      )}
    </View>
  );
}

const Month = memo(function Month({ month, value, now, min, max, onPick }: { month: number; value: string; now: string; min?: string; max?: string; onPick: (day: string) => void }) {
  const s = useStyles(make);
  const fmt = useFmt();
  const year = Math.floor(month / 12), m = month % 12;
  // Saturday is the first of the week: 6 → 0, Sunday 0 → 1.
  const empty = (new Date(year, m, 1).getDay() + 1) % 7, days = new Date(year, m + 1, 0).getDate();
  return (
    <>
      {Array.from({ length: empty }, (_, i) => (
        <View key={-i - 1} style={s.cell} />
      ))}
      {Array.from({ length: days }, (_, i) => {
        const day = `${isoMonth(month)}-${two(i + 1)}`, on = day === value;
        const off = (!!min && day < min) || (!!max && day > max);
        const rest = (empty + i) % 7 === 6 || (empty + i) % 7 === 0;
        return (
          <Pressable
            key={day}
            disabled={off}
            onPress={() => onPick(day)}
            accessibilityRole="button"
            accessibilityLabel={fmt.weekday(new Date(`${day}T00:00:00`))}
            accessibilityState={{ selected: on, disabled: off }}
            style={s.cell}
          >
            {({ pressed }) => (
              <View style={[s.day, day === now && s.now, pressed && s.pressed, on && s.on]}>
                <Text maxFontSizeMultiplier={LARGEST} style={[s.number, rest && s.rest, off && s.off, on && s.onNumber]}>{i + 1}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </>
  );
});

const styles = StyleSheet.create({ wheels: { flexDirection: "row", gap: 14 } });
const make = ({ c }: Theme) =>
  StyleSheet.create({
    head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 },
    name: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 10, marginStart: -4, borderRadius: 12 },
    nameWords: { ...WORDS, fontWeight: "600", fontSize: 15.5, lineHeight: 24, color: c.text },
    ways: { flexDirection: "row", gap: 4, marginEnd: -6 },
    far: { height: NAMES + DAY * 6, justifyContent: "center", paddingBottom: NAMES + DAY * 6 - WHEEL_HIGH - 30 },
    week: { flexDirection: "row", height: NAMES, alignItems: "center" },
    weekday: { width: `${100 / 7}%`, textAlign: "center", ...WORDS, fontSize: 11, lineHeight: 17, color: c.muted },
    days: { height: DAY * 6, overflow: "hidden" },
    month: { ...StyleSheet.absoluteFill, flexDirection: "row", flexWrap: "wrap", alignContent: "flex-start" },
    cell: { width: `${100 / 7}%`, height: DAY, alignItems: "center", justifyContent: "center" },
    day: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
    now: { borderWidth: 1.5, borderColor: c.lineStrong },
    pressed: { backgroundColor: c.chip },
    on: { backgroundColor: c.accent, borderColor: c.accent },
    number: { ...WORDS, fontWeight: "400", fontSize: 15, lineHeight: 23, color: c.text, fontVariant: ["tabular-nums"] },
    rest: { color: c.muted },
    off: { color: c.faint, opacity: 0.5 },
    onNumber: { color: c.onAccent, fontWeight: "600", opacity: 1 },
  });
