// One task on the board (the website's task card): code and priority, the title (a tick when done, struck through when
// cancelled), what it waits for, a waiting approval, the blocked reason, sub-tasks, who has it and the due day (red
// when late), how long it has been in its column and who moved it there, and when it was made and last moved. Press = open the task; press and hold = move it (when allowed).
// Memoized: the list redraws only the cards that changed.
import { Ban, CircleCheck, Link2, Move } from "lucide-react-native";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Task } from "@/features/tasks";
import type { StatusTone, User } from "@/shared/api/types";
import { daysBetween } from "@/shared/lib/utils";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Avatar, PriorityPill, ProgressBar, Txt } from "~/shared/ui";
import { ColumnTime } from "./column-time";
import { TaskTimes } from "./task-times";

interface Props {
  task: Task;
  tone: StatusTone;
  assignee?: User;
  helpers: number;
  late: number;
  today: string;
  waiting: number;
  /** Who put the task in this column (movedBy in the website's rules), when known. */
  mover?: User;
  canMove: boolean;
  onOpen: (task: Task) => void;
  onMove: (task: Task) => void;
}

export const TaskCard = memo(function TaskCard({ task, tone, assignee, helpers, late, today, waiting, mover, canMove, onOpen, onMove }: Props) {
  const { c } = useTheme();
  const { tr, lang, due, day } = useFmt();
  const dueIn = task.due ? daysBetween(today, task.due) : undefined;
  const done = tone === "done";
  const cancelled = tone === "cancelled";

  return (
    <Pressable
      onPress={() => onOpen(task)}
      onLongPress={canMove ? () => onMove(task) : undefined}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={`${task.code} ${task.title}`}
      accessibilityHint={canMove ? tr("اضغط مطوّلاً لنقلها", "Press and hold to move it") : undefined}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: c.card, borderColor: pressed ? c.lineStrong : c.line },
        done && { borderStartWidth: 4, borderStartColor: c.st.done.ink },
        cancelled && { borderStyle: "dashed", backgroundColor: c.card2 },
      ]}
    >
      <View style={styles.between}>
        <Txt size={12} tone="muted">
          {task.code}
        </Txt>
        <View style={styles.inline}>
          <PriorityPill priority={task.priority} />
          {canMove && (
            <Pressable onPress={() => onMove(task)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr(`نقل ${task.code}`, `Move ${task.code}`)}>
              <Move size={16} color={c.faint} />
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.inline}>
        {done && <CircleCheck size={15} color={c.st.done.ink} />}
        {cancelled && <Ban size={14} color={c.st.cancelled.ink} />}
        <Txt weight="medium" tone={done || cancelled ? "muted" : "text"} style={[{ flexShrink: 1 }, cancelled && { textDecorationLine: "line-through" }]}>
          {task.title}
        </Txt>
      </View>

      {waiting > 0 && (
        <View style={[styles.note, styles.inline, { backgroundColor: c.chip }]}>
          <Link2 size={12} color={c.muted} />
          <Txt size={12} tone="muted">
            {tr(`تنتظر ${waiting === 1 ? "مهمة واحدة" : `${waiting} مهام`}`, `Waiting for ${waiting} task${waiting === 1 ? "" : "s"}`)}
          </Txt>
        </View>
      )}
      {task.approval?.state === "pending" && (
        <View style={[styles.note, { backgroundColor: c.accentSoft }]}>
          <Txt size={12} weight="medium" style={{ color: c.accentInk }}>
            {tr("بانتظار اعتماد الإكمال", "Waiting for approval")}
          </Txt>
        </View>
      )}
      {!!task.blocked_reason && (
        <View style={[styles.note, { backgroundColor: c.dangerSoft }]}>
          <Txt size={12} tone="danger">
            {tr("سبب التوقف: ", "Blocked: ")}
            {task.blocked_reason}
          </Txt>
        </View>
      )}
      {!!task.cancel_reason && cancelled && (
        <View style={[styles.note, { backgroundColor: c.st.cancelled.bg }]}>
          <Txt size={12} style={{ color: c.st.cancelled.ink }}>
            {tr("سبب الإلغاء: ", "Cancelled: ")}
            {task.cancel_reason}
          </Txt>
        </View>
      )}
      {task.subtasks_total > 0 && (
        <View style={styles.inline}>
          <View style={{ flex: 1 }}>
            <ProgressBar value={task.subtasks_done / task.subtasks_total} label={tr("المهام الفرعية المنجزة", "Sub-tasks done")} done={done} />
          </View>
          <Txt size={12} tone="muted">
            {task.subtasks_done}/{task.subtasks_total}
          </Txt>
        </View>
      )}

      <View style={[styles.between, styles.foot, { borderColor: c.line }]}>
        {assignee ? (
          <View style={[styles.inline, { flexShrink: 1 }]}>
            <Avatar user={assignee} size={22} />
            <Txt size={12} tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
              {pickName(lang, assignee.name, assignee.name_en)}
            </Txt>
            {helpers > 0 && (
              <Txt size={12} tone="faint">
                +{helpers}
              </Txt>
            )}
          </View>
        ) : (
          <Txt size={12} tone="faint">
            {tr("غير مُسندة", "Unassigned")}
          </Txt>
        )}
        {!!task.due && (
          <Txt size={12} weight="medium" tone={late > 0 ? "danger" : "muted"}>
            {late > 0 || (dueIn !== undefined && dueIn <= 1) ? due(dueIn ?? 0) : day(task.due)}
          </Txt>
        )}
      </View>
      <ColumnTime task={task} mover={mover} />
      <TaskTimes task={task} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  inline: { flexDirection: "row", alignItems: "center", gap: 6 },
  note: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  foot: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
});
