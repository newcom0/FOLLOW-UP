// One project against its plan (the website's dashboard rows): its code and name, "past its end" / "behind the plan"
// / "on plan", its late tasks, and a bar of how much is done with a mark where the plan says it should be today.
// The whole row opens the project's board.
import { router } from "expo-router";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { ProjectRow } from "@/features/reports";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { Pill, ProgressBar, Txt } from "~/shared/ui";

export const ProjectLine = memo(function ProjectLine({
  p,
  showOnPlan,
}: {
  p: ProjectRow;
  /** Say "on plan" too (the follow-up list). */
  showOnPlan?: boolean;
}) {
  const { c } = useTheme();
  const { tr, lang, num, pct, day } = useFmt();
  const name = pickName(lang, p.name, p.name_en);
  const marks = p.overdue || p.behind || p.late > 0 || showOnPlan;
  return (
    <Pressable
      onPress={() =>
        router.push({
          pathname: "/projects/[id]",
          params: { id: String(p.id) },
        })
      }
      accessibilityRole="link"
      accessibilityLabel={name}
      style={({ pressed }) => [
        styles.row,
        { borderColor: c.line, backgroundColor: pressed ? c.card2 : c.card },
      ]}
    >
      <View style={styles.head}>
        <Txt size={12} tone="faint">
          {p.code}
        </Txt>
        <Txt weight="medium" style={{ flexShrink: 1 }}>
          {name}
        </Txt>
      </View>
      {marks && (
        <View style={styles.pills}>
          {p.overdue && (
            <Pill
              tone="blocked"
              label={tr(
                `تجاوز موعده ${day(p.end)}`,
                `Past its end, ${day(p.end)}`,
              )}
            />
          )}
          {p.behind && (
            <Pill
              tone="review"
              label={tr("متأخر عن الخطة", "Behind the plan")}
            />
          )}
          {showOnPlan && !p.overdue && !p.behind && (
            <Pill tone="done" label={tr("على الخطة", "On plan")} />
          )}
          {p.late > 0 && (
            <Txt size={12} tone="danger">
              {tr(`مهام متأخرة: ${num(p.late)}`, `Late tasks: ${p.late}`)}
            </Txt>
          )}
        </View>
      )}
      <View style={styles.bar}>
        <View style={{ flex: 1 }}>
          <ProgressBar
            value={p.ratio}
            planned={p.planned_ratio}
            label={tr(`إنجاز ${name}`, `${name} progress`)}
          />
        </View>
        {/* Done / planned, read left to right in both languages (the website's dir="ltr"). */}
        <Txt
          size={12}
          tone="muted"
          accessibilityLabel={tr(`أُنجز ${pct(p.ratio)} من ${pct(p.planned_ratio)} مخططة`, `${pct(p.ratio)} done of ${pct(p.planned_ratio)} planned`)}
        >
          {/* U+2066…U+2069 keep it left to right inside Arabic text (writingDirection works on iPhone only). */}
          {`\u2066${pct(p.ratio)} / ${pct(p.planned_ratio)}\u2069`}
        </Txt>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  head: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    flexWrap: "wrap",
  },
  pills: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  bar: { flexDirection: "row", alignItems: "center", gap: 10 },
});
