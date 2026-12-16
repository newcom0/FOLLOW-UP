// "Upcoming birthdays" on the monitoring officer's dashboard (the website's UpcomingBirthdays): the next 30 days, today
// first. Each row is a small calendar leaf with the day, the person, the day and month in words, and how far it is.
// Only the day and month, never the year or the age. A row opens the person's performance when the viewer may.
import { router } from "expo-router";
import { Cake } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { User } from "@/shared/api/types";
import { personHref } from "@/shared/lib/access";
import { BIRTHDAY_SOON_DAYS, UPCOMING_DAYS, upcomingBirthdays } from "@/shared/lib/birthday";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Avatar, Txt } from "~/shared/ui";

const SHOWN = 6;

export function Birthdays({ viewer, people, today }: { viewer: User; people: User[]; today: string }) {
  const { c } = useTheme();
  const { tr, lang, day, due, num } = useFmt();
  const [all, setAll] = useState(false);
  const rows = upcomingBirthdays(people, today);
  const shown = all ? rows : rows.slice(0, SHOWN);

  return (
    <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
      <View style={styles.title}>
        <Cake size={17} color={c.accent} />
        <Txt size={17} weight="semibold">
          {tr("أعياد الميلاد القادمة", "Upcoming birthdays")}
        </Txt>
      </View>
      <Txt size={12} tone="muted">
        {tr(`خلال ${num(UPCOMING_DAYS)} يوماً · اليوم والشهر فقط`, `The next ${UPCOMING_DAYS} days · day and month only`)}
      </Txt>
      {rows.length === 0 ? (
        <Txt size={14} tone="muted">
          {tr("لا أعياد ميلاد خلال الأيام الثلاثين القادمة.", "No birthdays in the next 30 days.")}
        </Txt>
      ) : (
        shown.map(({ person, date, days }) => {
          const isToday = days === 0;
          const when = isToday ? tr("اليوم", "today") : days === BIRTHDAY_SOON_DAYS ? tr("بعد أسبوع", "in a week") : due(days);
          const href = personHref(viewer, person);
          return (
            <Pressable
              key={person.id}
              disabled={!href}
              onPress={() => router.push({ pathname: "/performance/[id]", params: { id: String(person.id) } })}
              accessibilityRole={href ? "link" : undefined}
              style={({ pressed }) => [styles.row, { backgroundColor: isToday ? c.accentSoft : pressed ? c.card2 : "transparent" }]}
            >
              {/* A small calendar leaf with the day of the month. */}
              <View style={[styles.leaf, { borderColor: isToday ? c.accent : c.line, backgroundColor: isToday ? c.accent : c.card2 }]}>
                <View style={[styles.leafTop, { backgroundColor: isToday ? "rgba(0,0,0,0.2)" : c.accent }]} />
                <Txt size={15} weight="semibold" style={{ color: isToday ? c.onAccent : c.text, textAlign: "center" }}>
                  {Number(date.slice(8))}
                </Txt>
              </View>
              <Avatar user={person} size={30} />
              <View style={{ flex: 1 }}>
                <Txt size={14} weight="medium" numberOfLines={1}>
                  {pickName(lang, person.name, person.name_en)}
                </Txt>
                <Txt size={12} tone="muted">
                  {day(date)}
                </Txt>
              </View>
              <Txt size={12} tone={isToday ? "accent" : "muted"} weight={isToday ? "semibold" : "regular"}>
                {when}
              </Txt>
            </Pressable>
          );
        })
      )}
      {rows.length > SHOWN && (
        <Pressable onPress={() => setAll((x) => !x)} accessibilityRole="button" hitSlop={8}>
          <Txt size={14} weight="medium" tone="accent">
            {all ? tr("اعرض أقل", "Show fewer") : tr(`اعرض الكل (${num(rows.length)})`, `Show all (${rows.length})`)}
          </Txt>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  title: { flexDirection: "row", alignItems: "center", gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, paddingHorizontal: 6, paddingVertical: 6 },
  leaf: { width: 36, height: 40, borderWidth: 1, borderRadius: 8, overflow: "hidden" },
  leafTop: { height: 6, marginBottom: 2 },
});
