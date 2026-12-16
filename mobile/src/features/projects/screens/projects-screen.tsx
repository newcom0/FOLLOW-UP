// The projects this person may see, like the web's projects page: projects at work first, then finished ones.
// FlashList recycles the cards (only what is on screen is drawn), pull down to refresh, and every state has its own
// look: loading (skeleton cards), error (with "try again"), and empty.
import { FlashList } from "@shopify/flash-list";
import { router } from "expo-router";
import { useCallback, useMemo } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ProjectSummary } from "@/features/projects/types";
import type { User } from "@/shared/api/types";
import { errorText } from "~/shared/api/error-text";
import { useFmt } from "~/shared/lib/i18n";
import { useTheme } from "~/shared/lib/theme";
import { useLoad } from "~/shared/lib/use-load";
import { TopBar } from "~/shared/shell";
import { Button, Txt } from "~/shared/ui";
import { authApi } from "@/features/auth";
import { projectsApi } from "@/features/projects";
import { ProjectCard } from "../components/project-card";

const ORDER = { active: 0, planned: 1, paused: 2, done: 3 } as const;

export function ProjectsScreen() {
  const { c } = useTheme();
  const { tr } = useFmt();
  const insets = useSafeAreaInsets();
  const { data, error, refreshing, reload } = useLoad(() => Promise.all([projectsApi.projects(), authApi.users()]));

  const [projects, people] = useMemo(() => {
    if (!data) return [null, new Map<number, User>()] as const;
    const sorted = [...data[0]].sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.id - b.id);
    return [sorted, new Map(data[1].map((u) => [u.id, u]))] as const;
  }, [data]);

  // One stable function for every card, so a memoized card never redraws because of it.
  const open = useCallback((id: number) => router.push({ pathname: "/projects/[id]", params: { id: String(id) } }), []);
  const renderItem = useCallback(
    ({ item }: { item: ProjectSummary }) => <ProjectCard project={item} pm={people.get(item.pm_id)} onOpen={open} />,
    [people, open],
  );

  return (
    <View style={{ flex: 1 }}>
      <TopBar title={tr("المشاريع", "Projects")} />
      {error && !projects ? (
        <View style={styles.center}>
          <Txt tone="danger" style={{ textAlign: "center" }}>
            {errorText(error, tr)}
          </Txt>
          <Button kind="quiet" label={tr("حاول مرة أخرى", "Try again")} onPress={reload} />
        </View>
      ) : !projects ? (
        <View style={[styles.list, { gap: 12 }]} accessibilityLabel={tr("جارٍ التحميل", "Loading")}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.skeleton, { backgroundColor: c.card, borderColor: c.line }]} />
          ))}
        </View>
      ) : (
        <FlashList
          data={projects}
          keyExtractor={(p) => String(p.id)}
          renderItem={renderItem}
          contentContainerStyle={{ ...styles.list, paddingBottom: insets.bottom + 24 }}
          ItemSeparatorComponent={Gap}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}
          ListEmptyComponent={
            <View style={styles.center}>
              <Txt weight="medium">{tr("لا توجد مشاريع بعد", "No projects yet")}</Txt>
              <Txt tone="muted" size={13} style={{ textAlign: "center" }}>
                {tr("ستظهر هنا المشاريع التي أنت عضو فيها.", "The projects you are part of will show here.")}
              </Txt>
            </View>
          }
        />
      )}
    </View>
  );
}

const Gap = () => <View style={{ height: 12 }} />;

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingTop: 16 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  skeleton: { height: 190, borderRadius: 16, borderWidth: 1 },
});
