// My tasks on the phone (the website's "My tasks"): everything given to me or that I take part in, in every project I
// can see, grouped by how urgent it is (late, the next 3 days, later, no due day, and done when asked). On top, my
// numbers (the website's own myNumbers): open, late, due this week, waiting for review, and how much is done.
// Completed projects don't show, like the website. A row opens the task; one FlashList draws it all.
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { isFinished, lateDays, projectsApi, type ProjectSummary } from "@/features/projects";
import { statusOf, tasksApi, type Task } from "@/features/tasks";
import { myNumbers } from "@/features/tasks/my-summary";
import { daysBetween, today as todayIso } from "@/shared/lib/utils";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { useLoad } from "~/shared/lib/use-load";
import { BAR_SPACE, TopBar } from "~/shared/shell";
import { Empty, Failed, Loading, Pill, PriorityPill, ProgressBar, Txt } from "~/shared/ui";
import { TaskTimes } from "../components/task-times";

const GROUPS = [
  { key: "late", ar: "متأخرة", en: "Late" },
  { key: "soon", ar: "خلال الأيام الثلاثة القادمة", en: "In the next 3 days" },
  { key: "later", ar: "لاحقاً", en: "Later" },
  { key: "none", ar: "بلا موعد تسليم", en: "No due date" },
  { key: "done", ar: "مكتملة", en: "Done" },
] as const;
type GroupKey = (typeof GROUPS)[number]["key"];

type Item = { kind: "head"; key: GroupKey; count: number } | { kind: "task"; task: Task; group: GroupKey };

export function MyTasksScreen() {
  const { tr } = useFmt();
  const load = useLoad(() => Promise.all([tasksApi.myTasks(), projectsApi.projects()]), []);
  return (
    <View style={{ flex: 1 }}>
      <TopBar title={tr("مهامي", "My tasks")} />
      {load.data ? (
        <MyTasks
          tasks={load.data[0].filter((t) => load.data![1].find((p) => p.id === t.project_id)?.state !== "done")}
          projects={load.data[1].filter((p) => p.state !== "done")}
          reload={load.reload}
          refreshing={load.refreshing}
        />
      ) : load.error ? (
        <Failed error={load.error} onRetry={load.reload} />
      ) : (
        <Loading />
      )}
    </View>
  );
}

