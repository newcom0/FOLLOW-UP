// "Following the projects" on the monitoring officer's dashboard (the website's MonitorSummary list): every project
// against its plan, the ones that need a decision first, with the website's four filters and a search by name or code.
// Every row opens its project.
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { followUp, type FollowUpFilter } from "@/features/reports/compute";
import type { ProjectRow } from "@/features/reports";
import { useFmt } from "~/shared/lib/i18n";
import { Chips, Field, Txt } from "~/shared/ui";
import { ProjectLine } from "./project-line";

const FILTERS: { key: FollowUpFilter; ar: string; en: string }[] = [
  { key: "all", ar: "كل المشاريع", en: "All projects" },
  { key: "behind", ar: "متأخرة عن الخطة", en: "Behind the plan" },
  { key: "overdue", ar: "تجاوزت موعدها", en: "Past their end" },
  { key: "on-plan", ar: "على الخطة", en: "On plan" },
];

export function FollowUp({ projects }: { projects: ProjectRow[] }) {
  const { tr } = useFmt();
  const [filter, setFilter] = useState<FollowUpFilter>("all");
  const [query, setQuery] = useState("");
  const rows = useMemo(() => followUp(projects, filter, query), [projects, filter, query]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.key, followUp(projects, f.key, "").length])), [projects]);

  return (
    <View style={styles.box}>
      <Txt size={17} weight="semibold">
        {tr("متابعة المشاريع", "Following the projects")}
      </Txt>
      <View style={styles.edge}>
        <Chips
          label={tr("اعرض المشاريع", "Show projects")}
          value={filter}
          onChange={setFilter}
          items={FILTERS.map((f) => ({ key: f.key, label: tr(f.ar, f.en), count: counts[f.key] }))}
        />
      </View>
      <Field
        label={tr("ابحث باسم المشروع أو رمزه", "Search by project name or code")}
        value={query}
        onChangeText={setQuery}
        placeholder={tr("مثلاً: PRJ-1", "e.g. PRJ-1")}
        returnKeyType="search"
        autoCorrect={false}
      />
      {rows.length === 0 ? (
        <Txt size={14} tone="muted" style={{ textAlign: "center", paddingVertical: 12 }}>
          {tr("لا مشاريع بهذا البحث.", "No projects match.")}
        </Txt>
      ) : (
        rows.map((p) => <ProjectLine key={p.id} p={p} showOnPlan />)
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10 },
  // The chips scroll edge to edge, past the page's side padding.
  edge: { marginHorizontal: -16 },
});
