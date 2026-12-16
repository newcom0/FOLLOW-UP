// One project's board on the phone (the website's board page). On top: the progress (against the sprint's plan when
// the project works in sprints), what needs a decision, and four numbers that filter the board when pressed (open,
// late, blocked, in review). Then the project's own statuses as chips with their counts: pick one to see its cards.
// A card opens the task; pressing and holding it (or its move button) moves it, with the website's rules.
// One FlashList draws everything, so only the cards on screen are drawn, and pulling down reloads.
import { FlashList } from "@shopify/flash-list";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { authApi } from "@/features/auth";
import { countTasks, currentSprint, groupByStatus, isClosed, lateDays, PROJECT_STATE, projectsApi, sprintNumbers, type Project, type Sprint } from "@/features/projects";
import { canMoveTask, tasksApi, type Task } from "@/features/tasks";
import { filterTasks, type BoardFilter } from "@/features/tasks/board-filter";
import { DONE_SHOWN, latestFirst, movedBy, openDependencies } from "@/features/tasks/rules";
import type { BoardShow } from "@/shared/lib/board-link";
import type { User } from "@/shared/api/types";
import { today as todayIso } from "@/shared/lib/utils";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useUser } from "~/shared/lib/session";
import { useTheme } from "~/shared/lib/theme";
import { useLoad } from "~/shared/lib/use-load";
import { TopBar } from "~/shared/shell";
import { Button, Chips, Empty, Failed, Loading, ProgressBar, Txt } from "~/shared/ui";
import { TaskCard } from "../components/task-card";
import { useMoveTask } from "../components/use-move-task";

export function BoardScreen() {
  const { tr } = useFmt();
  const { id } = useLocalSearchParams<{ id: string }>();
  const pid = Number(id);
  const load = useLoad(() => Promise.all([projectsApi.project(pid), tasksApi.tasks(pid), authApi.users(), projectsApi.sprints(pid)]), [pid]);

  if (!load.data) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar title={tr("المشروع", "Project")} back />
        {load.error ? <Failed error={load.error} onRetry={load.reload} /> : <Loading />}
      </View>
    );
  }
  const [project, tasks, users, sprints] = load.data;
  return <Board project={project} tasks={tasks} users={users} sprints={sprints} reload={load.reload} refreshing={load.refreshing} />;
}

interface BoardProps {
  project: Project;
  tasks: Task[];
  users: User[];
  sprints: Sprint[];
  reload: () => void;
  refreshing: boolean;
}

type Item = { kind: "card"; task: Task } | { kind: "more"; left: number } | { kind: "empty" };

