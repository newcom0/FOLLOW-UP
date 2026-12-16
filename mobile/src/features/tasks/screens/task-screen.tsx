// One task on the phone (the website's task page): the title, its status and priority, a waiting approval, the
// blocked reason, a big "status" button that moves it (with the website's rules), the details (who, the project, the
// days, who made it, when it was made and last moved), the description, then comments and the log in two tabs.
import { router, useLocalSearchParams } from "expo-router";
import { ChevronDown } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { authApi } from "@/features/auth";
import { lateDays, projectsApi, type Project } from "@/features/projects";
import { canApprove, canComment, canMoveTask, statusOf, tasksApi, type Task, type TaskComment, type TaskEvent } from "@/features/tasks";
import { hasMoved, movedAt, movedBy, peopleOn } from "@/features/tasks/rules";
import type { User } from "@/shared/api/types";
import { today as todayIso } from "@/shared/lib/utils";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useUser } from "~/shared/lib/session";
import { useTheme } from "~/shared/lib/theme";
import { useBottomCover } from "~/shared/lib/keyboard";
import { useLoad } from "~/shared/lib/use-load";
import { TopBar } from "~/shared/shell";
import { Avatar, Chips, Failed, Loading, Pill, PriorityPill, Txt } from "~/shared/ui";
import { ApprovalBox } from "../components/approval-box";
import { ColumnTime } from "../components/column-time";
import { Comments } from "../components/comments";
import { HistoryList } from "../components/history-list";
import { useMoveTask } from "../components/use-move-task";

interface Loaded {
  task: Task;
  project: Project;
  users: User[];
  comments: TaskComment[];
  history: TaskEvent[];
}

export function TaskScreen() {
  const { tr } = useFmt();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tid = Number(id);
  const load = useLoad<Loaded>(async () => {
    const task = await tasksApi.task(tid);
    const [project, users, comments, history] = await Promise.all([projectsApi.project(task.project_id), authApi.users(), tasksApi.comments(tid), tasksApi.history(tid)]);
    return { task, project, users, comments, history };
  }, [tid]);

  if (!load.data) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar title={tr("المهمة", "Task")} back />
        {load.error ? <Failed error={load.error} onRetry={load.reload} /> : <Loading />}
      </View>
    );
  }
  return <TaskView {...load.data} reload={load.reload} refreshing={load.refreshing} />;
}

