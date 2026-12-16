// One project: its details for now. The board (columns you swipe, cards you move) is the next screen to build here.
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PROJECT_STATE } from "@/features/projects/project-state";
import { errorText } from "~/shared/api/error-text";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { useLoad } from "~/shared/lib/use-load";
import { Pill, Txt } from "~/shared/ui";
import { projectsApi } from "@/features/projects";

export function ProjectScreen() {
  const { c } = useTheme();
  const { tr, lang, day, num } = useFmt();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: project, error } = useLoad(() => projectsApi.project(Number(id)), [id]);

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24, paddingHorizontal: 16, gap: 16 }}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={10} style={{ alignSelf: "flex-start", paddingVertical: 8 }}>
        <Txt tone="accent" weight="medium">
          {tr("→ المشاريع", "← Projects")}
        </Txt>
      </Pressable>

      {error ? (
        <Txt tone="danger">{errorText(error, tr)}</Txt>
      ) : !project ? (
        <Txt tone="muted">{tr("جارٍ التحميل…", "Loading…")}</Txt>
      ) : (
        <>
          <View style={{ gap: 6 }}>
            <Txt size={12} tone="muted" style={{ writingDirection: "ltr" }}>
              {project.code}
            </Txt>
            <Txt size={24} weight="semibold" accessibilityRole="header">
              {pickName(lang, project.name, project.name_en)}
            </Txt>
            <Pill tone={PROJECT_STATE[project.state].tone} label={tr(PROJECT_STATE[project.state].ar, PROJECT_STATE[project.state].en)} />
          </View>
          <Txt tone="muted">{project.description}</Txt>
          <View style={[styles.box, { backgroundColor: c.card, borderColor: c.line }]}>
            <Row label={tr("البداية", "Start")} value={day(project.start)} />
            <Row label={tr("الموعد النهائي", "Deadline")} value={project.end ? day(project.end) : tr("بلا موعد نهائي", "No deadline")} />
            <Row label={tr("الأعضاء", "Members")} value={num(project.member_ids.length)} />
            <Row label={tr("الدورات", "Sprints")} value={project.uses_sprints ? tr("نعم", "Yes") : tr("لا", "No")} />
          </View>
          <View style={[styles.box, { backgroundColor: c.accentSoft, borderColor: c.accentSoft }]}>
            <Txt weight="medium" style={{ color: c.accentInk }}>
              {tr("لوحة المهام تأتي في الخطوة التالية من التطبيق.", "The task board comes in the app's next step.")}
            </Txt>
          </View>
        </>
      )}
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Txt tone="muted" size={14}>
        {label}
      </Txt>
      <Txt weight="medium" size={14}>
        {value}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
});
