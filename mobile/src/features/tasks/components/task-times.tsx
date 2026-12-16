// When a task was made and when it last moved to another column, with the date and the time (the website's
// TaskTimes). "Moved" shows only once the task has moved since it was made.
import { ArrowLeftRight, CalendarPlus } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { hasMoved, movedAt } from "@/features/tasks/rules";
import type { Task } from "@/features/tasks";
import { useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Txt } from "~/shared/ui";

export function TaskTimes({ task }: { task: Pick<Task, "created_at" | "moved_at"> }) {
  const { c } = useTheme();
  const { tr, dateTime } = useFmt();
  if (!task.created_at) return null;
  const moved = hasMoved(task) ? movedAt(task) : undefined;
  return (
    <View style={styles.row}>
      <View style={styles.part}>
        <CalendarPlus size={11} color={c.faint} />
        <Txt size={11} tone="faint">
          {tr("أُنشئت", "Created")} {dateTime(task.created_at)}
        </Txt>
      </View>
      {moved && (
        <View style={styles.part}>
          <ArrowLeftRight size={11} color={c.faint} />
          <Txt size={11} tone="faint">
            {tr("نُقلت", "Moved")} {dateTime(moved)}
          </Txt>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", columnGap: 12 },
  part: { flexDirection: "row", alignItems: "center", gap: 4 },
});