function MyTasks({ tasks, projects, reload, refreshing }: { tasks: Task[]; projects: ProjectSummary[]; reload: () => void; refreshing: boolean }) {
  const { c } = useTheme();
  const { tr, num, pct } = useFmt();
  const [showDone, setShowDone] = useState(false);
  const day = todayIso();
  const projectOf = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const numbers = myNumbers(tasks, projects, day);

  const items = useMemo(() => {
    const groupOf = (t: Task): GroupKey => {
      const p = projectOf.get(t.project_id);
      if (p && isFinished(p, t)) return "done";
      if (!t.due) return "none";
      if (p && lateDays(p, t, day) > 0) return "late";
      return daysBetween(day, t.due) <= 3 ? "soon" : "later";
    };
    const sorted = [...tasks].sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.code.localeCompare(b.code));
    const out: Item[] = [];
    for (const g of GROUPS) {
      if (g.key === "done" && !showDone) continue;
      const list = sorted.filter((t) => groupOf(t) === g.key);
      if (!list.length) continue;
      out.push({ kind: "head", key: g.key, count: list.length });
      for (const task of list) out.push({ kind: "task", task, group: g.key });
    }
    return out;
  }, [tasks, projectOf, day, showDone]);

  const renderItem = useCallback(
    ({ item }: { item: Item }) => {
      if (item.kind === "head") {
        const g = GROUPS.find((x) => x.key === item.key)!;
        return (
          <Txt weight="semibold" tone={item.key === "late" ? "danger" : "text"} accessibilityRole="header" style={styles.head}>
            {tr(g.ar, g.en)}{" "}
            <Txt size={13} tone="muted">
              ({item.count})
            </Txt>
          </Txt>
        );
      }
      return <TaskRow task={item.task} project={projectOf.get(item.task.project_id)} group={item.group} today={day} />;
    },
    [projectOf, day, tr],
  );

  if (tasks.length === 0) {
    return <Empty title={tr("لا توجد مهام مسندة إليك", "No tasks assigned to you")} body={tr("حين يسند إليك مدير القسم مهمة، تظهر هنا.", "When a department manager gives you a task, it shows here.")} />;
  }

  const header = (
    <View style={{ gap: 12, paddingBottom: 6 }}>
      <View style={styles.tiles}>
        <Tile label={tr("مفتوحة", "Open")} value={num(numbers.open)} />
        <Tile label={tr("متأخرة", "Late")} value={num(numbers.late)} danger={numbers.late > 0} />
        <Tile label={tr("هذا الأسبوع", "This week")} value={num(numbers.dueWeek)} />
        <Tile label={tr("للمراجعة", "In review")} value={num(numbers.inReview)} />
      </View>
      <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
        <View style={styles.between}>
          <Txt size={13} tone="muted">
            {tr(`أنجزت ${num(numbers.done)} من ${num(numbers.total)}`, `${numbers.done} of ${numbers.total} done`)}
          </Txt>
          <Txt size={13} weight="semibold">
            {pct(numbers.ratio)}
          </Txt>
        </View>
        <ProgressBar value={numbers.ratio} label={tr("ما أنجزته من مهامي", "How much of my work is done")} />
      </View>
      <Pressable
        onPress={() => setShowDone((s) => !s)}
        accessibilityRole="switch"
        accessibilityState={{ checked: showDone }}
        style={[styles.toggle, { borderColor: showDone ? c.accent : c.line, backgroundColor: showDone ? c.accentSoft : c.card }]}
      >
        <Txt size={13} weight="medium" style={{ color: showDone ? c.accentInk : c.text }}>
          {tr("اعرض المكتملة", "Show done tasks")}
        </Txt>
      </Pressable>
    </View>
  );

  return (
    <FlashList
      data={items}
      renderItem={renderItem}
      getItemType={(it) => it.kind}
      keyExtractor={(it) => (it.kind === "head" ? `h-${it.key}` : String(it.task.id))}
      ListHeaderComponent={header}
      ItemSeparatorComponent={Gap}
      contentContainerStyle={{ padding: 16, paddingBottom: BAR_SPACE + 24 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}
    />
  );
}

function TaskRow({ task, project, group, today }: { task: Task; project?: ProjectSummary; group: GroupKey; today: string }) {
  const { c } = useTheme();
  const { lang, due } = useFmt();
  const status = project ? statusOf(project, task.status) : undefined;
  const left = task.due ? daysBetween(today, task.due) : undefined;
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/tasks/[id]", params: { id: String(task.id) } })}
      accessibilityRole="button"
      accessibilityLabel={`${task.code} ${task.title}`}
      style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderColor: pressed ? c.lineStrong : c.line }]}
    >
      <Txt size={12} tone="muted" numberOfLines={1}>
        {task.code} · {project ? pickName(lang, project.name, project.name_en) : ""}
      </Txt>
      <Txt weight="medium">{task.title}</Txt>
      <View style={styles.inline}>
        {status && <Pill tone={status.tone} label={lang === "en" ? status.name_en : status.name} />}
        <PriorityPill priority={task.priority} />
        {left !== undefined && group !== "done" && (
          <Txt size={13} weight={group === "late" ? "medium" : "regular"} tone={group === "late" ? "danger" : "muted"}>
            {due(left)}
          </Txt>
        )}
      </View>
      <TaskTimes task={task} />
    </Pressable>
  );
}

function Tile({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: c.card, borderColor: c.line }]} accessible accessibilityLabel={`${label} ${value}`}>
      <Txt size={20} weight="semibold" tone={danger ? "danger" : "text"}>
        {value}
      </Txt>
      <Txt size={11} tone="muted" numberOfLines={1}>
        {label}
      </Txt>
    </View>
  );
}

const Gap = () => <View style={{ height: 10 }} />;

const styles = StyleSheet.create({
  head: { paddingTop: 10 },
  tiles: { flexDirection: "row", gap: 8 },
  tile: { flex: 1, alignItems: "center", borderWidth: 1, borderRadius: 14, paddingHorizontal: 6, paddingVertical: 8 },
  box: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  between: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  toggle: { alignSelf: "flex-start", borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, height: 34, justifyContent: "center" },
  row: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 6 },
  inline: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
});