function TaskView({ task, project, users, comments, history, reload, refreshing }: Loaded & { reload: () => void; refreshing: boolean }) {
  const { c } = useTheme();
  const fmt = useFmt();
  const { tr, lang, day, due } = fmt;
  const user = useUser();
  const { pick, sheets } = useMoveTask(user, project, reload);
  const [tab, setTab] = useState<"comments" | "history">("comments");
  // Writing a comment: the page makes room for the keyboard and brings the box (at the end) into view.
  const cover = useBottomCover();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    if (cover.open && writing) setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  }, [cover.open, writing]);

  const people = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const status = statusOf(project, task.status);
  const late = lateDays(project, task, todayIso());
  const mayMove = canMoveTask(user, project, task);
  const mayApprove = canApprove(user, project);
  const onTask = peopleOn(task).flatMap((id) => people.get(id) ?? []);
  const creator = task.created_by ? people.get(task.created_by) : undefined;
  const mover = people.get(movedBy(task) ?? 0);
  const projectName = pickName(lang, project.name, project.name_en);
  const asksApproval = !mayApprove && task.assignee_id !== user.id && project.statuses.some((s) => s.tone === "done");
  const name = (u: User) => pickName(lang, u.name, u.name_en);

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={task.code} sub={projectName} back />
      <ScrollView
        ref={scroll}
        contentContainerStyle={[styles.page, { paddingBottom: cover.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}
      >
        <View style={{ gap: 8 }}>
          <Txt size={21} weight="semibold" selectable>
            {task.title}
          </Txt>
          <View style={styles.inline}>
            {status && <Pill tone={status.tone} label={lang === "en" ? status.name_en : status.name} />}
            <PriorityPill priority={task.priority} />
            {late > 0 && (
              <Txt size={13} tone="danger" weight="medium">
                {due(-late)}
              </Txt>
            )}
          </View>
        </View>

        <ApprovalBox task={task} people={people} canDecide={mayApprove} onDone={reload} />

        {!!task.blocked_reason && (
          <View style={[styles.box, { backgroundColor: c.dangerSoft }]}>
            <Txt size={14} tone="danger">
              <Txt size={14} tone="danger" weight="semibold">
                {tr("سبب التوقف: ", "Blocked: ")}
              </Txt>
              {task.blocked_reason}
            </Txt>
          </View>
        )}

        {!!task.cancel_reason && status?.tone === "cancelled" && (
          <View style={[styles.box, { backgroundColor: c.st.cancelled.bg }]}>
            <Txt size={14} style={{ color: c.st.cancelled.ink }}>
              <Txt size={14} weight="semibold" style={{ color: c.st.cancelled.ink }}>
                {tr("سبب الإلغاء: ", "Cancelled: ")}
              </Txt>
              {task.cancel_reason}
            </Txt>
          </View>
        )}

        {mayMove && status && (
          <View style={{ gap: 6 }}>
            <Pressable
              onPress={() => pick(task)}
              accessibilityRole="button"
              accessibilityLabel={tr(`الحالة: ${status.name}. اضغط لتغييرها`, `Status: ${status.name_en}. Press to change it`)}
              style={({ pressed }) => [styles.status, { backgroundColor: pressed ? c.card2 : c.card, borderColor: c.lineStrong }]}
            >
              <View style={[styles.dot, { backgroundColor: c.st[status.tone].ink }]} />
              <View style={{ flex: 1 }}>
                <Txt size={12} tone="muted">
                  {tr("الحالة", "Status")}
                </Txt>
                <Txt weight="semibold">{lang === "en" ? status.name_en : status.name}</Txt>
              </View>
              <ChevronDown size={20} color={c.muted} />
            </Pressable>
            <ColumnTime task={task} mover={mover} />
            {asksApproval && (
              <Txt size={12} tone="muted">
                {tr("اختيار حالة الإكمال يرسل طلب اعتماد إلى مدير القسم.", "Choosing a done status sends it for approval.")}
              </Txt>
            )}
          </View>
        )}

        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
          <Detail label={tr("المسؤول والمشاركون", "Assignee and participants")}>
            {onTask.length ? (
              <View style={{ gap: 8 }}>
                {onTask.map((u, i) => (
                  <View key={u.id} style={styles.inline}>
                    <Avatar user={u} size={24} />
                    <Txt size={14} weight={i === 0 && u.id === task.assignee_id ? "medium" : "regular"}>
                      {name(u)}
                    </Txt>
                  </View>
                ))}
              </View>
            ) : (
              <Txt size={14} tone="faint">
                {tr("غير مُسندة", "Unassigned")}
              </Txt>
            )}
          </Detail>
          <Detail label={tr("المشروع", "Project")}>
            <Pressable onPress={() => router.push({ pathname: "/projects/[id]", params: { id: String(project.id) } })} accessibilityRole="link" hitSlop={6}>
              <Txt size={14} tone="accent" weight="medium">
                {projectName}
              </Txt>
            </Pressable>
          </Detail>
          <View style={styles.pair}>
            <Detail label={tr("البدء", "Start")} value={day(task.start)} />
            <Detail label={tr("التسليم", "Due")} value={day(task.due)} danger={late > 0} />
          </View>
          <View style={styles.pair}>
            <Detail label={tr("أنشأها", "Created by")} value={creator ? name(creator) : "-"} />
            <Detail label={tr("أُنشئت", "Created")} value={fmt.dateTime(task.created_at)} />
          </View>
          <View style={styles.pair}>
            <Detail label={tr("آخر نقل", "Last moved")} value={hasMoved(task) ? fmt.dateTime(movedAt(task)) + (mover ? tr(` · بواسطة ${name(mover)}`, ` · by ${name(mover)}`) : "") : tr("لم تُنقل بعد", "Not moved yet")} faint={!hasMoved(task)} />
            <Detail label={tr("آخر تحديث", "Updated")} value={fmt.ago(task.updated_at)} />
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
          <Txt size={13} weight="semibold" tone="muted">
            {tr("الوصف والمطلوب", "Description")}
          </Txt>
          {task.description ? (
            <Txt size={15} selectable>
              {task.description}
            </Txt>
          ) : (
            <Txt size={14} tone="faint">
              {tr("لا يوجد وصف.", "No description.")}
            </Txt>
          )}
        </View>

        <View style={{ marginHorizontal: -16 }}>
          <Chips
            label={tr("التعليقات والسجل", "Comments and log")}
            value={tab}
            onChange={setTab}
            items={[
              { key: "comments", label: tr("التعليقات", "Comments"), count: comments.length },
              { key: "history", label: tr("السجل", "Log"), count: history.length },
            ]}
          />
        </View>
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
          {tab === "comments" ? (
            <Comments taskId={task.id} comments={comments} people={people} canWrite={canComment(user, project)} onAdded={reload} onWriting={setWriting} />
          ) : (
            <HistoryList events={history} project={project} people={people} />
          )}
        </View>
      </ScrollView>
      {sheets}
    </View>
  );
}

function Detail({ label, value, danger, faint, children }: { label: string; value?: string; danger?: boolean; faint?: boolean; children?: React.ReactNode }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Txt size={12} tone="muted">
        {label}
      </Txt>
      {children ?? (
        <Txt size={14} weight="medium" tone={danger ? "danger" : faint ? "faint" : "text"}>
          {value}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14 },
  inline: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  box: { borderRadius: 14, padding: 14 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 14 },
  pair: { flexDirection: "row", gap: 12 },
  status: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 60 },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
