// One project in the list, like the web's ProjectCard: code, name, state, progress, late/blocked, who runs it, the
// deadline. The WHOLE card is one button (press anywhere). Memoized: the list redraws only the cards that changed.
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { PROJECT_STATE } from "@/features/projects/project-state";
import type { ProjectSummary } from "@/features/projects/types";
import type { User } from "@/shared/api/types";
import { daysBetween, today } from "@/shared/lib/utils";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Avatar, Pill, ProgressBar, Txt } from "~/shared/ui";

const PRIORITY = {
  high: { ar: "عالية", en: "High", tone: "blocked" },
  medium: { ar: "متوسطة", en: "Medium", tone: "review" },
  low: { ar: "منخفضة", en: "Low", tone: "new" },
} as const;

interface Props {
  project: ProjectSummary;
  pm?: User;
  onOpen: (id: number) => void;
}

export const ProjectCard = memo(function ProjectCard({ project, pm, onOpen }: Props) {
  const { c } = useTheme();
  const { tr, lang, pct, day, num } = useFmt();
  const ratio = project.tasks_total ? project.tasks_done / project.tasks_total : 0;
  const state = PROJECT_STATE[project.state];
  const done = project.state === "done";
  const late = project.end && !done ? daysBetween(today(), project.end) < 0 : false;
  const name = pickName(lang, project.name, project.name_en);
  const priority = PRIORITY[project.priority];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${project.code} ${name}، ${tr(state.ar, state.en)}، ${tr("الإنجاز", "Progress")} ${pct(ratio)}`}
      onPress={() => onOpen(project.id)}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: done ? c.st.done.bg : c.card, borderColor: pressed ? c.accent : done ? c.st.done.ink + "55" : c.line },
      ]}
    >
      <View style={styles.head}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt size={12} tone="muted" style={{ writingDirection: "ltr" }}>
            {project.code}
          </Txt>
          <Txt size={16} weight="semibold">
            {name}
          </Txt>
        </View>
        <Pill tone={state.tone} label={tr(state.ar, state.en)} />
      </View>

      <View style={{ gap: 6 }}>
        <View style={styles.between}>
          <Txt size={13} tone="muted">
            {tr("الإنجاز", "Progress")}
          </Txt>
          <Txt size={13} weight="semibold">
            {pct(ratio)}
          </Txt>
        </View>
        <ProgressBar value={ratio} label={tr(`إنجاز ${name}`, `${name} progress`)} done={done} />
        <Txt size={12} tone="muted">
          {tr(`المهام المكتملة: ${num(project.tasks_done)} من أصل ${num(project.tasks_total)}`, `${project.tasks_done} of ${project.tasks_total} tasks done`)}
        </Txt>
      </View>

      {(project.tasks_late > 0 || project.tasks_blocked > 0) && (
        <View style={styles.tags}>
          {project.tasks_late > 0 && <Pill tone="blocked" label={tr(`${project.tasks_late} متأخرة`, `${project.tasks_late} late`)} />}
          {project.tasks_blocked > 0 && <Pill tone="blocked" label={tr(`${project.tasks_blocked} متوقفة`, `${project.tasks_blocked} blocked`)} />}
        </View>
      )}

      <View style={[styles.foot, { borderColor: c.line }]}>
        <View style={styles.person}>
          {pm && <Avatar user={pm} size={24} />}
          <Txt size={13} tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>
            {pm ? pickName(lang, pm.name, pm.name_en) : "-"}
          </Txt>
        </View>
        <View style={styles.person}>
          <Pill tone={priority.tone} label={tr(priority.ar, priority.en)} />
          <Txt size={13} tone={late ? "danger" : "muted"}>
            {project.end ? day(project.end) : tr("بلا موعد نهائي", "No deadline")}
          </Txt>
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 14 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  between: { flexDirection: "row", justifyContent: "space-between" },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  foot: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, borderTopWidth: 1, paddingTop: 12 },
  person: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
});