function Board({ project, tasks, users, sprints, reload, refreshing }: BoardProps) {
  const { c } = useTheme();
  const { tr, lang, pct, num, day } = useFmt();
  const user = useUser();
  const insets = useSafeAreaInsets();
  const today = todayIso();
  const { pick, sheets } = useMoveTask(user, project, reload);

  const [show, setShow] = useState<BoardShow>("");
  const [mine, setMine] = useState(false);
  const [column, setColumn] = useState<string | null>(null);
  const [doneShown, setDoneShown] = useState(DONE_SHOWN);

  const filter: BoardFilter = { show, assignee: mine ? user.id : 0, phase: "" };
  const shown = useMemo(() => filterTasks(project, tasks, filter, today), [project, tasks, show, mine, user.id, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const columns = useMemo(() => groupByStatus(project, shown), [project, shown]);
  // The column on screen: the one picked, else the first one with cards (else the first).
  const current = columns.find((col) => col.status.key === column) ?? columns.find((col) => col.tasks.length) ?? columns[0];
  const isDoneColumn = current?.status.tone === "done";

  const counts = countTasks(project, tasks, today);
  const sprintNow = project.uses_sprints ? currentSprint(sprints, today) : undefined;
  const sprint = sprintNow && !isClosed(sprintNow) ? sprintNow : undefined;
  const sprintCounts = sprint ? sprintNumbers(project, sprint, tasks) : undefined;
  const name = pickName(lang, project.name, project.name_en);
  const state = PROJECT_STATE[project.state];
  const people = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const items: Item[] = useMemo(() => {
    if (!current) return [];
    const list = isDoneColumn ? latestFirst(current.tasks) : current.tasks;
    const cut = isDoneColumn ? list.slice(0, doneShown) : list;
    const rows: Item[] = cut.map((task) => ({ kind: "card", task }));
    if (cut.length < list.length) rows.push({ kind: "more", left: list.length - cut.length });
    if (!rows.length) rows.push({ kind: "empty" });
    return rows;
  }, [current, isDoneColumn, doneShown]);

  const open = useCallback((task: Task) => router.push({ pathname: "/tasks/[id]", params: { id: String(task.id) } }), []);
  const toggle = (x: BoardShow) => setShow((s) => (s === x ? "" : x));

  const renderItem = useCallback(
    ({ item }: { item: Item }) => {
      if (item.kind === "empty")
        return <Empty title={tr("لا مهام هنا", "No tasks here")} body={show || mine ? tr("جرّب إزالة التصفية.", "Try clearing the filter.") : undefined} />;
      if (item.kind === "more")
        return <Button kind="quiet" label={tr(`اعرض المزيد (${item.left})`, `Show more (${item.left})`)} onPress={() => setDoneShown((n) => n + DONE_SHOWN)} />;
      const t = item.task;
      const status = project.statuses.find((s) => s.key === t.status) ?? project.statuses[0];
      return (
        <TaskCard
          task={t}
          tone={status.tone}
          assignee={t.assignee_id ? people.get(t.assignee_id) : undefined}
          mover={people.get(movedBy(t) ?? 0)}
          helpers={(t.helper_ids ?? []).length}
          late={lateDays(project, t, today)}
          today={today}
          waiting={openDependencies(project, t, tasks).length}
          canMove={canMoveTask(user, project, t)}
          onOpen={open}
          onMove={pick}
        />
      );
    },
    [project, people, tasks, today, user, open, pick, tr, show, mine],
  );

  const header = (
    <View style={styles.header}>
      <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
        <View style={styles.between}>
          <Txt size={13} tone="muted" style={{ flexShrink: 1 }}>
            {sprint
              ? `${sprint.name} · ${tr(`ينتهي ${day(sprint.end)}`, `ends ${day(sprint.end)}`)}`
              : project.end
                ? tr(`ينتهي المشروع ${day(project.end)}`, `Project ends ${day(project.end)}`)
                : tr("بلا موعد نهائي", "No deadline")}
          </Txt>
          <Txt size={13} weight="semibold">
            {pct(sprintCounts ? sprintCounts.ratio : counts.ratio)}
            {sprint && (
              <Txt size={12} tone="muted">
                {" "}
                {tr(`مقابل ${pct(sprint.planned_ratio)} مخطَّطاً`, `of ${pct(sprint.planned_ratio)} planned`)}
              </Txt>
            )}
          </Txt>
        </View>
        <ProgressBar value={sprintCounts ? sprintCounts.ratio : counts.ratio} label={tr(`إنجاز ${name}`, `${name} progress`)} />
      </View>

      {project.state !== "done" && (counts.late > 0 || counts.blocked > 0) && (
        <View style={[styles.alert, { backgroundColor: c.dangerSoft }]} accessibilityRole="alert">
          <Txt size={13} tone="danger">
            <Txt size={13} tone="danger" weight="semibold">
              {tr("تحتاج إلى قرار: ", "Needs a decision: ")}
            </Txt>
            {tr(`مهام متأخرة: ${num(counts.late)}، ومهام متوقفة: ${num(counts.blocked)}.`, `${counts.late} late and ${counts.blocked} blocked.`)}
          </Txt>
        </View>
      )}

      <View style={styles.stats}>
        <Stat label={tr("مفتوحة", "Open")} value={num(counts.total - counts.done)} on={show === "open"} onPress={() => toggle("open")} />
        <Stat label={tr("متأخرة", "Late")} value={num(counts.late)} danger={counts.late > 0} on={show === "late"} onPress={() => toggle("late")} />
        <Stat label={tr("متوقفة", "Blocked")} value={num(counts.blocked)} danger={counts.blocked > 0} on={show === "blocked"} onPress={() => toggle("blocked")} />
        <Stat label={tr("للمراجعة", "Review")} value={num(counts.inReview)} on={show === "review"} onPress={() => toggle("review")} />
      </View>

      <View style={{ marginHorizontal: -16 }}>
        <Chips
          label={tr("أعمدة اللوحة", "Board columns")}
          value={current?.status.key ?? ""}
          onChange={(k) => {
            setColumn(k);
            setDoneShown(DONE_SHOWN);
          }}
          items={columns.map((col) => ({ key: col.status.key, label: lang === "en" ? col.status.name_en : col.status.name, count: col.tasks.length, tone: col.status.tone }))}
        />
      </View>
      <View style={styles.between}>
        <Txt size={12} tone="faint" style={{ flexShrink: 1 }}>
          {tr("اضغط مطوّلاً على البطاقة لنقلها", "Press and hold a card to move it")}
        </Txt>
        <Pressable
          onPress={() => setMine((m) => !m)}
          accessibilityRole="switch"
          accessibilityState={{ checked: mine }}
          hitSlop={8}
          style={[styles.toggle, { borderColor: mine ? c.accent : c.line, backgroundColor: mine ? c.accentSoft : c.card }]}
        >
          <Txt size={12} weight="medium" style={{ color: mine ? c.accentInk : c.text }}>
            {tr("مهامي فقط", "Only mine")}
          </Txt>
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={name} sub={`${project.code} · ${tr(state.ar, state.en)}`} back />
      <FlashList
        data={items}
        renderItem={renderItem}
        getItemType={(it) => it.kind}
        keyExtractor={(it, i) => (it.kind === "card" ? String(it.task.id) : `${it.kind}-${i}`)}
        ListHeaderComponent={header}
        ItemSeparatorComponent={Gap}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}
      />
      {sheets}
    </View>
  );
}

function Stat({ label, value, danger, on, onPress }: { label: string; value: string; danger?: boolean; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${label} ${value}`}
      style={({ pressed }) => [styles.stat, { backgroundColor: on ? c.accentSoft : pressed ? c.card2 : c.card, borderColor: on ? c.accent : c.line }]}
    >
      <Txt size={20} weight="semibold" tone={danger ? "danger" : "text"}>
        {value}
      </Txt>
      <Txt size={11} tone="muted" numberOfLines={1}>
        {label}
      </Txt>
    </Pressable>
  );
}

const Gap = () => <View style={{ height: 10 }} />;

const styles = StyleSheet.create({
  header: { gap: 14, paddingBottom: 14 },
  box: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  alert: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  stats: { flexDirection: "row", gap: 8 },
  stat: { flex: 1, alignItems: "center", borderWidth: 1, borderRadius: 14, paddingHorizontal: 6, paddingVertical: 8 },
  toggle: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, height: 32, justifyContent: "center" },
});
