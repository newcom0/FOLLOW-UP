// The department manager's plan on the phone (the website's PmPlan): the days around today as a strip (today marked,
// the weekend shaded), each with how many unfinished tasks are due; pressing a day lists those tasks. Under it, how
// many of all their tasks are in each of the four columns. Completed projects don't count, like the website. Each task
// opens its page.
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { projectsApi } from "@/features/projects";
import { calendarDays, PLAN_COLUMNS, planColumns, planTasks, type PlanColumn } from "@/features/reports/compute";
import { tasksApi } from "@/features/tasks";
import type { StatusTone, User } from "@/shared/api/types";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { useLoad } from "~/shared/lib/use-load";
import { Avatar, Loading, PriorityPill, Txt } from "~/shared/ui";

const COLUMN: Record<PlanColumn, { ar: string; en: string; tone: StatusTone }> = {
  todo: { ar: "للتنفيذ", en: "To do", tone: "todo" },
  doing: { ar: "قيد التنفيذ", en: "In progress", tone: "progress" },
  review: { ar: "قيد المراجعة", en: "In review", tone: "review" },
  done: { ar: "مكتملة", en: "Done", tone: "done" },
};

export function PmWeek({ today, people }: { today: string; people: Map<number, User> }) {
  const { c } = useTheme();
  const { tr, lang, num, due } = useFmt();
  const load = useLoad(async () => {
    const projects = (await projectsApi.projects()).filter((p) => p.state !== "done");
    return Promise.all(projects.map(async (project) => ({ project, tasks: await tasksApi.tasks(project.id) })));
  }, []);
  const items = useMemo(() => (load.data ? planTasks(load.data, today) : []), [load.data, today]);
  const days = useMemo(() => calendarDays(items, today), [items, today]);
  const columns = useMemo(() => planColumns(items), [items]);
  const [picked, setPicked] = useState(today);
  const locale = lang === "ar" ? "ar-IQ-u-nu-latn" : "en-GB";
  const weekday = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: "short" }), [locale]);

  if (!load.data) return <Loading />;
  const day = days.find((d) => d.date === picked) ?? days.find((d) => d.isToday)!;
  const dueCount = days.reduce((n, d) => n + d.tasks.length, 0);

  return (
    <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
      <View style={styles.between}>
        <Txt size={17} weight="semibold">
          {tr("تقويم المهام", "Task calendar")}
        </Txt>
        <Txt size={12} tone="muted">
          {tr(`مستحقة في هذه الأيام: ${num(dueCount)}`, `Due in these days: ${dueCount}`)}
        </Txt>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
        {days.map((d) => {
          const on = d.date === day.date;
          const count = d.tasks.length;
          const late = d.date < today && count > 0;
          return (
            <Pressable
              key={d.date}
              onPress={() => setPicked(d.date)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={tr(`${d.date}: ${num(count)} مهام`, `${d.date}: ${count} tasks`)}
              style={[
                styles.day,
                { borderColor: on ? c.accent : d.isToday ? c.text : c.line, backgroundColor: on ? c.accentSoft : d.dayOff ? c.card2 : c.card },
              ]}
            >
              <Txt size={11} tone={d.isToday ? "text" : "muted"} weight={d.isToday ? "semibold" : "regular"}>
                {d.isToday ? tr("اليوم", "Today") : weekday.format(new Date(d.date + "T00:00:00"))}
              </Txt>
              <Txt size={18} weight="semibold">
                {Number(d.date.slice(8))}
              </Txt>
              <View style={[styles.count, { backgroundColor: count ? (late ? c.dangerSoft : c.chip) : "transparent" }]}>
                <Txt size={11} tone={late ? "danger" : count ? "text" : "faint"}>
                  {count ? num(count) : "–"}
                </Txt>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {day.tasks.length === 0 ? (
        <Txt size={13} tone="muted">
          {tr("لا مهام مستحقة في هذا اليوم.", "Nothing due this day.")}
        </Txt>
      ) : (
        day.tasks.map((t) => {
          const who = t.task.assignee_id ? people.get(t.task.assignee_id) : undefined;
          return (
            <Pressable
              key={t.task.id}
              onPress={() => router.push({ pathname: "/tasks/[id]", params: { id: String(t.task.id) } })}
              accessibilityRole="link"
              style={({ pressed }) => [styles.task, { borderColor: c.line, backgroundColor: pressed ? c.card2 : c.card }]}
            >
              <View style={styles.between}>
                <Txt size={12} tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {t.task.code} · {pickName(lang, t.project.name, t.project.name_en)}
                </Txt>
                <PriorityPill priority={t.task.priority} />
              </View>
              <Txt size={14} weight="medium">
                {t.task.title}
              </Txt>
              <View style={styles.between}>
                {who ? (
                  <View style={styles.inline}>
                    <Avatar user={who} size={20} />
                    <Txt size={12} tone="muted">
                      {pickName(lang, who.name, who.name_en)}
                    </Txt>
                  </View>
                ) : (
                  <Txt size={12} tone="faint">
                    {tr("غير مُسندة", "Unassigned")}
                  </Txt>
                )}
                {t.late > 0 && (
                  <Txt size={12} tone="danger" weight="medium">
                    {due(-t.late)}
                  </Txt>
                )}
              </View>
            </Pressable>
          );
        })
      )}

      {/* How all their tasks stand: the website's four board columns, as four counts. */}
      <View style={styles.columns}>
        {PLAN_COLUMNS.map((k) => (
          <View key={k} style={[styles.column, { backgroundColor: c.st[COLUMN[k].tone].bg }]} accessible accessibilityLabel={`${tr(COLUMN[k].ar, COLUMN[k].en)} ${columns[k].length}`}>
            <Txt size={18} weight="semibold" style={{ color: c.st[COLUMN[k].tone].ink }}>
              {num(columns[k].length)}
            </Txt>
            <Txt size={11} numberOfLines={1} style={{ color: c.st[COLUMN[k].tone].ink }}>
              {tr(COLUMN[k].ar, COLUMN[k].en)}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 12 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  inline: { flexDirection: "row", alignItems: "center", gap: 6 },
  days: { gap: 8 },
  day: { width: 58, alignItems: "center", borderWidth: 1, borderRadius: 14, paddingVertical: 8, gap: 2 },
  count: { minWidth: 24, borderRadius: 8, paddingHorizontal: 6, alignItems: "center" },
  task: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 4 },
  columns: { flexDirection: "row", gap: 6 },
  column: { flex: 1, alignItems: "center", borderRadius: 12, paddingVertical: 8 },
});
