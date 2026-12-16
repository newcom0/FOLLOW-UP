// How long the task has been in the column it is in now, and who put it there (the website's ColumnTime; Yasser,
// 16 December 2026: "a time that shows how much it stays in the column … also let it show who moved the task").
// One shared clock moves every card on together each minute.
import { Timer } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { columnAge, movedAt } from "@/features/tasks/rules";
import type { Task } from "@/features/tasks";
import type { User } from "@/shared/api/types";
import { useMinuteClock } from "@/shared/lib/clock";
import { arCountWords, type Lang } from "@/shared/lib/format";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Txt } from "~/shared/ui";

const MINUTES = { one: "دقيقة واحدة", two: "دقيقتين", few: "دقائق", many: "دقيقة" };
const HOURS = { one: "ساعة واحدة", two: "ساعتين", few: "ساعات", many: "ساعة" };
const DAYS = { one: "يوم واحد", two: "يومين", few: "أيام", many: "يوماً" };

/** "3 أيام و4 ساعات" / "3 d 4 h", worded as on the website (its ageText lives in a web-only file). */
function ageText({ days, hours, minutes }: { days: number; hours: number; minutes: number }, lang: Lang) {
  const ar = lang === "ar";
  if (days >= 7) return ar ? arCountWords(days, DAYS) : `${days} d`;
  if (days > 0) {
    if (ar) return hours ? `${arCountWords(days, DAYS)} و${arCountWords(hours, HOURS)}` : arCountWords(days, DAYS);
    return hours ? `${days} d ${hours} h` : `${days} d`;
  }
  if (hours > 0) return ar ? arCountWords(hours, HOURS) : `${hours} h`;
  if (minutes > 0) return ar ? arCountWords(minutes, MINUTES) : `${minutes} min`;
  return ar ? "أقل من دقيقة" : "under a minute";
}

export function ColumnTime({ task, mover }: { task: Pick<Task, "moved_at" | "created_at">; mover?: User }) {
  const { c } = useTheme();
  const { tr, lang } = useFmt();
  const now = useMinuteClock();
  const since = movedAt(task);
  if (!since || !now) return null;
  const age = ageText(columnAge(since, new Date(now)), lang);
  const who = mover ? pickName(lang, mover.name, mover.name_en) : undefined;
  return (
    <View style={styles.row}>
      <Timer size={12} color={c.muted} style={styles.icon} />
      <Txt size={11} tone="muted" style={styles.text}>
        {tr(`في هذا العمود منذ ${age}`, `In this column for ${age}`)}
        {who ? <Txt size={11} tone="faint">{tr(` · بواسطة ${who}`, ` · by ${who}`)}</Txt> : null}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  icon: { marginTop: 2 },
  text: { flexShrink: 1 },
});
